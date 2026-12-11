import { Exam, ScannedItemResult, ScannedPaper } from '../types';
import { createRecordId } from './ids';
import {
  BubbleCoord,
  computeSheetLayout,
  FIDUCIAL_CENTERS,
  Point2D,
  SHEET_H,
  SHEET_W,
} from './sheetGeometry';

export interface CornerQuad {
  tl: Point2D;
  tr: Point2D;
  bl: Point2D;
  br: Point2D;
}

export interface OmrScanOutput {
  corners: CornerQuad;
  autoDetectedCorners: boolean;
  studentNo: string;
  set: 'A' | 'B' | 'C' | 'D';
  items: ScannedItemResult[];
  annotatedDataUrl: string;
  needsReviewCount: number;
}

/**
 * Compute average grayscale luminance of an RGBA buffer.
 */
function toGrayscale(data: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const gray = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  }
  return gray;
}

type ProcessingCanvas = HTMLCanvasElement | OffscreenCanvas;

function createProcessingCanvas(width: number, height: number): ProcessingCanvas {
  const canvas: ProcessingCanvas = typeof OffscreenCanvas === 'undefined'
    ? document.createElement('canvas')
    : new OffscreenCanvas(width, height);
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function processingCanvasToDataUrl(canvas: ProcessingCanvas): Promise<string> {
  if ('convertToBlob' in canvas) {
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
    }
    return `data:${blob.type};base64,${btoa(binary)}`;
  }
  return canvas.toDataURL('image/jpeg', 0.82);
}

/**
 * Find a concentric square fiducial marker (dark outer border -> white inner ring -> dark center)
 * inside a search quadrant of the grayscale image.
 */
function findCornerFiducial(
  gray: Uint8Array,
  w: number,
  h: number,
  rx0: number,
  ry0: number,
  rx1: number,
  ry1: number,
  fallback: Point2D
): { pt: Point2D; confidence: number } {
  // Use local Otsu-like threshold in the quadrant
  let sum = 0;
  let count = 0;
  for (let y = ry0; y < ry1; y += 2) {
    for (let x = rx0; x < rx1; x += 2) {
      sum += gray[y * w + x];
      count++;
    }
  }
  const mean = count > 0 ? sum / count : 128;
  const thresh = Math.min(185, Math.max(70, mean * 0.72));

  // Scan horizontal lines for 1:1:1:1:1 dark-light-dark-light-dark or 1:1:2:1:1 square pattern
  const candidates: { x: number; y: number; size: number; score: number }[] = [];

  for (let y = ry0 + 4; y < ry1 - 4; y += 2) {
    const runs: { dark: boolean; start: number; len: number }[] = [];
    let curDark = gray[y * w + rx0] < thresh;
    let runStart = rx0;
    for (let x = rx0 + 1; x < rx1; x++) {
      const d = gray[y * w + x] < thresh;
      if (d !== curDark) {
        runs.push({ dark: curDark, start: runStart, len: x - runStart });
        curDark = d;
        runStart = x;
      }
    }
    runs.push({ dark: curDark, start: runStart, len: rx1 - runStart });

    for (let i = 0; i <= runs.length - 5; i++) {
      const r0 = runs[i];
      const r1 = runs[i + 1];
      const r2 = runs[i + 2];
      const r3 = runs[i + 3];
      const r4 = runs[i + 4];
      if (!r0.dark || r1.dark || !r2.dark || r3.dark || !r4.dark) continue;
      const total = r0.len + r1.len + r2.len + r3.len + r4.len;
      if (total < 16 || total > Math.min(w, h) * 0.28) continue;

      const unit = total / 6; // ~ 1:1:2:1:1
      const ratioOk =
        r0.len >= unit * 0.45 &&
        r0.len <= unit * 1.8 &&
        r1.len >= unit * 0.45 &&
        r1.len <= unit * 1.8 &&
        r2.len >= unit * 0.8 &&
        r2.len <= unit * 3.0 &&
        r3.len >= unit * 0.45 &&
        r3.len <= unit * 1.8 &&
        r4.len >= unit * 0.45 &&
        r4.len <= unit * 1.8;

      if (!ratioOk) continue;

      const cx = Math.round(r2.start + r2.len / 2);
      // Verify vertical symmetry along cx
      const half = Math.round(total / 2);
      if (y - half < ry0 || y + half >= ry1) continue;
      const topDark = gray[(y - Math.round(half * 0.82)) * w + cx] < thresh;
      const botDark = gray[(y + Math.round(half * 0.82)) * w + cx] < thresh;
      const centerDark = gray[y * w + cx] < thresh;
      const ringTopLight = gray[(y - Math.round(half * 0.52)) * w + cx] >= thresh;
      const ringBotLight = gray[(y + Math.round(half * 0.52)) * w + cx] >= thresh;

      if (centerDark && topDark && botDark && ringTopLight && ringBotLight) {
        candidates.push({ x: cx, y, size: total, score: 1 });
      }
    }
  }

  if (candidates.length === 0) {
    return { pt: fallback, confidence: 0 };
  }

  // Cluster around densest centroid
  let bestCluster: typeof candidates = [];
  for (const c of candidates) {
    const near = candidates.filter(
      (o) => Math.abs(o.x - c.x) < c.size * 0.4 && Math.abs(o.y - c.y) < c.size * 0.4
    );
    if (near.length > bestCluster.length) {
      bestCluster = near;
    }
  }

  const avgX = bestCluster.reduce((s, c) => s + c.x, 0) / bestCluster.length;
  const avgY = bestCluster.reduce((s, c) => s + c.y, 0) / bestCluster.length;
  const confidence = Math.min(1, bestCluster.length / 4);
  return { pt: { x: avgX, y: avgY }, confidence };
}

