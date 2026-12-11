import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  RefreshCw,
  Sparkles,
  Upload,
  AlertTriangle,
  X,
} from 'lucide-react';
import { ClassGroup, Exam, ScannedPaper } from '../types';
import {
  buildPaperRecord,
  OmrScanOutput,
  renderSyntheticFilledSheet,
} from '../lib/omrEngine';
import { scanSheetImageInWorker } from '../lib/omrWorkerClient';

interface ScannerViewProps {
  exam: Exam;
  cls?: ClassGroup;
  existingPapers: ScannedPaper[];
  onSavePaper: (paper: ScannedPaper) => void;
  onClose: () => void;
}

export const ScannerView: React.FC<ScannerViewProps> = ({
  exam,
  cls,
  existingPapers,
  onSavePaper,
  onClose,
}) => {
  const [tab, setTab] = useState<'camera' | 'upload' | 'demo'>('upload');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [busy, setBusy] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const [lastResult, setLastResult] = useState<{
    scan: OmrScanOutput;
    paper: ScannedPaper;
    replacedWarning?: string;
  } | null>(null);
  const [batchLog, setBatchLog] = useState<string[]>([]);

  // Demo generator state
  const [demoStudentNo, setDemoStudentNo] = useState('06');
  const [demoAccuracy, setDemoAccuracy] = useState(82);
  const [demoTilt, setDemoTilt] = useState(3);
  const [demoAmbiguous, setDemoAmbiguous] = useState(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1600 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch {
      setCameraError(
        'Camera permission denied or no camera detected. You can upload photos or test with the Sample Sheet Generator.'
      );
    }
  };

  const processImageDataUrl = async (image: string | Blob, label?: string) => {
    const scan = await scanSheetImageInWorker(image, exam);
    const paper = buildPaperRecord(exam, scan);

    const prev = paper.studentNo
      ? existingPapers.find((p) => p.studentNo === paper.studentNo)
      : undefined;

    onSavePaper(paper);
    setLastResult({
      scan,
      paper,
      replacedWarning: prev
        ? `Updated existing scan for Student #${paper.studentNo} (previous score ${prev.score}/${prev.maxScore}).`
        : undefined,
    });
    if (label) {
      setBatchLog((b) => [
        `${label} → Student #${paper.studentNo || '??'} · ${paper.score}/${paper.maxScore} (${paper.percentage.toFixed(1)}%)${paper.needsReviewCount > 0 ? ` · ${paper.needsReviewCount} Titingnan` : ''}`,
        ...b,
      ]);
    }
  };

  const captureFromCamera = async () => {
    if (!videoRef.current || busy) return;
    setBusy(true);
    try {
      const v = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth || 800;
      canvas.height = v.videoHeight || 1120;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const capture = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error('Could not encode the camera capture.')),
        'image/jpeg',
        0.84
      ));
      await processImageDataUrl(capture, 'Camera capture');
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : 'Could not process the camera capture.');
    } finally {
      setBusy(false);
    }
  };

  // Optional hands-free periodic capture every 3.5s
  useEffect(() => {
    if (!cameraActive || !handsFree) return;
    const id = window.setInterval(() => {
      captureFromCamera();
    }, 3500);
    return () => window.clearInterval(id);
  });

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setBatchLog([]);
    const list = Array.from(files).slice(0, 50);
    const invalidFiles: string[] = [];
    try {
      for (const file of list) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
          invalidFiles.push(`${file.name}: use JPEG, PNG, or WebP under 5 MB.`);
          continue;
        }
        try {
          await processImageDataUrl(file, file.name);
        } catch (error) {
          invalidFiles.push(`${file.name}: ${error instanceof Error ? error.message : 'Could not process this image.'}`);
        }
      }
      setCameraError(invalidFiles.join(' '));
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAndScan = async (downloadOnly = false) => {
    setBusy(true);
    try {
      const st = cls?.students.find((s) => s.studentNo === demoStudentNo);
      const pngUrl = renderSyntheticFilledSheet(exam, {
        studentNo: demoStudentNo,
        studentName: st?.name,
        set: 'A',
        accuracy: demoAccuracy / 100,
        tiltDeg: demoTilt,
        includeAmbiguous: demoAmbiguous,
      });

      if (downloadOnly) {
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `BantayAral_TestSheet_${demoStudentNo}.png`;
        a.click();
      } else {
        await processImageDataUrl(pngUrl, `Generated Sheet #${demoStudentNo}`);
      }
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : 'Could not generate or scan the sample sheet.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/60">
        <div>
          <h2 className="font-bold text-slate-900 text-lg">OMR Bubble Scanner</h2>
          <p className="text-xs text-slate-600">
            {exam.title} · {exam.itemCount} items · Fiducial auto-alignment &amp; erasure filtering
          </p>
        </div>
        <button
          onClick={() => {
            stopCamera();
            onClose();
          }}
          className="p-2 rounded-lg hover:bg-white text-slate-600"
          aria-label="Close scanner"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {cameraError && (
        <p role="alert" className="mx-4 mt-4 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-950 sm:mx-5">
          {cameraError}
        </p>
      )}

      {/* Mode Tabs */}
      <div className="flex border-b border-slate-200 px-5 gap-2 pt-3 bg-slate-50">
        <button
          onClick={() => {
            setTab('upload');
            stopCamera();
          }}
          className={`px-4 py-2 text-sm font-semibold rounded-t-lg border-b-2 transition ${
            tab === 'upload'
              ? 'border-[#0E7C4A] text-[#0E7C4A] bg-white'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Upload className="w-4 h-4 inline mr-1.5" />
          Upload Photos (up to 50)
        </button>
        <button
          onClick={() => setTab('camera')}
          className={`px-4 py-2 text-sm font-semibold rounded-t-lg border-b-2 transition ${
            tab === 'camera'
              ? 'border-[#0E7C4A] text-[#0E7C4A] bg-white'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Camera className="w-4 h-4 inline mr-1.5" />
          Webcam / Camera
        </button>
        <button
          onClick={() => {
            setTab('demo');
            stopCamera();
          }}
          className={`px-4 py-2 text-sm font-semibold rounded-t-lg border-b-2 transition ${
            tab === 'demo'
              ? 'border-[#0E7C4A] text-[#0E7C4A] bg-white'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sparkles className="w-4 h-4 inline mr-1.5" />
          Test Sheet Simulator
        </button>
      </div>

      <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Input Source */}
        <div>
          {tab === 'upload' && (
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-emerald-300 rounded-2xl p-8 bg-emerald-50/30 hover:bg-emerald-50/60 cursor-pointer transition text-center">
              <Upload className="w-10 h-10 text-[#0E7C4A] mb-3" />
              <span className="font-semibold text-slate-800">
                Select scanned or photographed answer sheets
              </span>
              <span className="text-xs text-slate-600 mt-1">
                Supports batch upload (1–50 PNG/JPG images). Keep all 4 corner squares visible.
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleFilesSelected(e.target.files)}
              />
            </label>
          )}

          {tab === 'camera' && (
            <div className="space-y-3">
              <div className="relative bg-slate-900 rounded-2xl overflow-hidden aspect-[3/4] max-h-[460px] flex items-center justify-center">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-contain"
                />
                {!cameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-6 text-center">
                    <Camera className="w-10 h-10 mb-3 opacity-80" />
                    <button
                      onClick={startCamera}
                      className="px-4 py-2 rounded-xl bg-[#0E7C4A] hover:bg-emerald-700 font-semibold text-sm"
                    >
                      Start Camera
                    </button>
                    {cameraError && (
                      <p className="text-xs text-amber-300 mt-3 max-w-xs">{cameraError}</p>
                    )}
                  </div>
                )}
              </div>
              {cameraActive && (
                <div className="flex items-center justify-between gap-3">
                  <button
                    onClick={captureFromCamera}
                    disabled={busy}
                    className="flex-1 py-2.5 rounded-xl bg-[#0E7C4A] text-white font-semibold text-sm hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {busy ? 'Scanning...' : 'Capture & Grade Now'}
                  </button>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={handsFree}
                      onChange={(e) => setHandsFree(e.target.checked)}
                      className="accent-[#0E7C4A]"
                    />
                    Hands-free (3.5s)
                  </label>
                </div>
              )}
            </div>
          )}

          {tab === 'demo' && (
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-4">
              <div>
                <h3 className="font-semibold text-slate-900 text-sm">
                  Test the OMR Computer Vision Engine Immediately
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Generates a realistic filled bubble sheet (optionally tilted with erasures &amp;
                  double-shades), then runs the real pixel scanner on it.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Student No. (01–99)
                  </label>
                  <select
                    value={demoStudentNo}
                    onChange={(e) => setDemoStudentNo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    {(cls?.students.length
                      ? cls.students
                      : [{ id: '1', studentNo: '01', name: 'Sample Student' }]
                    ).map((s) => (
                      <option key={s.id} value={s.studentNo}>
                        #{s.studentNo} · {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Target Accuracy ({demoAccuracy}%)
                  </label>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={demoAccuracy}
                    onChange={(e) => setDemoAccuracy(Number(e.target.value))}
                    className="w-full accent-[#0E7C4A] mt-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Camera Tilt ({demoTilt}°)
                  </label>
                  <input
                    type="range"
                    min={-8}
                    max={8}
                    value={demoTilt}
                    onChange={(e) => setDemoTilt(Number(e.target.value))}
                    className="w-full accent-[#0E7C4A] mt-2"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={demoAmbiguous}
                      onChange={(e) => setDemoAmbiguous(e.target.checked)}
                      className="accent-[#0E7C4A]"
                    />
                    Include erasure &amp; double-mark
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={() => handleGenerateAndScan(false)}
                  disabled={busy}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#0E7C4A] text-white font-semibold text-sm hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                  Generate &amp; Scan Now
                </button>
                <button
                  onClick={() => handleGenerateAndScan(true)}
                  className="py-2.5 px-3 rounded-xl border border-slate-300 bg-white text-slate-700 font-medium text-sm hover:bg-slate-100 flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  Save PNG
                </button>
              </div>
            </div>
          )}

          {batchLog.length > 0 && (
            <div className="mt-4 bg-slate-50 rounded-xl border border-slate-200 p-3 max-h-44 overflow-y-auto">
              <div className="text-xs font-semibold text-slate-700 mb-1.5">Scan Log</div>
              <ul className="space-y-1 text-xs text-slate-600">
                {batchLog.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Right: Scan Result Preview */}
        <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 flex flex-col">
          {lastResult ? (
            <>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-[#0E7C4A]" />
                    <span className="font-bold text-slate-900">
                      Student #{lastResult.paper.studentNo || 'Unrecognized'} · Set{' '}
                      {lastResult.paper.set}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Score:{' '}
                    <strong className="text-slate-900">
                      {lastResult.paper.score} / {lastResult.paper.maxScore}
                    </strong>{' '}
                    ({lastResult.paper.percentage.toFixed(1)}%) ·{' '}
                    {lastResult.scan.autoDetectedCorners
                      ? '4 corners auto-aligned'
                      : 'Fallback alignment'}
                  </div>
                </div>
                {lastResult.paper.needsReviewCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {lastResult.paper.needsReviewCount} Titingnan
                  </span>
                )}
              </div>

              {lastResult.replacedWarning && (
                <div className="mb-3 text-xs bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-lg">
                  {lastResult.replacedWarning}
                </div>
              )}

              <div className="flex-1 flex items-center justify-center bg-white rounded-xl border border-slate-200 p-2 overflow-hidden">
                <img
                  src={lastResult.scan.annotatedDataUrl}
                  alt="Scanned annotated sheet"
                  className="max-h-[420px] w-auto object-contain"
                />
              </div>
              <p className="text-[11px] text-slate-600 mt-2 text-center">
                Green = Correct · Red = Wrong (dashed green = key) · Amber = Titingnan (needs review)
              </p>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-16 text-slate-600">
              <Camera className="w-10 h-10 mb-2 opacity-50" />
              <p className="text-sm font-medium text-slate-600">No paper scanned in this session yet</p>
              <p className="text-xs mt-1 max-w-xs">
                Upload a sheet photo, use your webcam, or click &ldquo;Test Sheet Simulator&rdquo; to
                see live OMR grading.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
