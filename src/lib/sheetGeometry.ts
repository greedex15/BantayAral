import { BubbleSize, ChoiceMode, FormPreset, SheetConfig } from '../types';
import { getChoicesForMode } from './deped';

/**
 * Canonical normalized sheet coordinate system:
 * Width = 800, Height = 1120 (portrait A4/Letter aspect ratio ~ 1 : 1.4).
 * Both the Printable SVG Sheet and the OMR Scanner share these exact coordinates!
 */
export const SHEET_W = 800;
export const SHEET_H = 1120;

export interface Point2D {
  x: number;
  y: number;
}

export const FIDUCIAL_CENTERS: {
  tl: Point2D;
  tr: Point2D;
  bl: Point2D;
  br: Point2D;
} = {
  tl: { x: 56, y: 56 },
  tr: { x: 744, y: 56 },
  bl: { x: 56, y: 1064 },
  br: { x: 744, y: 1064 },
};

export interface BubbleCoord {
  label: string;
  cx: number;
  cy: number;
  r: number;
}

export interface ItemRowLayout {
  item: number;
  numX: number;
  y: number;
  bubbles: BubbleCoord[];
}

export interface SheetLayout {
  width: number;
  height: number;
  bubbleRadius: number;
  studentNoRows: {
    tens: BubbleCoord[];
    ones: BubbleCoord[];
  };
  setBubbles: BubbleCoord[];
  items: ItemRowLayout[];
  columns: number;
  presetLabel: string;
}

export function getDefaultSheetForItemCount(itemCount: number): SheetConfig {
  if (itemCount <= 20) {
    return {
      preset: 'form20',
      choices: 'AD',
      paperSize: 'A4',
      perPage: 2,
      bubbleSize: 'large',
      columns: 0,
      showHeaderInfo: true,
    };
  }
  if (itemCount <= 30) {
    return {
      preset: 'form30',
      choices: 'AD',
      paperSize: 'A4',
      perPage: 2,
      bubbleSize: 'medium',
      columns: 0,
      showHeaderInfo: true,
    };
  }
  if (itemCount <= 40) {
    return {
      preset: 'form40',
      choices: 'AD',
      paperSize: 'A4',
      perPage: 2,
      bubbleSize: 'large',
      columns: 0,
      showHeaderInfo: true,
    };
  }
  if (itemCount <= 50) {
    return {
      preset: 'form50',
      choices: 'AD',
      paperSize: 'A4',
      perPage: 1,
      bubbleSize: 'large',
      columns: 0,
      showHeaderInfo: true,
    };
  }
  return {
    preset: 'form100',
    choices: 'AD',
    paperSize: 'A4',
    perPage: 1,
    bubbleSize: 'medium',
    columns: 0,
    showHeaderInfo: true,
  };
}

export function getPresetLabel(preset: FormPreset, choices: ChoiceMode): string {
  const cLabel = choices === 'TF' ? 'T/F' : `A–${choices[1]}`;
  switch (preset) {
    case 'form20':
      return `FORM 20 · ${cLabel}`;
    case 'form30':
      return `FORM 30 · ${cLabel}`;
    case 'form40':
      return `FORM 40 · ${cLabel}`;
    case 'form50':
      return `FORM 50 · ${cLabel}`;
    case 'form50q':
      return `FORM 50 (4/pg) · ${cLabel}`;
    case 'form100':
      return `FORM 100 · ${cLabel}`;
    case 'custom':
      return `CUSTOM · ${cLabel}`;
  }
}

function resolveRadius(size: BubbleSize, cols: number, perPage: number): number {
  const base = size === 'large' ? 10.5 : size === 'medium' ? 9.2 : 8.0;
  if (cols >= 4 && perPage > 1) return Math.min(base, 8.2);
  if (cols >= 4) return Math.min(base, 8.8);
  return base;
}

function resolveColumns(itemCount: number, config: SheetConfig): number {
  if (config.columns > 0) return config.columns;
  if (itemCount <= 20) return 2;
  if (itemCount <= 30) return 2;
  if (itemCount <= 40) return 2;
  if (itemCount <= 50) return 2;
  if (itemCount <= 100) return 4;
  return 5;
}

export function computeSheetLayout(
  itemCount: number,
  config: SheetConfig
): SheetLayout {
  const choices = getChoicesForMode(config.choices);
  const cols = resolveColumns(itemCount, config);
  const r = resolveRadius(config.bubbleSize, cols, config.perPage);

  // Student No. bubbles (0..9 Tens and Ones)
  const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
  const stStartX = 246;
  const stGap = 24;
  const tensY = 216;
  const onesY = 244;

  const tens: BubbleCoord[] = digits.map((d, idx) => ({
    label: d,
    cx: stStartX + idx * stGap,
    cy: tensY,
    r: 8.5,
  }));

  const ones: BubbleCoord[] = digits.map((d, idx) => ({
    label: d,
    cx: stStartX + idx * stGap,
    cy: onesY,
    r: 8.5,
  }));

  const setLabels: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
  const setBubbles: BubbleCoord[] = setLabels.map((lbl, idx) => ({
    label: lbl,
    cx: 586 + idx * 28,
    cy: 216,
    r: 8.5,
  }));

  // Items grid
  const gridLeft = 104;
  const gridRight = 714;
  const gridTop = 294;
  const gridBottom = 1018;

  const perCol = Math.ceil(itemCount / cols);
  const colWidth = (gridRight - gridLeft) / cols;

  // Group into blocks of 5 with a small extra visual gap
  const totalBlockGaps = Math.max(0, Math.floor((perCol - 1) / 5));
  const blockGap = perCol > 25 ? 6 : 12;
  const usableHeight = gridBottom - gridTop - totalBlockGaps * blockGap;
  const rowPitch = Math.min(28, usableHeight / Math.max(1, perCol));

  const bubblePitch = Math.min(28, (colWidth - 46) / Math.max(1, choices.length));

  const items: ItemRowLayout[] = [];
  for (let i = 1; i <= itemCount; i++) {
    const colIdx = Math.floor((i - 1) / perCol);
    const rowIdx = (i - 1) % perCol;
    const extraGap = Math.floor(rowIdx / 5) * blockGap;
    const xBase = gridLeft + colIdx * colWidth;
    const y = gridTop + rowIdx * rowPitch + extraGap;

    const bubbles: BubbleCoord[] = choices.map((ch, cIdx) => ({
      label: ch,
      cx: xBase + 34 + cIdx * bubblePitch,
      cy: y,
      r,
    }));

    items.push({
      item: i,
      numX: xBase + 16,
      y,
      bubbles,
    });
  }

  return {
    width: SHEET_W,
    height: SHEET_H,
    bubbleRadius: r,
    studentNoRows: { tens, ones },
    setBubbles,
    items,
    columns: cols,
    presetLabel: getPresetLabel(config.preset, config.choices),
  };
}