export function detectSheetCorners(
  gray: Uint8Array,
  w: number,
  h: number
): { corners: CornerQuad; autoDetected: boolean } {
  const qw = Math.floor(w * 0.34);
  const qh = Math.floor(h * 0.34);

  const tl = findCornerFiducial(gray, w, h, 0, 0, qw, qh, {
    x: (FIDUCIAL_CENTERS.tl.x / SHEET_W) * w,
    y: (FIDUCIAL_CENTERS.tl.y / SHEET_H) * h,
  });
  const tr = findCornerFiducial(gray, w, h, w - qw, 0, w, qh, {
    x: (FIDUCIAL_CENTERS.tr.x / SHEET_W) * w,
    y: (FIDUCIAL_CENTERS.tr.y / SHEET_H) * h,
  });
  const bl = findCornerFiducial(gray, w, h, 0, h - qh, qw, h, {
    x: (FIDUCIAL_CENTERS.bl.x / SHEET_W) * w,
    y: (FIDUCIAL_CENTERS.bl.y / SHEET_H) * h,
  });
  const br = findCornerFiducial(gray, w, h, w - qw, h - qh, w, h, {
    x: (FIDUCIAL_CENTERS.br.x / SHEET_W) * w,
    y: (FIDUCIAL_CENTERS.br.y / SHEET_H) * h,
  });

  const autoDetected =
    tl.confidence > 0.3 &&
    tr.confidence > 0.3 &&
    bl.confidence > 0.3 &&
    br.confidence > 0.3;

  return {
    corners: {
      tl: tl.pt,
      tr: tr.pt,
      bl: bl.pt,
      br: br.pt,
    },
    autoDetected,
  };
}

/**
 * Warp source image using the 4 detected fiducial centers back into canonical SHEET_W x SHEET_H space.
 */
