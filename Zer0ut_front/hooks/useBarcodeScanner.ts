"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getBarcodeSettings } from "@/lib/barcode-settings";

export type ScanSource = "HID" | "CAMERA" | "MANUAL" | "PDA";

export interface ScanEvent {
  code: string;
  source: ScanSource;
  timestamp: number;
}

interface UseBarcodeScannerOptions {
  enabled?: boolean;
  cooldownMs?: number;
  onScan: (event: ScanEvent) => void;
  onCameraError?: (message: string) => void;
}

export function useBarcodeScanner({
  enabled = true,
  cooldownMs,
  onScan,
  onCameraError,
}: UseBarcodeScannerOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const onCameraErrorRef = useRef(onCameraError);
  onCameraErrorRef.current = onCameraError;

  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const hidBufferRef = useRef<string>("");
  const lastKeyAtRef = useRef<number>(0);

  const emitScan = useCallback(
    (rawCode: string, source: ScanSource) => {
      const code = rawCode.trim();
      if (!code) return;
      const now = Date.now();
      const effectiveCooldown = cooldownMs ?? getBarcodeSettings().cooldownMs;
      if (
        lastScanRef.current.code.toLowerCase() === code.toLowerCase() &&
        now - lastScanRef.current.at < effectiveCooldown
      ) {
        return;
      }
      lastScanRef.current = { code, at: now };
      onScanRef.current({ code, source, timestamp: now });
    },
    [cooldownMs]
  );

  const stopCameraScan = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCameraScan = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onCameraErrorRef.current?.("Camera unavailable in this browser. Use manual or HID scanner.");
      return;
    }
    try {
      stopCameraScan();
      setCameraActive(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new () => {
            detect: (v: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
          };
        }
      ).BarcodeDetector;

      if (!BarcodeDetectorCtor) {
        onCameraErrorRef.current?.(
          "BarcodeDetector API is not supported in this browser. Use HID/PDA or manual entry."
        );
        return;
      }

      const detector = new BarcodeDetectorCtor();
      timerRef.current = setInterval(async () => {
        if (!videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0 && codes[0].rawValue) {
            const scanned = codes[0].rawValue.trim();
            stopCameraScan();
            emitScan(scanned, "CAMERA");
          }
        } catch {
          // ignore frame decode miss
        }
      }, 450);
    } catch {
      stopCameraScan();
      onCameraErrorRef.current?.("Camera permission denied or unavailable.");
    }
  }, [emitScan, stopCameraScan]);

  // Global USB/Bluetooth HID burst detector
  useEffect(() => {
    if (!enabled) return;

    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? "";
      const isFormInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (isFormInput) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      const settings = getBarcodeSettings();
      const now = Date.now();

      if (e.key === "Enter" || e.key === "Tab") {
        const buf = hidBufferRef.current.trim();
        const withinBurst = now - lastKeyAtRef.current <= settings.hidBurstMaxGapMs * 4;
        hidBufferRef.current = "";
        lastKeyAtRef.current = 0;
        if (buf.length >= settings.minLength && withinBurst) {
          e.preventDefault();
          emitScan(buf, "HID");
        }
        return;
      }

      if (e.key.length === 1) {
        if (now - lastKeyAtRef.current > settings.hidBurstMaxGapMs) {
          hidBufferRef.current = e.key;
        } else {
          hidBufferRef.current += e.key;
        }
        lastKeyAtRef.current = now;
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, emitScan]);

  useEffect(() => {
    return () => {
      stopCameraScan();
    };
  }, [stopCameraScan]);

  return {
    videoRef,
    cameraActive,
    startCameraScan,
    stopCameraScan,
    emitScan,
  };
}
