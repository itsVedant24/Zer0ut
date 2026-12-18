export interface BarcodeScannerSettings {
  cooldownMs: number;
  autoAddInBilling: boolean;
  hidBurstMaxGapMs: number;
  minLength: number;
}

const STORAGE_KEY = "zer0ut_barcode_settings_v1";

export const DEFAULT_BARCODE_SETTINGS: BarcodeScannerSettings = {
  cooldownMs: 300,
  autoAddInBilling: true,
  hidBurstMaxGapMs: 65,
  minLength: 3,
};

export function getBarcodeSettings(): BarcodeScannerSettings {
  if (typeof window === "undefined") return DEFAULT_BARCODE_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_BARCODE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<BarcodeScannerSettings>;
    return {
      cooldownMs:
        typeof parsed.cooldownMs === "number" && parsed.cooldownMs >= 50
          ? parsed.cooldownMs
          : DEFAULT_BARCODE_SETTINGS.cooldownMs,
      autoAddInBilling:
        typeof parsed.autoAddInBilling === "boolean"
          ? parsed.autoAddInBilling
          : DEFAULT_BARCODE_SETTINGS.autoAddInBilling,
      hidBurstMaxGapMs:
        typeof parsed.hidBurstMaxGapMs === "number" && parsed.hidBurstMaxGapMs >= 20
          ? parsed.hidBurstMaxGapMs
          : DEFAULT_BARCODE_SETTINGS.hidBurstMaxGapMs,
      minLength:
        typeof parsed.minLength === "number" && parsed.minLength >= 1
          ? parsed.minLength
          : DEFAULT_BARCODE_SETTINGS.minLength,
    };
  } catch {
    return DEFAULT_BARCODE_SETTINGS;
  }
}

export function saveBarcodeSettings(next: BarcodeScannerSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}