function warpToCanonical(
  srcCanvas: ProcessingCanvas,
  corners: CornerQuad
): ProcessingCanvas {
  const dstCanvas = createProcessingCanvas(SHEET_W, SHEET_H);
  const dstCtx = dstCanvas.getContext('2d')!;
  const srcCtx = srcCanvas.getContext('2d')!;

  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  const srcImg = srcCtx.getImageData(0, 0, sw, sh);
  const srcData = srcImg.data;
  const dstImg = dstCtx.createImageData(SHEET_W, SHEET_H);
  const dstData = dstImg.data;

  // Map canonical coordinates -> normalized (u, v) relative to the 4 fiducial centers
  const fTL = FIDUCIAL_CENTERS.tl;
  const fSpanX = FIDUCIAL_CENTERS.tr.x - FIDUCIAL_CENTERS.tl.x;
  const fSpanY = FIDUCIAL_CENTERS.bl.y - FIDUCIAL_CENTERS.tl.y;

  const { tl, tr, bl, br } = corners;

  for (let y = 0; y < SHEET_H; y++) {
    const v = (y - fTL.y) / fSpanY;
    const rowOffset = y * SHEET_W * 4;
    for (let x = 0; x < SHEET_W; x++) {
      const u = (x - fTL.x) / fSpanX;
      // Bilinear interpolation in quad
      const sx =
        (1 - u) * (1 - v) * tl.x +
        u * (1 - v) * tr.x +
        (1 - u) * v * bl.x +
        u * v * br.x;
      const sy =
        (1 - u) * (1 - v) * tl.y +
        u * (1 - v) * tr.y +
        (1 - u) * v * bl.y +
        u * v * br.y;

      const ix = Math.round(sx);
      const iy = Math.round(sy);
      const dIdx = rowOffset + x * 4;

      if (ix >= 0 && ix < sw && iy >= 0 && iy < sh) {
        const sIdx = (iy * sw + ix) * 4;
        dstData[dIdx] = srcData[sIdx];
        dstData[dIdx + 1] = srcData[sIdx + 1];
        dstData[dIdx + 2] = srcData[sIdx + 2];
        dstData[dIdx + 3] = 255;
      } else {
        dstData[dIdx] = 255;
        dstData[dIdx + 1] = 255;
        dstData[dIdx + 2] = 255;
        dstData[dIdx + 3] = 255;
      }
    }
  }

  dstCtx.putImageData(dstImg, 0, 0);
  return dstCanvas;
}

/**
 * Sample interior darkness vs local white background around a bubble.
 * Returns a fill score in [0, 1] where > ~0.35 indicates shaded, and faint erasures stay low.
 */
function sampleBubbleFill(
  gray: Uint8Array,
  w: number,
  h: number,
  b: BubbleCoord
): number {
  const innerR = Math.max(3, b.r * 0.66);
  const bgInnerR = b.r + 2.5;
  const bgOuterR = b.r + 6.5;

  let innerSum = 0;
  let innerDarkPixels = 0;
  let innerCount = 0;

  let bgSum = 0;
  let bgCount = 0;

  const minX = Math.max(0, Math.floor(b.cx - bgOuterR));
  const maxX = Math.min(w - 1, Math.ceil(b.cx + bgOuterR));
  const minY = Math.max(0, Math.floor(b.cy - bgOuterR));
  const maxY = Math.min(h - 1, Math.ceil(b.cy + bgOuterR));

  // First pass: estimate local paper white
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dist = Math.hypot(x - b.cx, y - b.cy);
      if (dist >= bgInnerR && dist <= bgOuterR) {
        bgSum += gray[y * w + x];
        bgCount++;
      }
    }
  }
  const paperWhite = bgCount > 0 ? bgSum / bgCount : 240;

  // Second pass: sample inside bubble (excluding outer ring outline)
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dist = Math.hypot(x - b.cx, y - b.cy);
      if (dist <= innerR) {
        const lum = gray[y * w + x];
        innerSum += lum;
        if (paperWhite - lum > 45) {
          innerDarkPixels++;
        }
        innerCount++;
      }
    }
  }

  if (innerCount === 0) return 0;
  const avgDarkness = Math.max(0, (paperWhite - innerSum / innerCount) / Math.max(60, paperWhite));
  const darkRatio = innerDarkPixels / innerCount;
  // Blend area ratio & intensity contrast so faint erasures don't trigger
  return Number((darkRatio * 0.65 + avgDarkness * 0.35).toFixed(3));
}

