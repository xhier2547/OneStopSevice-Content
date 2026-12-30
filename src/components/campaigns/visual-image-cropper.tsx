"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  FlipHorizontal2,
  Loader2,
  RotateCcw,
  RotateCw,
  X,
} from "lucide-react";
import type { CropRect } from "@/lib/media-processor";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/i18n/language-provider";

type AspectPresetId =
  | "free"
  | "original"
  | "1:1"
  | "4:5"
  | "3:4"
  | "4:3"
  | "16:9"
  | "9:16";

const ASPECT_PRESETS: {
  id: AspectPresetId;
  labelJa: string;
  labelEn: string;
  ratio: number | null;
  iconW: number;
  iconH: number;
}[] = [
  { id: "free", labelJa: "自由", labelEn: "Free", ratio: null, iconW: 16, iconH: 16 },
  { id: "original", labelJa: "元比率", labelEn: "Original", ratio: -1, iconW: 18, iconH: 14 },
  { id: "1:1", labelJa: "1:1", labelEn: "1:1", ratio: 1, iconW: 16, iconH: 16 },
  { id: "4:5", labelJa: "4:5", labelEn: "4:5", ratio: 4 / 5, iconW: 14, iconH: 17 },
  { id: "3:4", labelJa: "3:4", labelEn: "3:4", ratio: 3 / 4, iconW: 13, iconH: 17 },
  { id: "4:3", labelJa: "4:3", labelEn: "4:3", ratio: 4 / 3, iconW: 18, iconH: 13 },
  { id: "16:9", labelJa: "16:9", labelEn: "16:9", ratio: 16 / 9, iconW: 20, iconH: 11 },
  { id: "9:16", labelJa: "9:16", labelEn: "9:16", ratio: 9 / 16, iconW: 10, iconH: 18 },
];

type DragMode = "move" | "nw" | "ne" | "sw" | "se";

const MIN_SIZE = 0.1;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function fitRatioRect(naturalRatio: number, targetRatio: number): CropRect {
  // Normalized rect inside displayed image box (where x/width is fraction of imgW, y/height is fraction of imgH)
  const rel = targetRatio / naturalRatio;
  if (rel <= 1) {
    const width = clamp(rel, MIN_SIZE, 1);
    return { x: (1 - width) / 2, y: 0, width, height: 1 };
  }
  const height = clamp(1 / rel, MIN_SIZE, 1);
  return { x: 0, y: (1 - height) / 2, width: 1, height };
}

export interface VisualCropApplyPayload {
  cropRect: CropRect;
  rotateDeg: number;
  flipH: boolean;
  aspectRatio: string;
}

