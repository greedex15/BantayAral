import { Exam } from '../types';
import { scanSheetImage } from './omrEngine';

interface ScanRequest {
  id: number;
  image: Blob;
  exam: Exam;
}

self.addEventListener('message', (event: MessageEvent<ScanRequest>) => {
  const { id, image, exam } = event.data;
  void (async () => {
    try {
      const bitmap = await createImageBitmap(image);
      try {
        const scan = await scanSheetImage(bitmap, exam);
        self.postMessage({ id, scan });
      } finally {
        bitmap.close();
      }
    } catch (error) {
      self.postMessage({
        id,
        error: error instanceof Error ? error.message : 'Could not process this answer-sheet image.',
      });
    }
  })();
});
