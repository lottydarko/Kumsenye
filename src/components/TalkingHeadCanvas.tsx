import { useEffect, useRef, useState } from 'react';
import { Box } from 'lucide-react';
import {
  DEFAULT_HEAD_LANDMARKS,
  warpPortraitToImageData,
} from '../lib/facePlaneWarp';
import { NEUTRAL_EXPRESSION, type LiveExpression } from '../lib/faceTracker';
import type { CastHead, FaceFrame, HeadLandmarks } from '../types/kumsenye';

interface TalkingHeadCanvasProps {
  head: CastHead;
  sample: FaceFrame;
  expression?: LiveExpression;
  landmarksOverride?: HeadLandmarks;
  calibrateMode?: boolean;
  onUpdateLandmarks?: (next: HeadLandmarks) => void;
  className?: string;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Stationary premade portrait canvas driven strictly inside the portrait's
 * orthonormal face-plane matrix (shared with the 3D stage).
 * Actor head position/rotation never moves or rotates the image.
 */
export function TalkingHeadCanvas({
  head,
  sample,
  expression,
  landmarksOverride,
  calibrateMode = false,
  onUpdateLandmarks,
  className = '',
}: TalkingHeadCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sourceRef = useRef<{
    w: number;
    h: number;
    data: Uint8ClampedArray;
  } | null>(null);
  const outputImgRef = useRef<ImageData | null>(null);

  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [draggingPin, setDraggingPin] = useState<string | null>(null);

  const lm = landmarksOverride ?? head.landmarks ?? DEFAULT_HEAD_LANDMARKS;

  // Load premade portrait once into a crisp 320x320 offscreen buffer
  useEffect(() => {
    setImgLoaded(false);
    setImgFailed(false);
    sourceRef.current = null;
    outputImgRef.current = null;

    if (!head.portraitUrl) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      const size = 320;
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const octx = off.getContext('2d', { willReadFrequently: true });
      if (!octx) return;
      octx.drawImage(img, 0, 0, size, size);
      const imageData = octx.getImageData(0, 0, size, size);
      sourceRef.current = {
        w: size,
        h: size,
        data: imageData.data,
      };
      outputImgRef.current = octx.createImageData(size, size);
      setImgLoaded(true);
    };
    img.onerror = () => setImgFailed(true);
    img.src = head.portraitUrl;
  }, [head.portraitUrl]);

  const activeFrame = expression?.frame ?? sample;
  const activeExpr: LiveExpression = expression ?? {
    ...NEUTRAL_EXPRESSION,
    frame: activeFrame,
    blinkLeft: activeFrame.blink,
    blinkRight: activeFrame.blink,
  };

  useEffect(() => {
    const srcObj = sourceRef.current;
    const canvas = canvasRef.current;
    if (!srcObj || !canvas || !imgLoaded) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { w, h, data: src } = srcObj;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (!outputImgRef.current) {
      outputImgRef.current = ctx.createImageData(w, h);
    }

    warpPortraitToImageData(src, outputImgRef.current.data, w, h, lm, activeExpr);
    ctx.putImageData(outputImgRef.current, 0, 0);
  }, [
    imgLoaded,
    activeExpr.frame.jawOpen,
    activeExpr.frame.mouthWide,
    activeExpr.frame.browRaise,
    activeExpr.frame.blink,
    activeExpr.pucker,
    activeExpr.browDown,
    activeExpr.smile,
    activeExpr.blinkLeft,
    activeExpr.blinkRight,
    activeExpr.eyeWide,
    lm,
  ]);

  // Interactive landmark calibration pins
  const handlePinPointerDown = (pin: string) => (e: React.PointerEvent) => {
    e.stopPropagation();
    setDraggingPin(pin);
  };

  useEffect(() => {
    if (!draggingPin || !onUpdateLandmarks) return;
    const handleMove = (e: PointerEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const nx = clamp((e.clientX - rect.left) / rect.width, 0.08, 0.92);
      const ny = clamp((e.clientY - rect.top) / rect.height, 0.08, 0.92);

      if (draggingPin === 'mouth') {
        onUpdateLandmarks({ ...lm, mouthCenter: { x: +nx.toFixed(3), y: +ny.toFixed(3) } });
      } else if (draggingPin === 'leftEye') {
        onUpdateLandmarks({ ...lm, leftEye: { x: +nx.toFixed(3), y: +ny.toFixed(3) } });
      } else if (draggingPin === 'rightEye') {
        onUpdateLandmarks({ ...lm, rightEye: { x: +nx.toFixed(3), y: +ny.toFixed(3) } });
      } else if (draggingPin === 'brow') {
        onUpdateLandmarks({ ...lm, browY: +ny.toFixed(3) });
      } else if (draggingPin === 'chin') {
        onUpdateLandmarks({ ...lm, chinY: +ny.toFixed(3) });
      }
    };
    const handleUp = () => setDraggingPin(null);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [draggingPin, lm, onUpdateLandmarks]);

  if (!head.portraitUrl || imgFailed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center border border-white/10 bg-gradient-to-br from-[#20232a] to-[#15171c] ${className}`}
      >
        <Box className="h-5 w-5 text-[#e09f3e] mb-1.5" />
        <span className="font-display text-sm font-semibold text-[#eceef0]">{head.name}</span>
        <span className="text-[11px] text-[#707784] mt-0.5">
          {head.kind === 'morph-statue' ? 'GLB morph head (no plate)' : 'Hunyuan3D queued'}
        </span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden border border-white/10 bg-[#1B1D21] select-none ${className}`}>
      <canvas
        ref={canvasRef}
        className="h-full w-full block object-cover"
        aria-label={`${head.name} live animated premade portrait`}
      />

      {!imgLoaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#181a1e] text-xs text-[#707784]">
          Loading plate...
        </div>
      )}

      {calibrateMode && imgLoaded && (
        <div className="absolute inset-0">
          <div
            className="pointer-events-none absolute border-t border-dashed border-[#e09f3e]/80"
            style={{
              left: `${(lm.mouthCenter.x - lm.mouthHalfWidth) * 100}%`,
              width: `${lm.mouthHalfWidth * 200}%`,
              top: `${lm.mouthCenter.y * 100}%`,
              transform: `rotate(${Math.atan2(
                lm.rightEye.y - lm.leftEye.y,
                lm.rightEye.x - lm.leftEye.x
              )}rad)`,
            }}
          />
          {[
            { id: 'brow', x: (lm.leftEye.x + lm.rightEye.x) * 0.5, y: lm.browY, label: 'Brow', color: '#6E9B7B' },
            { id: 'leftEye', x: lm.leftEye.x, y: lm.leftEye.y, label: 'L Eye', color: '#C57B7B' },
            { id: 'rightEye', x: lm.rightEye.x, y: lm.rightEye.y, label: 'R Eye', color: '#C57B7B' },
            { id: 'mouth', x: lm.mouthCenter.x, y: lm.mouthCenter.y, label: 'Mouth', color: '#E09F3E' },
            { id: 'chin', x: lm.mouthCenter.x, y: lm.chinY, label: 'Chin', color: '#5E92B8' },
          ].map((pin) => (
            <button
              key={pin.id}
              type="button"
              onPointerDown={handlePinPointerDown(pin.id)}
              title={`Drag to calibrate ${pin.label}`}
              className="absolute -translate-x-1/2 -translate-y-1/2 h-4 w-4 rounded-full border-2 border-[#111214] cursor-move shadow-sm"
              style={{
                left: `${pin.x * 100}%`,
                top: `${pin.y * 100}%`,
                backgroundColor: pin.color,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
