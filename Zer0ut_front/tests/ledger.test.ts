import { describe, it, expect, vi, beforeEach } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL ??= "postgresql://localhost:5432/zer0ut_test";
});

import { computeNextBalance, normalizeSignedDelta } from "../lib/ledger";
import { BadRequestError } from "../lib/errors";

describe("Stock Ledger Transaction Math", () => {
  describe("normalizeSignedDelta", () => {
    it("accepts positive quantities for inbound events", () => {
      expect(normalizeSignedDelta("STOCK_IN", 25)).toBe(25);
      expect(normalizeSignedDelta("TRANSFER_IN", 10)).toBe(10);
      expect(normalizeSignedDelta("RETURN", 3)).toBe(3);
    });

    it("rejects negative quantities for inbound events", () => {
      expect(() => normalizeSignedDelta("STOCK_IN", -5)).toThrow(BadRequestError);
      expect(() => normalizeSignedDelta("TRANSFER_IN", -1)).toThrow(BadRequestError);
      expect(() => normalizeSignedDelta("RETURN", -2)).toThrow(BadRequestError);
    });

    it("normalizes outbound events to negative deltas regardless of sign", () => {
      expect(normalizeSignedDelta("SALE", 12)).toBe(-12);
      expect(normalizeSignedDelta("SALE", -12)).toBe(-12);
      expect(normalizeSignedDelta("TRANSFER_OUT", 8)).toBe(-8);
      expect(normalizeSignedDelta("DAMAGED", 4)).toBe(-4);
    });

    it("allows positive or negative deltas for ADJUSTMENT", () => {
      expect(normalizeSignedDelta("ADJUSTMENT", 15)).toBe(15);
      expect(normalizeSignedDelta("ADJUSTMENT", -7)).toBe(-7);
    });

    it("rejects zero or non-integer quantities", () => {
      expect(() => normalizeSignedDelta("STOCK_IN", 0)).toThrow(BadRequestError);
      expect(() => normalizeSignedDelta("SALE", 0)).toThrow(BadRequestError);
      expect(() => normalizeSignedDelta("ADJUSTMENT", 1.5)).toThrow(BadRequestError);
    });
  });

  describe("computeNextBalance", () => {
    it("increments onHandQty and availableQty on positive delta", () => {
      const next = computeNextBalance({ onHandQty: 50, reservedQty: 10 }, 20);
      expect(next).toEqual({ onHandQty: 70, reservedQty: 10, availableQty: 60 });
    });

    it("decrements onHandQty and availableQty on negative delta within available stock", () => {
      const next = computeNextBalance({ onHandQty: 50, reservedQty: 10 }, -40);
      expect(next).toEqual({ onHandQty: 10, reservedQty: 10, availableQty: 0 });
    });

    it("prevents negative on-hand stock by default", () => {
      expect(() => computeNextBalance({ onHandQty: 5, reservedQty: 0 }, -6)).toThrow(
        /Insufficient stock/
      );
    });

    it("prevents dipping into reserved stock when availableQty would go negative", () => {
      expect(() => computeNextBalance({ onHandQty: 20, reservedQty: 15 }, -6)).toThrow(
        /Insufficient available stock/
      );
    });

    it("allows negative balance only when allowNegative is explicitly true", () => {
      const next = computeNextBalance(
        { onHandQty: 5, reservedQty: 0 },
        -8,
        { allowNegative: true }
      );
      expect(next).toEqual({ onHandQty: -3, reservedQty: 0, availableQty: -3 });
    });
  });

  describe("transferStock transactional pairing", () => {
    beforeEach(() => {
      vi.resetModules();
    });

    it("rejects transfers between identical warehouses", async () => {
      const { transferStock } = await import("../lib/ledger");
      await expect(
        transferStock({
          organizationId: "org_1",
          productId: "prod_1",
          fromWarehouseId: "wh_1",
          toWarehouseId: "wh_1",
          quantity: 10,
        })
      ).rejects.toThrow(/must be different/);
    });

    it("rejects non-positive transfer quantities", async () => {
      const { transferStock } = await import("../lib/ledger");
      await expect(
        transferStock({
          organizationId: "org_1",
          productId: "prod_1",
          fromWarehouseId: "wh_1",
          toWarehouseId: "wh_2",
          quantity: 0,
        })
      ).rejects.toThrow(/positive integer/);
    });

    it("creates paired TRANSFER_OUT and TRANSFER_IN entries with matching referenceId", async () => {
      const createdLedger: Array<{ type: string; warehouseId: string; quantityDelta: number; referenceId: string }> = [];
      const balances = new Map<string, { onHandQty: number; reservedQty: number; availableQty: number }>([
        ["wh_1", { onHandQty: 30, reservedQty: 0, availableQty: 30 }],
        ["wh_2", { onHandQty: 5, reservedQty: 0, availableQty: 5 }],
      ]);

      const mockTx = {
        product: {
          findFirst: vi.fn().mockResolvedValue({ id: "prod_1", skuCode: "SKU-1", isActive: true, reorderPointStatic: 5, hasExpiry: false, deadStockDaysThreshold: 60 }),
        },
        warehouse: {
          findFirst: vi.fn().mockImplementation(({ where }) =>
            Promise.resolve({ id: where.id, name: where.id, code: where.id })
          ),
        },
        inventoryBalance: {
          findUnique: vi.fn().mockImplementation(({ where }) => {
            const whId = where.organizationId_productId_warehouseId.warehouseId;
            return Promise.resolve(balances.get(whId) ?? null);
          }),
          upsert: vi.fn().mockImplementation(({ where, update }) => {
            const whId = where.organizationId_productId_warehouseId.warehouseId;
            const next = {
              onHandQty: update.onHandQty,
              reservedQty: 0,
              availableQty: update.availableQty,
            };
            balances.set(whId, next);
            return Promise.resolve(next);
          }),
        },
        inventoryLedger: {
          create: vi.fn().mockImplementation(({ data }) => {
            createdLedger.push({
              type: data.type,
              warehouseId: data.warehouseId,
              quantityDelta: data.quantityDelta,
              referenceId: data.referenceId,
            });
            return Promise.resolve({ id: `led_${createdLedger.length}`, ...data });
          }),
          findFirst: vi.fn().mockResolvedValue(null),
        },
        alert: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({}),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        },
      };

      vi.doMock("../lib/db", () => ({
        db: {
          $transaction: async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx),
        },
      }));

      const { transferStock } = await import("../lib/ledger");
      const result = await transferStock({
        organizationId: "org_1",
        productId: "prod_1",
        fromWarehouseId: "wh_1",
        toWarehouseId: "wh_2",
        quantity: 12,
      });

      expect(createdLedger).toHaveLength(2);
      expect(createdLedger[0]).toMatchObject({
        type: "TRANSFER_OUT",
        warehouseId: "wh_1",
        quantityDelta: -12,
      });
      expect(createdLedger[1]).toMatchObject({
        type: "TRANSFER_IN",
        warehouseId: "wh_2",
        quantityDelta: 12,
      });
      expect(createdLedger[0].referenceId).toBe(createdLedger[1].referenceId);
      expect(result.fromBalance.onHandQty).toBe(18);
      expect(result.toBalance.onHandQty).toBe(17);
    });
  });
});
