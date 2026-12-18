import { AlertSeverity, AlertStatus, AlertType, Prisma } from "@prisma/client";
import { db } from "./db";

const EXPIRY_WARNING_DAYS = 30;
const EXPIRY_CRITICAL_DAYS = 7;

type TxClient = Prisma.TransactionClient;

async function ensureAlertOpen(
  tx: TxClient,
  params: {
    organizationId: string;
    productId: string;
    warehouseId: string;
    type: AlertType;
    severity: AlertSeverity;
    message: string;
  }
) {
  const existing = await tx.alert.findFirst({
    where: {
      organizationId: params.organizationId,
      productId: params.productId,
      warehouseId: params.warehouseId,
      type: params.type,
      status: { in: [AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED] },
    },
  });

  if (existing) {
    if (existing.severity !== params.severity || existing.message !== params.message) {
      await tx.alert.update({
        where: { id: existing.id },
        data: { severity: params.severity, message: params.message },
      });
    }
    return existing;
  }

  return tx.alert.create({
    data: {
      organizationId: params.organizationId,
      productId: params.productId,
      warehouseId: params.warehouseId,
      type: params.type,
      severity: params.severity,
      message: params.message,
      status: AlertStatus.OPEN,
    },
  });
}

async function resolveAlerts(
  tx: TxClient,
  organizationId: string,
  productId: string,
  warehouseId: string,
  type: AlertType
) {
  await tx.alert.updateMany({
    where: {
      organizationId,
      productId,
      warehouseId,
      type,
      status: { in: [AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED] },
    },
    data: {
      status: AlertStatus.RESOLVED,
      resolvedAt: new Date(),
    },
  });
}

export async function evaluateAlertsForProduct(
  tx: TxClient,
  organizationId: string,
  productId: string,
  warehouseId: string
) {
  const [product, balance, warehouse] = await Promise.all([
    tx.product.findFirst({
      where: { id: productId, organizationId },
    }),
    tx.inventoryBalance.findUnique({
      where: {
        organizationId_productId_warehouseId: {
          organizationId,
          productId,
          warehouseId,
        },
      },
    }),
    tx.warehouse.findFirst({
      where: { id: warehouseId, organizationId },
      select: { name: true, code: true },
    }),
  ]);

  if (!product || !product.isActive) return;

  const availableQty = balance?.availableQty ?? 0;
  const onHandQty = balance?.onHandQty ?? 0;
  const whLabel = warehouse ? `${warehouse.name} (${warehouse.code})` : warehouseId;

  // 1. LOW_STOCK
  if (availableQty <= product.reorderPointStatic) {
    const severity = availableQty <= 0 ? AlertSeverity.CRITICAL : AlertSeverity.WARNING;
    const message =
      availableQty <= 0
        ? `${product.skuCode} (${product.name}) is out of stock at ${whLabel}`
        : `${product.skuCode} (${product.name}) is low at ${whLabel}: ${availableQty} available (reorder point: ${product.reorderPointStatic})`;

    await ensureAlertOpen(tx, {
      organizationId,
      productId,
      warehouseId,
      type: AlertType.LOW_STOCK,
      severity,
      message,
    });
  } else {
    await resolveAlerts(tx, organizationId, productId, warehouseId, AlertType.LOW_STOCK);
  }

  // 2. EXPIRY_WARNING
  if (product.hasExpiry) {
    const now = new Date();
    const warningCutoff = new Date(now.getTime() + EXPIRY_WARNING_DAYS * 86400_000);
    const criticalCutoff = new Date(now.getTime() + EXPIRY_CRITICAL_DAYS * 86400_000);

    const expiringBatch = await tx.inventoryBatch.findFirst({
      where: {
        organizationId,
        productId,
        warehouseId,
        remainingQty: { gt: 0 },
        expiryDate: { lte: warningCutoff },
      },
      orderBy: { expiryDate: "asc" },
    });

    if (expiringBatch && expiringBatch.expiryDate) {
      const isCritical = expiringBatch.expiryDate <= criticalCutoff;
      const daysLeft = Math.ceil((expiringBatch.expiryDate.getTime() - now.getTime()) / 86400_000);
      const message =
        daysLeft <= 0
          ? `Batch ${expiringBatch.batchNumber} of ${product.skuCode} at ${whLabel} has expired (${expiringBatch.remainingQty} units)`
          : `Batch ${expiringBatch.batchNumber} of ${product.skuCode} at ${whLabel} expires in ${daysLeft}d (${expiringBatch.remainingQty} units)`;

      await ensureAlertOpen(tx, {
        organizationId,
        productId,
        warehouseId,
        type: AlertType.EXPIRY_WARNING,
        severity: isCritical ? AlertSeverity.CRITICAL : AlertSeverity.WARNING,
        message,
      });
    } else {
      await resolveAlerts(tx, organizationId, productId, warehouseId, AlertType.EXPIRY_WARNING);
    }
  }

  // 3. DEAD_STOCK
  if (onHandQty > 0) {
    const cutoffDate = new Date(Date.now() - product.deadStockDaysThreshold * 86400_000);
    const [recentSale, oldestEntry] = await Promise.all([
      tx.inventoryLedger.findFirst({
        where: {
          organizationId,
          productId,
          warehouseId,
          type: "SALE",
          createdAt: { gte: cutoffDate },
        },
        select: { id: true },
      }),
      tx.inventoryLedger.findFirst({
        where: {
          organizationId,
          productId,
          warehouseId,
        },
        orderBy: { createdAt: "asc" },
        select: { createdAt: true },
      }),
    ]);

    const hasAgedStock = oldestEntry && oldestEntry.createdAt <= cutoffDate;
    if (!recentSale && hasAgedStock) {
      await ensureAlertOpen(tx, {
        organizationId,
        productId,
        warehouseId,
        type: AlertType.DEAD_STOCK,
        severity: AlertSeverity.INFO,
        message: `${product.skuCode} (${product.name}) at ${whLabel} has ${onHandQty} units with no sales in ${product.deadStockDaysThreshold}+ days`,
      });
    } else {
      await resolveAlerts(tx, organizationId, productId, warehouseId, AlertType.DEAD_STOCK);
    }
  } else {
    await resolveAlerts(tx, organizationId, productId, warehouseId, AlertType.DEAD_STOCK);
  }
}

export async function runOrganizationAlertScan(organizationId: string): Promise<{
  evaluatedCount: number;
}> {
  const balances = await db.inventoryBalance.findMany({
    where: { organizationId },
    select: { productId: true, warehouseId: true },
  });

  await db.$transaction(async (tx) => {
    for (const b of balances) {
      await evaluateAlertsForProduct(tx, organizationId, b.productId, b.warehouseId);
    }
  });

  return { evaluatedCount: balances.length };
}
