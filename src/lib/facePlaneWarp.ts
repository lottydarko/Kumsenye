import type { LiveExpression } from './faceTracker';
import type { HeadLandmarks } from '../types/kumsenye';

export interface FacePlaneBasis {
  /** Center point between both eyes in pixel coordinates */
  eyeMidX: number;
  eyeMidY: number;
  /** Unit axis pointing from viewer-left eye to viewer-right eye along the face plane */
  ux: number;
  uy: number;
  /** Orthogonal unit axis pointing downward along the face plane */
  vx: number;
  vy: number;
  /** Inter-ocular distance in pixels */
  eyeDist: number;
  /** Eye socket horizontal/vertical radii in face-plane coordinates */
  eyeRx: number;
  eyeRy: number;
  /** Eye & brow centers in face-plane (fu, fv) coordinates relative to eyeMid */
  leftEyeU: number;
  leftEyeV: number;
  rightEyeU: number;
  rightEyeV: number;
  browV: number;
  /** Mouth & chin in face-plane (fu, fv) coordinates relative to eyeMid */
  mouthU: number;
  mouthV: number;
  mouthHalfW: number;
  chinV: number;
  jawHalfW: number;
  /** Face tilt angle in radians (atan2(uy, ux)) */
  angleRad: number;
}

export const DEFAULT_HEAD_LANDMARKS: HeadLandmarks = {
  leftEye: { x: 0.42, y: 0.36 },
  rightEye: { x: 0.58, y: 0.36 },
  browY: 0.31,
  mouthCenter: { x: 0.5, y: 0.54 },
  mouthHalfWidth: 0.068,
  chinY: 0.65,
  jawHalfWidth: 0.155,
  mouthAngleRad: 0,
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function gaussian2D(dx: number, dy: number, rx: number, ry: number): number {
  const nx = dx / Math.max(0.001, rx);
  const ny = dy / Math.max(0.001, ry);
  return Math.exp(-(nx * nx + ny * ny));
}

/**
 * Computes an orthonormal 2D face-plane matrix basis (u = eye-line right, v = face down)
 * directly from the portrait's measured eye, brow, mouth, and chin landmarks.
 * All facial deformations occur strictly in (fu, fv) coordinates so tilted or 3/4
 * premade heads deform along their real anatomical plane instead of screen X/Y.
 */
export function computeFacePlaneBasis(
  lm: HeadLandmarks,
  w: number,
  h: number
): FacePlaneBasis {
  const lx = lm.leftEye.x * w;
  const ly = lm.leftEye.y * h;
  const rx = lm.rightEye.x * w;
  const ry = lm.rightEye.y * h;
  const eyeMidX = (lx + rx) * 0.5;
  const eyeMidY = (ly + ry) * 0.5;

  const dx = rx - lx;
  const dy = ry - ly;
  const eyeDist = Math.max(22, Math.hypot(dx, dy));

  let ux = dx / eyeDist;
  let uy = dy / eyeDist;
  // Orthogonal down vector in screen coords (+y is down)
  let vx = -uy;
  let vy = ux;

  // Guarantee v points from eyes toward mouth/chin even if landmarks were swapped
  const mcX = lm.mouthCenter.x * w;
  const mcY = lm.mouthCenter.y * h;
  const toMouthX = mcX - eyeMidX;
  const toMouthY = mcY - eyeMidY;
  if (toMouthX * vx + toMouthY * vy < 0) {
    vx = -vx;
    vy = -vy;
    ux = -ux;
    uy = -uy;
  }

  const toPlane = (px: number, py: number) => {
    const ox = px - eyeMidX;
    const oy = py - eyeMidY;
    return { u: ox * ux + oy * uy, v: ox * vx + oy * vy };
  };

  const lEye = toPlane(lx, ly);
  const rEye = toPlane(rx, ry);
  const brow = toPlane(eyeMidX, lm.browY * h);
  const mouth = toPlane(mcX, mcY);
  const chin = toPlane(mcX, lm.chinY * h);

  return {
    eyeMidX,
    eyeMidY,
    ux,
    uy,
    vx,
    vy,
    eyeDist,
    eyeRx: eyeDist * 0.25,
    eyeRy: eyeDist * 0.14,
    leftEyeU: lEye.u,
    leftEyeV: lEye.v,
    rightEyeU: rEye.u,
    rightEyeV: rEye.v,
    browV: Math.min(brow.v, -eyeDist * 0.18),
    mouthU: mouth.u,
    mouthV: Math.max(mouth.v, eyeDist * 0.55),
    mouthHalfW: Math.max(eyeDist * 0.28, lm.mouthHalfWidth * w),
    chinV: Math.max(chin.v, mouth.v + eyeDist * 0.36),
    jawHalfW: Math.max(eyeDist * 0.72, lm.jawHalfWidth * w),
    angleRad: Math.atan2(uy, ux),
  };
}

export interface WarpOptions {
  /** Alpha-feather dark studio backdrop & outer edges so the face integrates seamlessly onto the 3D head */
  featherBackdrop?: boolean;
  bgRgb?: [number, number, number];
}

/**
 * Fast ROI-scoped bilinear face warp performed entirely inside the portrait's
 * orthonormal face-plane matrix (u, v).
 * - Realistic split upper/lower eyelid blink + natural eye-wide opening (no brow drag)
 * - Safe Math.abs power curves (prevents NaN -> black square artifact on negative side)
 * - Zero rotation/translation of the whole head or body
 */
export function warpPortraitToImageData(
  src: Uint8ClampedArray,
  out: Uint8ClampedArray,
  w: number,
  h: number,
  lm: HeadLandmarks,
  expr: LiveExpression,
  opts?: WarpOptions
): void {
  out.set(src);

  const jaw = clamp(Number.isFinite(expr.frame.jawOpen) ? expr.frame.jawOpen : 0, 0, 1.25);
  const wide = clamp(Number.isFinite(expr.frame.mouthWide) ? expr.frame.mouthWide : 0, 0, 1);
  const brow = clamp(Number.isFinite(expr.frame.browRaise) ? expr.frame.browRaise : 0, 0, 1);
  const blinkL = clamp(
    Number.isFinite(expr.blinkLeft) ? expr.blinkLeft : expr.frame.blink,
    0,
    1
  );
  const blinkR = clamp(
    Number.isFinite(expr.blinkRight) ? expr.blinkRight : expr.frame.blink,
    0,
    1
  );
  const eyeWide = clamp(Number.isFinite(expr.eyeWide) ? expr.eyeWide : 0, 0, 1);
  const pucker = clamp(Number.isFinite(expr.pucker) ? expr.pucker : 0, 0, 1);
  const browDown = clamp(Number.isFinite(expr.browDown) ? expr.browDown : 0, 0, 1);
  const smile = clamp(Number.isFinite(expr.smile) ? expr.smile : 0, 0, 1);

  const anyMotion =
    jaw > 0.008 ||
    wide > 0.008 ||
    brow > 0.008 ||
    blinkL > 0.008 ||
    blinkR > 0.008 ||
    eyeWide > 0.015 ||
    pucker > 0.01 ||
    browDown > 0.01 ||
    smile > 0.01;

  if (anyMotion) {
    const bp = computeFacePlaneBasis(lm, w, h);
    const {
      eyeMidX,
      eyeMidY,
      ux,
      uy,
      vx,
      vy,
      eyeDist,
      eyeRx,
      eyeRy,
      leftEyeU,
      leftEyeV,
      rightEyeU,
      rightEyeV,
      browV,
      mouthU,
      mouthV,
      mouthHalfW,
      chinV,
      jawHalfW,
    } = bp;

    // Face-plane deformation amplitudes scaled to actual inter-ocular distance
    const faceScale = eyeDist;
    const maxJawDrop = faceScale * 0.42 * jaw;
    const upperLipLift = faceScale * 0.065 * jaw;
    const cornerPullU = faceScale * (0.165 * wide - 0.145 * pucker);
    const smileLiftV = faceScale * 0.095 * Math.max(smile, wide * 0.55);
    const browShiftV = faceScale * (0.175 * brow - 0.11 * browDown);
    const browPinchU = faceScale * 0.09 * browDown;
    const cavityHalfH = Math.max(0, maxJawDrop * 0.46 + upperLipLift * 0.55);
    const mouthOpenActive = jaw > 0.04;

    // Tight world-space ROI computed from projected face-plane corners
    const minU = Math.min(leftEyeU - eyeRx * 2.1, mouthU - jawHalfW * 1.25);
    const maxU = Math.max(rightEyeU + eyeRx * 2.1, mouthU + jawHalfW * 1.25);
    const minV = browV - faceScale * 0.72;
    const maxV = chinV + faceScale * 0.78;

    const corners = [
      [eyeMidX + minU * ux + minV * vx, eyeMidY + minU * uy + minV * vy],
      [eyeMidX + maxU * ux + minV * vx, eyeMidY + maxU * uy + minV * vy],
      [eyeMidX + minU * ux + maxV * vx, eyeMidY + minU * uy + maxV * vy],
      [eyeMidX + maxU * ux + maxV * vx, eyeMidY + maxU * uy + maxV * vy],
    ];
    const minX = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[0]))));
    const maxX = Math.min(w - 1, Math.ceil(Math.max(...corners.map((c) => c[0]))));
    const minY = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[1]))));
    const maxY = Math.min(h - 1, Math.ceil(Math.max(...corners.map((c) => c[1]))));

    // Pre-compute eye tuples: [u, v, blinkAmount]
    const eyeSpecs: [number, number, number][] = [
      [leftEyeU, leftEyeV, blinkL],
      [rightEyeU, rightEyeV, blinkR],
    ];

    for (let y = minY; y <= maxY; y += 1) {
      const oyBase = y - eyeMidY;
      for (let x = minX; x <= maxX; x += 1) {
        const oi = (y * w + x) * 4;
        const oxBase = x - eyeMidX;

        // Transform pixel into face-plane orthonormal coordinates (fu, fv)
        const fu = oxBase * ux + oyBase * uy;
        const fv = oxBase * vx + oyBase * vy;

        // Accumulate backward-map source offsets in face-plane coordinates (du, dv)
        let du = 0;
        let dv = 0;
        let shade = 1;
        let cavityAlpha = 0;
        let lidShadow = 0;
        let lidTintAlpha = 0;

        // Mouth-relative face-plane coords
        const mu = fu - mouthU;
        const mv = fv - mouthV;

        // 1. Jaw hinge drop & clean recessed lip split along face-plane v
        if (jaw > 0.008) {
          if (mouthOpenActive) {
            const cavRx = mouthHalfW * (0.88 + wide * 0.16 - pucker * 0.34);
            const curveArch = (mu / cavRx) * (mu / cavRx);
            if (curveArch < 1.0) {
              const archTop = -upperLipLift * 0.52 * (1 - curveArch);
              const archBot = cavityHalfH * 1.48 * (1 - curveArch * 0.88);
              if (mv >= archTop && mv <= archBot) {
                const edgeDist = Math.min(mv - archTop, archBot - mv);
                const feather = Math.max(1.2, cavityHalfH * 0.25);
                const horizFade = Math.min(1, (1 - curveArch) * 3.8);
                cavityAlpha = clamp((edgeDist / feather) * horizFade, 0, 1);
                shade *= 0.9 + 0.1 * (mv / Math.max(1, archBot));
              }
            }
          }

          // Upper lip gentle lift along -v (backward-map samples from +v)
          if (mv < 1.2 && mv > -faceScale * 0.35) {
            const upperW = gaussian2D(mu, mv + faceScale * 0.08, mouthHalfW * 1.15, faceScale * 0.15);
            dv += upperLipLift * upperW;
          }

          // Lower jaw + chin hinge drop along +v (backward-map samples from -v)
          const jawStart = -0.6;
          if (mv > jawStart && fv < chinV + faceScale * 0.72) {
            const jawSpan = Math.max(14, chinV + faceScale * 0.62 - (mouthV + jawStart));
            const normDown = clamp((mv - jawStart) / jawSpan, 0, 1);
            const vertEnv =
              normDown < 0.2
                ? Math.sin((normDown / 0.2) * (Math.PI / 2))
                : Math.cos(((normDown - 0.2) / 0.8) * (Math.PI / 2));
            // CRITICAL: Math.abs prevents NaN -> solid black square on left jaw (mu < 0)!
            const horizRatio = Math.abs(mu / (jawHalfW * 1.05));
            const horizEnv = Math.exp(-Math.pow(horizRatio, 2.4));
            dv -= maxJawDrop * vertEnv * horizEnv;
            if (fv > chinV - 2) {
              shade *= 1 - 0.075 * jaw * horizEnv * Math.min(1, (fv - chinV + 2) / 14);
            }
          }
        }

        // 2. Mouth widen / smile lift / pucker pinch along face-plane u & v
        if (Math.abs(cornerPullU) > 0.04 || smileLiftV > 0.04) {
          const leftCornerW = gaussian2D(mu + mouthHalfW, mv, mouthHalfW * 0.78, faceScale * 0.3);
          const rightCornerW = gaussian2D(mu - mouthHalfW, mv, mouthHalfW * 0.78, faceScale * 0.3);
          du += (leftCornerW - rightCornerW) * cornerPullU;
          dv += (leftCornerW + rightCornerW) * smileLiftV;
        }

        // 3. Brow raise / furrow along face-plane v & u (strictly above eyelid crease)
        if (Math.abs(browShiftV) > 0.04 && fv < -eyeRy * 1.15 && fv > browV - faceScale * 0.68) {
          const wL = gaussian2D(fu - leftEyeU, fv - browV, eyeDist * 0.52, faceScale * 0.32);
          const wR = gaussian2D(fu - rightEyeU, fv - browV, eyeDist * 0.52, faceScale * 0.32);
          const wMid = gaussian2D(fu, fv - browV, eyeDist * 0.42, faceScale * 0.28);
          const bWeight = clamp(wL * 0.9 + wR * 0.9 + wMid * 0.6, 0, 1);
          dv += browShiftV * bWeight;
          if (browDown > 0.02) {
            du += (fu < 0 ? -1 : 1) * browPinchU * wMid;
          }
        }

        // 4. Realistic split upper/lower eyelid blink & natural eye-wide opening
        if (blinkL > 0.008 || blinkR > 0.008 || eyeWide > 0.015) {
          for (const [eu, ev, bAmt] of eyeSpecs) {
            const duEye = fu - eu;
            const dvEye = fv - ev;
            if (Math.abs(duEye) > eyeRx * 1.38 || Math.abs(dvEye) > eyeRy * 2.15) continue;

            const nx = duEye / (eyeRx * 1.06);
            if (Math.abs(nx) >= 1.12) continue;
            // Almond lid arch curve (smoothly tapers to zero at inner & outer canthi)
            const arch = Math.pow(Math.max(0, 1 - nx * nx * 0.86), 0.72);
            const openUpper = -eyeRy * 0.86 * arch;
            const openLower = eyeRy * 0.72 * arch;

            if (bAmt > 0.008) {
              // Upper lid descends 76% of the socket; lower lid rises 24% to meet cleanly
              const aperture = openLower - openUpper;
              const meetLine = openUpper + aperture * 0.76;
              const curUpper = openUpper + (meetLine - openUpper) * bAmt;
              const curLower = openLower - (openLower - meetLine) * bAmt;

              // Upper lid zone: pull smooth eyelid skin from just above the upper lid crease downward
              // (never pulls eyebrows down into the eyeball!)
              if (dvEye >= openUpper - eyeRy * 0.85 && dvEye <= curUpper + 0.8) {
                const span = Math.max(2, curUpper - (openUpper - eyeRy * 0.85));
                const t = clamp((dvEye - (openUpper - eyeRy * 0.85)) / span, 0, 1);
                // Smoothly anchor top crease (t=0 -> zero offset) and stretch clean upper lid tissue to curUpper
                const pull = (curUpper - openUpper) * Math.pow(t, 0.88);
                dv -= pull;

                // Blend soft upper-lid skin tint over exposed lash-edge area so iris never bleeds through
                if (dvEye > openUpper && bAmt > 0.12) {
                  const lidEdge = clamp((curUpper - dvEye) / Math.max(1.2, eyeRy * 0.35), 0, 1);
                  lidTintAlpha = Math.max(lidTintAlpha, bAmt * arch * lidEdge * 0.72);
                }
              } else if (dvEye > curUpper + 0.8 && dvEye <= openLower + eyeRy * 0.52) {
                // Lower lid rises gently 24% to meet upper lid cleanly
                const lowerSpan = Math.max(2, openLower + eyeRy * 0.52 - curLower);
                const t = clamp((openLower + eyeRy * 0.52 - dvEye) / lowerSpan, 0, 1);
                const lift = (openLower - curLower) * Math.pow(t, 0.92);
                dv += lift;
              }

              // Subtle natural lash crease shadow where lids meet
              const creaseDist = Math.abs(dvEye - curUpper);
              if (creaseDist < 2.2 && arch > 0.15) {
                lidShadow = Math.max(
                  lidShadow,
                  bAmt * arch * (1 - creaseDist / 2.2) * (0.42 + 0.28 * bAmt)
                );
              }
            } else if (eyeWide > 0.015) {
              // Realistic eye opening: upper lid retracts smoothly toward crease, lower lid softens down
              const openAmt = eyeWide * arch;
              if (dvEye > openUpper - eyeRy * 0.9 && dvEye < openUpper + eyeRy * 0.85) {
                const wUpper = gaussian2D(duEye, dvEye - openUpper, eyeRx * 0.88, eyeRy * 0.62);
                dv += eyeRy * 0.38 * openAmt * wUpper;
              } else if (dvEye >= openUpper + eyeRy * 0.85 && dvEye < openLower + eyeRy * 0.6) {
                const wLower = gaussian2D(duEye, dvEye - openLower, eyeRx * 0.82, eyeRy * 0.45);
                dv -= eyeRy * 0.16 * openAmt * wLower;
              }
            }
          }
        }

        // Project face-plane displacement (du, dv) back into image pixel coordinates
        const sx = clamp(x + du * ux + dv * vx, 0, w - 1.001);
        const sy = clamp(y + du * uy + dv * vy, 0, h - 1.001);
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const fx = sx - x0;
        const fy = sy - y0;

        const i00 = (y0 * w + x0) * 4;
        const i10 = i00 + 4;
        const i01 = i00 + w * 4;
        const i11 = i01 + 4;

        let r =
          (src[i00] * (1 - fx) + src[i10] * fx) * (1 - fy) +
          (src[i01] * (1 - fx) + src[i11] * fx) * fy;
        let g =
          (src[i00 + 1] * (1 - fx) + src[i10 + 1] * fx) * (1 - fy) +
          (src[i01 + 1] * (1 - fx) + src[i11 + 1] * fx) * fy;
        let b =
          (src[i00 + 2] * (1 - fx) + src[i10 + 2] * fx) * (1 - fy) +
          (src[i01 + 2] * (1 - fx) + src[i11 + 2] * fx) * fy;

        // Soft upper-lid skin tint sampled cleanly from above the eye crease
        if (lidTintAlpha > 0.01) {
          const lidSampleX = clamp(Math.round(x - eyeRy * 1.15 * vx), 0, w - 1);
          const lidSampleY = clamp(Math.round(y - eyeRy * 1.15 * vy), 0, h - 1);
          const li = (lidSampleY * w + lidSampleX) * 4;
          const k = lidTintAlpha;
          r = r * (1 - k) + src[li] * k;
          g = g * (1 - k) + src[li + 1] * k;
          b = b * (1 - k) + src[li + 2] * k;
        }

        if (cavityAlpha > 0) {
          const inv = 1 - cavityAlpha * 0.94;
          r = r * inv + 16 * cavityAlpha * 0.94;
          g = g * inv + 8 * cavityAlpha * 0.94;
          b = b * inv + 9 * cavityAlpha * 0.94;
        }

        const totalShade = shade * (1 - lidShadow);
        out[oi] = clamp(Math.round(r * totalShade), 0, 255);
        out[oi + 1] = clamp(Math.round(g * totalShade), 0, 255);
        out[oi + 2] = clamp(Math.round(b * totalShade), 0, 255);
        out[oi + 3] = 255;
      }
    }
  }

  // Optional seamless backdrop feathering when projecting the premade face onto the 3D studio head
  if (opts?.featherBackdrop && opts.bgRgb) {
    const [bgR, bgG, bgB] = opts.bgRgb;
    for (let y = 0; y < h; y += 1) {
      const ny = (y / h - 0.5) * 2;
      for (let x = 0; x < w; x += 1) {
        const nx = (x / w - 0.5) * 2;
        const oi = (y * w + x) * 4;
        const dr = out[oi] - bgR;
        const dg = out[oi + 1] - bgG;
        const db = out[oi + 2] - bgB;
        const colorDist = Math.sqrt(dr * dr + dg * dg + db * db);

        const edgeDist = Math.hypot(nx * 0.96, ny * 0.92);
        const edgeAlpha = clamp(1 - Math.max(0, edgeDist - 0.68) / 0.28, 0, 1);
        const bgAlpha = y > h * 0.68 ? clamp((colorDist - 6) / 20, 0, 1) : clamp((colorDist - 14) / 26, 0, 1);
        out[oi + 3] = Math.round(edgeAlpha * bgAlpha * 255);
      }
    }
  }
}
