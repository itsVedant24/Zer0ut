import crypto from "crypto";
import { LedgerEventType, Prisma } from "@prisma/client";
import { db } from "./db";
import { BadRequestError, NotFoundError } from "./errors";
import { evaluateAlertsForProduct } from "./alerts";

export interface BalanceSnapshot {
  onHandQty: number;
  reservedQty: number;
}

export interface NextBalanceResult {
  onHandQty: number;
  reservedQty: number;
  availableQty: number;
}

/**
 * Normalizes a quantity into a signed ledger delta based on event type.
 * Inbound events require > 0; outbound events accept positive magnitude or negative delta
 * and always yield a negative delta; ADJUSTMENT accepts any non-zero integer.
 */
export function normalizeSignedDelta(type: LedgerEventType, quantityOrDelta: number): number {
  if (!Number.isInteger(quantityOrDelta) || quantityOrDelta === 0) {
    throw new BadRequestError("Quantity delta must be a non-zero integer");
  }

  switch (type) {
    case "STOCK_IN":
    case "TRANSFER_IN":
    case "RETURN":
      if (quantityOrDelta < 0) {
        throw new BadRequestError(`${type} requires a positive quantity`);
      }
      return quantityOrDelta;

    case "SALE":
    case "TRANSFER_OUT":
    case "DAMAGED":
      return quantityOrDelta > 0 ? -quantityOrDelta : quantityOrDelta;

    case "ADJUSTMENT":
      return quantityOrDelta;
  }
}

/**
 * Pure balance transition math used by both transactional ledger writes and unit tests.
 */
export function computeNextBalance(
  current: BalanceSnapshot,
  signedDelta: number,
  options: { allowNegative?: boolean } = {}
): NextBalanceResult {
  const nextOnHand = current.onHandQty + signedDelta;
  const nextAvailable = nextOnHand - current.reservedQty;

  if (!options.allowNegative) {
    if (nextOnHand < 0) {
      throw new BadRequestError(
        `Insufficient stock: on-hand (${current.onHandQty}) + delta (${signedDelta}) = ${nextOnHand}`
      );
    }
    if (nextAvailable < 0) {
      throw new BadRequestError(
        `Insufficient available stock: available (${current.onHandQty - current.reservedQty}) + delta (${signedDelta}) = ${nextAvailable}`
      );
    }
  }

  return {
    onHandQty: nextOnHand,
    reservedQty: current.reservedQty,
    availableQty: nextAvailable,
  };
}

export interface RecordLedgerEventInput {
  organizationId: string;
  productId: string;
  warehouseId: string;
  type: LedgerEventType;
  quantityDelta: number;
  batchId?: string | null;
  batchNumber?: string | null;
  expiryDate?: Date | null;
  referenceType?: string;
  referenceId?: string;
  notes?: string;
  createdBy?: string | null;
  allowNegative?: boolean;
}

