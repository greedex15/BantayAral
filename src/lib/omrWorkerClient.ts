import { Exam } from '../types';
import { OmrScanOutput, scanSheetImage } from './omrEngine';

let worker: Worker | undefined;
let nextRequestId = 0;
const pending = new Map<number, {
  resolve: (scan: OmrScanOutput) => void;
  reject: (error: Error) => void;
}>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./omrWorker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('message', (event: MessageEvent<{
    id: number;
    scan?: OmrScanOutput;
    error?: string;
  }>) => {
    const request = pending.get(event.data.id);
    if (!request) return;
    pending.delete(event.data.id);
    if (event.data.scan) request.resolve(event.data.scan);
    else request.reject(new Error(event.data.error || 'OMR processing failed.'));
  });
  worker.addEventListener('error', () => {
    for (const request of pending.values()) request.reject(new Error('The OMR worker stopped unexpectedly.'));
    pending.clear();
    worker?.terminate();
    worker = undefined;
  });
  return worker;
}

function imageBlob(source: string | Blob | HTMLCanvasElement): Promise<Blob> {
  if (source instanceof Blob) return Promise.resolve(source);
  if (typeof source === 'string') {
    const [header, encoded] = source.split(',', 2);
    if (!header || !encoded || !header.startsWith('data:image/')) {
      return Promise.reject(new Error('Choose a valid image file to scan.'));
    }
    const mimeType = header.match(/^data:([^;]+)/)?.[1] || 'image/jpeg';
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    return Promise.resolve(new Blob([bytes], { type: mimeType }));
  }
  return new Promise((resolve) => source.toBlob((blob) => resolve(blob || new Blob()), 'image/jpeg', 0.88));
}

export async function scanSheetImageInWorker(
  source: string | Blob | HTMLCanvasElement,
  exam: Exam
): Promise<OmrScanOutput> {
  const blob = await imageBlob(source);
  if (!('Worker' in globalThis) || !('OffscreenCanvas' in globalThis)) {
    const bitmap = await createImageBitmap(blob);
    try {
      return await scanSheetImage(bitmap, exam);
    } finally {
      bitmap.close();
    }
  }

  const id = ++nextRequestId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    try {
      getWorker().postMessage({ id, image: blob, exam });
    } catch (error) {
      pending.delete(id);
      reject(error instanceof Error ? error : new Error('Could not send this image to the OMR worker.'));
    }
  });
}