export async function scanSheetImage(
  imageSrc: CanvasImageSource,
  exam: Exam,
  manualCorners?: CornerQuad
): Promise<OmrScanOutput> {
  const srcCanvas = createProcessingCanvas(1, 1);
  const sourceWidth = 'naturalWidth' in imageSrc
    ? imageSrc.naturalWidth
    : 'videoWidth' in imageSrc
      ? imageSrc.videoWidth
      : 'width' in imageSrc && typeof imageSrc.width === 'number'
        ? imageSrc.width
        : 0;
  const sourceHeight = 'naturalHeight' in imageSrc
    ? imageSrc.naturalHeight
    : 'videoHeight' in imageSrc
      ? imageSrc.videoHeight
      : 'height' in imageSrc && typeof imageSrc.height === 'number'
        ? imageSrc.height
        : 0;
  if (!sourceWidth || !sourceHeight) throw new Error('Could not decode the selected answer-sheet image.');
  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(sourceWidth, sourceHeight));
  srcCanvas.width = Math.round(sourceWidth * scale);
  srcCanvas.height = Math.round(sourceHeight * scale);
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) throw new Error('Image processing is unavailable in this browser.');
  srcCtx.drawImage(imageSrc, 0, 0, srcCanvas.width, srcCanvas.height);

  const rawData = srcCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height).data;
  const rawGray = toGrayscale(rawData, srcCanvas.width, srcCanvas.height);

  const detected = manualCorners
    ? { corners: manualCorners, autoDetected: true }
    : detectSheetCorners(rawGray, srcCanvas.width, srcCanvas.height);

  const canonical = warpToCanonical(srcCanvas, detected.corners);
  const cCtx = canonical.getContext('2d')!;
  const cImg = cCtx.getImageData(0, 0, SHEET_W, SHEET_H);
  const gray = toGrayscale(cImg.data, SHEET_W, SHEET_H);

  const layout = computeSheetLayout(exam.itemCount, exam.sheet);

  // Read Student No.
  const pickBestSingle = (bubbles: BubbleCoord[], threshold = 0.28) => {
    let best: { label: string; score: number } | null = null;
    for (const b of bubbles) {
      const s = sampleBubbleFill(gray, SHEET_W, SHEET_H, b);
      if (s >= threshold && (!best || s > best.score)) {
        best = { label: b.label, score: s };
      }
    }
    return best?.label ?? '';
  };

  const tensDigit = pickBestSingle(layout.studentNoRows.tens, 0.26);
  const onesDigit = pickBestSingle(layout.studentNoRows.ones, 0.26);
  const studentNo =
    tensDigit !== '' && onesDigit !== '' ? `${tensDigit}${onesDigit}` : '';

  const setVal = (pickBestSingle(layout.setBubbles, 0.26) || 'A') as
    | 'A'
    | 'B'
    | 'C'
    | 'D';

  // Read Items
  const items: ScannedItemResult[] = [];
  let needsReviewCount = 0;

  for (const row of layout.items) {
    const fillRatios: Record<string, number> = {};
    const scores: { label: string; fill: number }[] = [];

    for (const b of row.bubbles) {
      const fill = sampleBubbleFill(gray, SHEET_W, SHEET_H, b);
      fillRatios[b.label] = fill;
      scores.push({ label: b.label, fill });
    }

    const sorted = [...scores].sort((a, b) => b.fill - a.fill);
    const top = sorted[0];
    const second = sorted[1];

    let selected: string[] = [];
    let status: 'ok' | 'blank' | 'review' = 'ok';

    // Definite shaded threshold vs erased/faint threshold
    const SHADED_MIN = 0.34;
    const AMBIGUOUS_MIN = 0.21;

    const strongBubbles = scores.filter((s) => s.fill >= SHADED_MIN);

    if (strongBubbles.length === 1) {
      // Check if second bubble is borderline (erased poorly or double mark)
      if (second && second.fill >= AMBIGUOUS_MIN && top.fill - second.fill < 0.14) {
        selected = [top.label, second.label];
        status = 'review';
        needsReviewCount++;
      } else {
        selected = [strongBubbles[0].label];
        status = 'ok';
      }
    } else if (strongBubbles.length > 1) {
      // If one is dramatically darker (e.g., light erasure vs heavy shade)
      if (second && top.fill - second.fill >= 0.25 && top.fill >= 0.55) {
        selected = [top.label];
        status = 'ok';
      } else {
        selected = strongBubbles.map((s) => s.label);
        status = 'review';
        needsReviewCount++;
      }
    } else if (top && top.fill >= AMBIGUOUS_MIN) {
      // Faint / unclear shade -> flag as "Titingnan" instead of guessing!
      selected = [top.label];
      status = 'review';
      needsReviewCount++;
    } else {
      selected = [];
      status = 'blank';
    }

    items.push({
      item: row.item,
      selected,
      status,
      fillRatios,
    });
  }

  // Draw visual overlay onto canonical canvas for paper verification view
  const keySet = exam.keysBySet[setVal] || exam.keysBySet.A;
  for (const row of layout.items) {
    const res = items[row.item - 1];
    const keyEntry = keySet.find((k) => k.item === row.item);
    const chosen = res.selected;
    const isCorrect =
      keyEntry?.bonus ||
      (chosen.length === 1 && keyEntry?.answers.includes(chosen[0]));

    for (const b of row.bubbles) {
      const isSelected = chosen.includes(b.label);
      const isKey = keyEntry?.answers.includes(b.label);

      if (isSelected) {
        cCtx.beginPath();
        cCtx.arc(b.cx, b.cy, b.r + 3, 0, Math.PI * 2);
        cCtx.lineWidth = 2.5;
        cCtx.strokeStyle =
          res.status === 'review'
            ? '#F59E0B'
            : isCorrect
              ? '#0E7C4A'
              : '#DC2626';
        cCtx.stroke();
      } else if (!isCorrect && isKey) {
        cCtx.beginPath();
        cCtx.arc(b.cx, b.cy, b.r + 2, 0, Math.PI * 2);
        cCtx.lineWidth = 1.8;
        cCtx.setLineDash([3, 2]);
        cCtx.strokeStyle = '#0E7C4A';
        cCtx.stroke();
        cCtx.setLineDash([]);
      }
    }
  }

  // Highlight detected Student No. & Set
  for (const b of layout.studentNoRows.tens) {
    if (b.label === tensDigit) {
      cCtx.beginPath();
      cCtx.arc(b.cx, b.cy, b.r + 2.5, 0, Math.PI * 2);
      cCtx.lineWidth = 2;
      cCtx.strokeStyle = '#0E7C4A';
      cCtx.stroke();
    }
  }
  for (const b of layout.studentNoRows.ones) {
    if (b.label === onesDigit) {
      cCtx.beginPath();
      cCtx.arc(b.cx, b.cy, b.r + 2.5, 0, Math.PI * 2);
      cCtx.lineWidth = 2;
      cCtx.strokeStyle = '#0E7C4A';
      cCtx.stroke();
    }
  }

  return {
    corners: detected.corners,
    autoDetectedCorners: detected.autoDetected,
    studentNo,
    set: setVal,
    items,
    annotatedDataUrl: await processingCanvasToDataUrl(canonical),
    needsReviewCount,
  };
}