export async function recordLedgerEventInTx(
  tx: Prisma.TransactionClient,
  input: RecordLedgerEventInput
) {
  const signedDelta = normalizeSignedDelta(input.type, input.quantityDelta);

  const [product, warehouse] = await Promise.all([
    tx.product.findFirst({
      where: { id: input.productId, organizationId: input.organizationId },
      select: { id: true, skuCode: true },
    }),
    tx.warehouse.findFirst({
      where: { id: input.warehouseId, organizationId: input.organizationId },
      select: { id: true, code: true },
    }),
  ]);

  if (!product) throw new NotFoundError("Product not found in organization");
  if (!warehouse) throw new NotFoundError("Warehouse not found in organization");

  let resolvedBatchId: string | null = input.batchId ?? null;

  if (resolvedBatchId) {
    const batch = await tx.inventoryBatch.findFirst({
      where: {
        id: resolvedBatchId,
        organizationId: input.organizationId,
        productId: input.productId,
        warehouseId: input.warehouseId,
      },
    });
    if (!batch) {
      throw new NotFoundError("Batch not found for this product and warehouse");
    }
    const nextBatchQty = batch.remainingQty + signedDelta;
    if (!input.allowNegative && nextBatchQty < 0) {
      throw new BadRequestError(`Insufficient batch quantity in batch ${batch.batchNumber}`);
    }
    await tx.inventoryBatch.update({
      where: { id: batch.id },
      data: { remainingQty: nextBatchQty },
    });
  } else if (input.batchNumber && signedDelta > 0) {
    const batch = await tx.inventoryBatch.upsert({
      where: {
        organizationId_productId_warehouseId_batchNumber: {
          organizationId: input.organizationId,
          productId: input.productId,
          warehouseId: input.warehouseId,
          batchNumber: input.batchNumber,
        },
      },
      create: {
        organizationId: input.organizationId,
        productId: input.productId,
        warehouseId: input.warehouseId,
        batchNumber: input.batchNumber,
        expiryDate: input.expiryDate ?? null,
        remainingQty: signedDelta,
      },
      update: {
        remainingQty: { increment: signedDelta },
        ...(input.expiryDate ? { expiryDate: input.expiryDate } : {}),
      },
    });
    resolvedBatchId = batch.id;
  }

  const existingBalance = await tx.inventoryBalance.findUnique({
    where: {
      organizationId_productId_warehouseId: {
        organizationId: input.organizationId,
        productId: input.productId,
        warehouseId: input.warehouseId,
      },
    },
  });

  const currentSnapshot: BalanceSnapshot = {
    onHandQty: existingBalance?.onHandQty ?? 0,
    reservedQty: existingBalance?.reservedQty ?? 0,
  };

  const nextBalance = computeNextBalance(currentSnapshot, signedDelta, {
    allowNegative: input.allowNegative,
  });

  const ledgerEntry = await tx.inventoryLedger.create({
    data: {
      organizationId: input.organizationId,
      productId: input.productId,
      warehouseId: input.warehouseId,
      batchId: resolvedBatchId,
      type: input.type,
      quantityDelta: signedDelta,
      referenceType: input.referenceType ?? "MANUAL",
      referenceId: input.referenceId ?? "",
      notes: input.notes ?? "",
      createdBy: input.createdBy ?? null,
    },
  });

  const balance = await tx.inventoryBalance.upsert({
    where: {
      organizationId_productId_warehouseId: {
        organizationId: input.organizationId,
        productId: input.productId,
        warehouseId: input.warehouseId,
      },
    },
    create: {
      organizationId: input.organizationId,
      productId: input.productId,
      warehouseId: input.warehouseId,
      onHandQty: nextBalance.onHandQty,
      reservedQty: nextBalance.reservedQty,
      availableQty: nextBalance.availableQty,
      lastUpdatedAt: new Date(),
    },
    update: {
      onHandQty: nextBalance.onHandQty,
      availableQty: nextBalance.availableQty,
      lastUpdatedAt: new Date(),
    },
  });

  await evaluateAlertsForProduct(tx, input.organizationId, input.productId, input.warehouseId);

  return { ledgerEntry, balance };
}

export async function recordLedgerEvent(input: RecordLedgerEventInput) {
  return db.$transaction((tx) => recordLedgerEventInTx(tx, input));
}

export interface TransferStockInput {
  organizationId: string;
  productId: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  quantity: number;
  notes?: string;
  createdBy?: string | null;
}

export async function transferStock(input: TransferStockInput) {
  if (input.fromWarehouseId === input.toWarehouseId) {
    throw new BadRequestError("Source and destination warehouses must be different");
  }
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new BadRequestError("Transfer quantity must be a positive integer");
  }

  const transferRefId = `TRF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  return db.$transaction(async (tx) => {
    const outResult = await recordLedgerEventInTx(tx, {
      organizationId: input.organizationId,
      productId: input.productId,
      warehouseId: input.fromWarehouseId,
      type: LedgerEventType.TRANSFER_OUT,
      quantityDelta: -input.quantity,
      referenceType: "TRANSFER",
      referenceId: transferRefId,
      notes: input.notes || `Transfer to warehouse ${input.toWarehouseId}`,
      createdBy: input.createdBy,
    });

    const inResult = await recordLedgerEventInTx(tx, {
      organizationId: input.organizationId,
      productId: input.productId,
      warehouseId: input.toWarehouseId,
      type: LedgerEventType.TRANSFER_IN,
      quantityDelta: input.quantity,
      referenceType: "TRANSFER",
      referenceId: transferRefId,
      notes: input.notes || `Transfer from warehouse ${input.fromWarehouseId}`,
      createdBy: input.createdBy,
    });

    return {
      transferRefId,
      outEntry: outResult.ledgerEntry,
      inEntry: inResult.ledgerEntry,
      fromBalance: outResult.balance,
      toBalance: inResult.balance,
    };
  });
}
