import Papa from "papaparse";
import { z } from "zod";

export const csvRowSchema = z.object({
  sku_code: z.string().trim().min(1, "sku_code is required").max(64),
  name: z.string().trim().min(1, "name is required").max(200),
  category: z.string().trim().min(1).default("General"),
  unit_cost: z.coerce.number().min(0, "unit_cost must be >= 0"),
  selling_price: z.coerce.number().min(0, "selling_price must be >= 0"),
  reorder_point_static: z.coerce.number().int().min(0).default(10),
  dead_stock_days_threshold: z.coerce.number().int().min(1).default(60),
  has_expiry: z
    .union([z.boolean(), z.string()])
    .transform((v) => {
      if (typeof v === "boolean") return v;
      const norm = v.trim().toLowerCase();
      return norm === "true" || norm === "1" || norm === "yes";
    })
    .default(false),
  warehouse_code: z.string().trim().optional(),
  initial_qty: z.coerce.number().int().min(0).optional(),
  supplier_name: z.string().trim().optional(),
});

export type ValidatedCsvRow = z.infer<typeof csvRowSchema>;

export interface CsvParseResult {
  validRows: Array<{ rowNumber: number; data: ValidatedCsvRow }>;
  errors: Array<{ rowNumber: number; skuCode?: string; issues: string[] }>;
}

export function parseAndValidateInventoryCsv(csvText: string): CsvParseResult {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim().toLowerCase(),
  });

  const validRows: CsvParseResult["validRows"] = [];
  const errors: CsvParseResult["errors"] = [];

  parsed.data.forEach((rawRow, idx) => {
    const rowNumber = idx + 2; // 1-indexed + header row
    const result = csvRowSchema.safeParse(rawRow);
    if (result.success) {
      validRows.push({ rowNumber, data: result.data });
    } else {
      errors.push({
        rowNumber,
        skuCode: rawRow.sku_code || undefined,
        issues: result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
      });
    }
  });

  return { validRows, errors };
}