/**
 * Generates a realistic filled answer sheet PNG (with optional slight tilt/shadow)
 * so teachers or testers can download/scan a test sheet immediately without a printer.
 */
export function renderSyntheticFilledSheet(
  exam: Exam,
  options: {
    studentNo: string;
    studentName?: string;
    set?: 'A' | 'B' | 'C' | 'D';
    accuracy?: number; // 0..1
    tiltDeg?: number;
    includeAmbiguous?: boolean;
  }
): string {
  const canvas = document.createElement('canvas');
  canvas.width = SHEET_W;
  canvas.height = SHEET_H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, SHEET_W, SHEET_H);

  // Draw 4 concentric fiducial corner squares
  const drawFiducial = (cx: number, cy: number) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(cx - 24, cy - 24, 48, 48);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - 16, cy - 16, 32, 32);
    ctx.fillStyle = '#000000';
    ctx.fillRect(cx - 8, cy - 8, 16, 16);
  };
  drawFiducial(FIDUCIAL_CENTERS.tl.x, FIDUCIAL_CENTERS.tl.y);
  drawFiducial(FIDUCIAL_CENTERS.tr.x, FIDUCIAL_CENTERS.tr.y);
  drawFiducial(FIDUCIAL_CENTERS.bl.x, FIDUCIAL_CENTERS.bl.y);
  drawFiducial(FIDUCIAL_CENTERS.br.x, FIDUCIAL_CENTERS.br.y);

  // Timing track squares on sides
  ctx.fillStyle = '#000000';
  for (let y = 260; y <= 980; y += 120) {
    ctx.fillRect(48, y, 16, 16);
    ctx.fillRect(SHEET_W - 64, y, 16, 16);
  }

  const layout = computeSheetLayout(exam.itemCount, exam.sheet);

  // Header text
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('BantayAral', 100, 96);
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(layout.presetLabel, 700, 96);
  ctx.textAlign = 'left';

  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#4B5563';
  ctx.fillText(`Exam: ${exam.title}`, 100, 126);
  ctx.fillText(`Name: ${options.studentName || '____________________'}`, 100, 152);
  ctx.fillText(`Subject: ${exam.subject}   Date: ${exam.date}`, 100, 176);

  const stNo = options.studentNo.padStart(2, '0');
  const setVal = options.set || 'A';
  const keySet = exam.keysBySet[setVal] || exam.keysBySet.A;

  const drawBubble = (b: BubbleCoord, filled: boolean, faint = false) => {
    ctx.beginPath();
    ctx.arc(b.cx, b.cy, b.r, 0, Math.PI * 2);
    ctx.fillStyle = filled ? (faint ? '#CBD5E1' : '#1F2937') : '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#374151';
    ctx.stroke();

    if (!filled) {
      ctx.fillStyle = '#6B7280';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, b.cx, b.cy + 0.5);
    }
  };

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Student No.', 100, 220);
  ctx.fillText('Set', 544, 220);

  for (const b of layout.studentNoRows.tens) {
    drawBubble(b, b.label === stNo[0]);
  }
  for (const b of layout.studentNoRows.ones) {
    drawBubble(b, b.label === stNo[1]);
  }
  for (const b of layout.setBubbles) {
    drawBubble(b, b.label === setVal);
  }

  const acc = options.accuracy ?? 0.8;
  for (const row of layout.items) {
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(row.item), row.numX + 4, row.y + 0.5);

    const keyEntry = keySet.find((k) => k.item === row.item);
    const correctChoice = keyEntry?.answers[0] || row.bubbles[0].label;

    const shouldBeCorrect = ((row.item * 37) % 100) / 100 < acc;
    let chosenLabel = correctChoice;
    if (!shouldBeCorrect) {
      const other = row.bubbles.find((b) => b.label !== correctChoice);
      chosenLabel = other ? other.label : correctChoice;
    }

    // Optional simulated double-shade on item 3 for "Titingnan" review demonstration
    const isDouble = options.includeAmbiguous && row.item === 3 && row.bubbles.length >= 2;
    // Optional faint erasure on item 5
    const isErased = options.includeAmbiguous && row.item === 5 && row.bubbles.length >= 2;

    for (const b of row.bubbles) {
      if (isDouble) {
        drawBubble(b, b.label === row.bubbles[0].label || b.label === row.bubbles[1].label);
      } else if (isErased && b.label !== chosenLabel && b.label === row.bubbles[0].label) {
        drawBubble(b, true, true); // erased faintly
      } else {
        drawBubble(b, b.label === chosenLabel);
      }
    }
  }

  // Apply slight rotation if requested to demonstrate fiducial rectification
  const tilt = options.tiltDeg ?? 0;
  if (Math.abs(tilt) > 0.1) {
    const out = document.createElement('canvas');
    out.width = SHEET_W;
    out.height = SHEET_H;
    const oCtx = out.getContext('2d')!;
    oCtx.fillStyle = '#E2E8F0';
    oCtx.fillRect(0, 0, SHEET_W, SHEET_H);
    oCtx.translate(SHEET_W / 2, SHEET_H / 2);
    oCtx.rotate((tilt * Math.PI) / 180);
    oCtx.scale(0.92, 0.92);
    oCtx.drawImage(canvas, -SHEET_W / 2, -SHEET_H / 2);
    return out.toDataURL('image/png');
  }

  return canvas.toDataURL('image/png');
}