export function VisualImageCropper({
  imageUrl,
  initialAspectRatio,
  saving,
  onCancel,
  onApply,
}: {
  imageUrl: string;
  initialAspectRatio?: string;
  saving?: boolean;
  onCancel: () => void;
  onApply: (payload: VisualCropApplyPayload) => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const stageRef = useRef<HTMLDivElement>(null);
  const [naturalSize, setNaturalSize] = useState({ width: 1080, height: 1080 });
  const [preset, setPreset] = useState<AspectPresetId>(() => {
    const found = ASPECT_PRESETS.find((p) => p.id === initialAspectRatio);
    return found ? found.id : "free";
  });
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, width: 1, height: 1 });
  const [baseRotate, setBaseRotate] = useState(0); // multiples of 90
  const [straighten, setStraighten] = useState(0); // -45..+45
  const [flipH, setFlipH] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving) {
        onCancel();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onCancel, saving]);

  const dragStateRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    startCrop: CropRect;
    stageW: number;
    stageH: number;
  } | null>(null);

  const totalRotate = baseRotate + straighten;
  const isQuarterTurn = Math.abs(baseRotate % 180) === 90;
  const effectiveRatio = isQuarterTurn
    ? naturalSize.height / naturalSize.width
    : naturalSize.width / naturalSize.height;

  function activeTargetRatio(targetPreset: AspectPresetId): number | null {
    if (targetPreset === "free") return null;
    if (targetPreset === "original") return effectiveRatio;
    return ASPECT_PRESETS.find((p) => p.id === targetPreset)?.ratio ?? null;
  }

  function handleSelectPreset(nextPreset: AspectPresetId) {
    setPreset(nextPreset);
    const ratio = activeTargetRatio(nextPreset);
    if (ratio === null) return;
    setCrop(fitRatioRect(effectiveRatio, ratio));
  }

  function handleReset() {
    setPreset("free");
    setCrop({ x: 0, y: 0, width: 1, height: 1 });
    setBaseRotate(0);
    setStraighten(0);
    setFlipH(false);
  }

  function handlePointerDown(e: React.PointerEvent, mode: DragMode) {
    e.preventDefault();
    e.stopPropagation();
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
      stageW: Math.max(1, rect.width),
      stageH: Math.max(1, rect.height),
    };
  }

  function handlePointerMove(e: React.PointerEvent) {
    const drag = dragStateRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startX) / drag.stageW;
    const dy = (e.clientY - drag.startY) / drag.stageH;
    const sc = drag.startCrop;
    const lockedRatio = activeTargetRatio(preset);

    if (drag.mode === "move") {
      setCrop({
        x: clamp(sc.x + dx, 0, 1 - sc.width),
        y: clamp(sc.y + dy, 0, 1 - sc.height),
        width: sc.width,
        height: sc.height,
      });
      return;
    }

    let left = sc.x;
    let top = sc.y;
    let right = sc.x + sc.width;
    let bottom = sc.y + sc.height;

    if (drag.mode.includes("w")) left = clamp(sc.x + dx, 0, right - MIN_SIZE);
    if (drag.mode.includes("e")) right = clamp(sc.x + sc.width + dx, left + MIN_SIZE, 1);
    if (drag.mode.includes("n")) top = clamp(sc.y + dy, 0, bottom - MIN_SIZE);
    if (drag.mode.includes("s")) bottom = clamp(sc.y + sc.height + dy, top + MIN_SIZE, 1);

    let width = right - left;
    let height = bottom - top;

    if (lockedRatio !== null) {
      // Adjust height to preserve aspect ratio in pixel coordinates
      const desiredHeight = (width * drag.stageW) / (lockedRatio * drag.stageH);
      if (drag.mode.includes("n")) {
        top = clamp(bottom - desiredHeight, 0, bottom - MIN_SIZE);
        height = bottom - top;
      } else {
        height = clamp(desiredHeight, MIN_SIZE, 1 - top);
      }
      const adjustedWidth = (height * drag.stageH * lockedRatio) / drag.stageW;
      if (drag.mode.includes("w")) {
        left = clamp(right - adjustedWidth, 0, right - MIN_SIZE);
        width = right - left;
      } else {
        width = clamp(adjustedWidth, MIN_SIZE, 1 - left);
      }
    }

    setCrop({ x: left, y: top, width, height });
  }

  function handlePointerUp() {
    dragStateRef.current = null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cropper-modal-title"
      className="fixed inset-0 z-50 bg-black/95 text-white flex flex-col"
    >
      {/* Top Action Bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer disabled:opacity-40"
          aria-label="Cancel crop"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center">
          <div id="cropper-modal-title" className="text-sm font-semibold">
            {t("切り抜き・回転", "Crop & Adjust")}
          </div>
          <div className="text-[11px] text-zinc-400">
            {t(
              "角をドラッグしてサイズ変更・枠内をドラッグして移動",
              "Drag corners to resize • Drag inside to move"
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t("リセット", "Reset")}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void onApply({
                cropRect: crop,
                rotateDeg: totalRotate,
                flipH,
                aspectRatio: preset,
              })
            }
            className="w-10 h-10 rounded-full bg-amber-400 hover:bg-amber-300 text-black flex items-center justify-center cursor-pointer disabled:opacity-50"
            aria-label="Apply crop"
          >
            {saving ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Check className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>

      {/* Interactive Crop Stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-6 overflow-hidden select-none">
        <div
          ref={stageRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative inline-block max-w-full max-h-full overflow-hidden touch-none bg-zinc-900"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt="Crop source"
            draggable={false}
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth && img.naturalHeight) {
                setNaturalSize({
                  width: img.naturalWidth,
                  height: img.naturalHeight,
                });
              }
            }}
            style={{
              transform: `rotate(${totalRotate}deg) scaleX(${flipH ? -1 : 1})`,
              transformOrigin: "center center",
            }}
            className="block max-w-[90vw] max-h-[60vh] w-auto h-auto object-contain pointer-events-none transition-transform duration-75"
          />

          {/* Interactive Amber Crop Overlay */}
          <div
            onPointerDown={(e) => handlePointerDown(e, "move")}
            style={{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.width * 100}%`,
              height: `${crop.height * 100}%`,
              boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.62)",
            }}
            className="absolute border border-amber-400/90 cursor-move"
          >
            {/* Rule-of-thirds grid */}
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/25" />
              <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/25" />
              <div className="absolute top-1/3 left-0 right-0 h-px bg-white/25" />
              <div className="absolute top-2/3 left-0 right-0 h-px bg-white/25" />
            </div>

            {/* Corner L-handles */}
            <button
              type="button"
              onPointerDown={(e) => handlePointerDown(e, "nw")}
              className="absolute -top-1.5 -left-1.5 w-6 h-6 border-t-4 border-l-4 border-amber-400 cursor-nwse-resize"
              aria-label="Resize top-left"
            />
            <button
              type="button"
              onPointerDown={(e) => handlePointerDown(e, "ne")}
              className="absolute -top-1.5 -right-1.5 w-6 h-6 border-t-4 border-r-4 border-amber-400 cursor-nesw-resize"
              aria-label="Resize top-right"
            />
            <button
              type="button"
              onPointerDown={(e) => handlePointerDown(e, "sw")}
              className="absolute -bottom-1.5 -left-1.5 w-6 h-6 border-b-4 border-l-4 border-amber-400 cursor-nesw-resize"
              aria-label="Resize bottom-left"
            />
            <button
              type="button"
              onPointerDown={(e) => handlePointerDown(e, "se")}
              className="absolute -bottom-1.5 -right-1.5 w-6 h-6 border-b-4 border-r-4 border-amber-400 cursor-nwse-resize"
              aria-label="Resize bottom-right"
            />
          </div>
        </div>
      </div>

      {/* Bottom Controls (Rotate / Straighten / Flip + Aspect Presets) */}
      <div className="border-t border-white/10 bg-zinc-950 px-4 py-3 space-y-3">
        <div className="max-w-xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={() => setBaseRotate((r) => (r + 90) % 360)}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
            aria-label={t("90°回転", "Rotate 90 degrees")}
            title={t("90°回転", "Rotate 90°")}
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <div className="flex-1 flex flex-col items-center gap-1">
            <span className="text-xs font-mono text-amber-300">
              {totalRotate}°
            </span>
            <input
              type="range"
              min={-45}
              max={45}
              step={1}
              value={straighten}
              aria-label={t("傾き補正", "Straighten angle")}
              onChange={(e) => setStraighten(Number(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => setFlipH((v) => !v)}
            aria-label={t("左右反転", "Flip horizontal")}
            aria-pressed={flipH}
            className={cn(
              "w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors",
              flipH
                ? "bg-amber-400 text-black"
                : "bg-white/10 hover:bg-white/20 text-white"
            )}
            title={t("左右反転", "Flip Horizontal")}
          >
            <FlipHorizontal2 className="w-4 h-4" />
          </button>
        </div>

        {/* Visual Aspect Ratio Tiles */}
        <div className="flex items-center justify-start sm:justify-center gap-2 overflow-x-auto pb-1">
          {ASPECT_PRESETS.map((item) => {
            const active = preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectPreset(item.id)}
                className={cn(
                  "min-w-[64px] h-[60px] px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors",
                  active
                    ? "border-amber-400 bg-amber-400/15 text-amber-300"
                    : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                )}
              >
                <span
                  style={{ width: item.iconW, height: item.iconH }}
                  className={cn(
                    "inline-block rounded-[2px] border-[1.5px]",
                    item.id === "free" ? "border-dashed" : "border-solid",
                    active ? "border-amber-400" : "border-zinc-300"
                  )}
                />
                <span className="text-[11px] font-medium leading-none">
                  {t(item.labelJa, item.labelEn)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