export function buildPaperRecord(
  exam: Exam,
  scan: Pick<OmrScanOutput, 'studentNo' | 'set' | 'items' | 'annotatedDataUrl'>,
  existingId?: string
): ScannedPaper {
  const keySet = exam.keysBySet[scan.set] || exam.keysBySet.A;
  let score = 0;
  let maxScore = 0;
  let needsReviewCount = 0;

  for (let i = 1; i <= exam.itemCount; i++) {
    const keyEntry = keySet.find((k) => k.item === i);
    const pts = keyEntry?.points ?? 1;
    maxScore += pts;

    const res = scan.items.find((it) => it.item === i);
    if (!res) continue;
    if (res.status === 'review' && !res.manualOverride) {
      needsReviewCount++;
    }
    const chosen = res.manualOverride ?? res.selected;
    if (keyEntry?.bonus) {
      score += pts;
    } else if (chosen.length === 1 && keyEntry?.answers.includes(chosen[0])) {
      score += pts;
    }
  }

  const percentage = maxScore > 0 ? (score / maxScore) * 100 : 0;
  return {
    id: existingId || createRecordId(),
    examId: exam.id,
    studentNo: scan.studentNo,
    set: scan.set,
    scannedAt: new Date().toISOString(),
    imageDataUrl: scan.annotatedDataUrl,
    items: scan.items,
    score,
    maxScore,
    percentage,
    passed: percentage >= exam.passingRate,
    needsReviewCount,
  };
}
