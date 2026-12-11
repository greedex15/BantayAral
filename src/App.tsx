import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Cloud,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  KeyRound,
  Pencil,
  Plus,
  Printer,
  ScanLine,
  Settings,
  School,
  Target,
  Trash2,
  Users,
} from 'lucide-react';
import { AppProvider, useAppStore } from './store/useAppStore';
import { computeItemAnalysis, getDepEdMasteryLevel } from './lib/deped';
import { useT } from './lib/i18n';
import { Exam } from './types';
import { LoginPortalView } from './components/LoginPortalView';
import type { LoginPortalKind } from './components/LoginPortalView';
import {
  hasSchoolSyncSession,
  logoutSchoolServer,
  SCHOOL_SESSION_EXPIRED_EVENT,
} from './lib/schoolSync';
import type { SchoolAuthUser } from './lib/schoolSync';
import type { LegalView } from './components/LegalInfoDialog';
import { FeatureErrorBoundary } from './components/FeatureErrorBoundary';

const ScannerView = lazy(() => import('./components/ScannerView').then((module) => ({ default: module.ScannerView })));
const AnswerKeyEditor = lazy(() => import('./components/AnswerKeyEditor').then((module) => ({ default: module.AnswerKeyEditor })));
const ItemAnalysisView = lazy(() => import('./components/ItemAnalysisView').then((module) => ({ default: module.ItemAnalysisView })));
const ResultsAndPaperView = lazy(() => import('./components/ResultsAndPaperView').then((module) => ({ default: module.ResultsAndPaperView })));
const ReportsView = lazy(() => import('./components/ReportsView').then((module) => ({ default: module.ReportsView })));
const ClassRecordView = lazy(() => import('./components/ClassRecordView').then((module) => ({ default: module.ClassRecordView })));
const SchoolPortalView = lazy(() => import('./components/SchoolPortalView').then((module) => ({ default: module.SchoolPortalView })));
const ClassesManager = lazy(() => import('./components/ClassesAndSettings').then((module) => ({ default: module.ClassesManager })));
const ExamFormModal = lazy(() => import('./components/ClassesAndSettings').then((module) => ({ default: module.ExamFormModal })));
const PinLockScreen = lazy(() => import('./components/ClassesAndSettings').then((module) => ({ default: module.PinLockScreen })));
const PrintSheetsView = lazy(() => import('./components/ClassesAndSettings').then((module) => ({ default: module.PrintSheetsView })));
const SettingsModal = lazy(() => import('./components/ClassesAndSettings').then((module) => ({ default: module.SettingsModal })));
const LegalInfoDialog = lazy(() => import('./components/LegalInfoDialog').then((module) => ({ default: module.LegalInfoDialog })));

const STORAGE_NOTICE_KEY = 'bantayaral_storage_notice_v1';

function hasAcknowledgedStorageNotice(): boolean {
  try {
    return localStorage.getItem(STORAGE_NOTICE_KEY) === 'acknowledged';
  } catch {
    return false;
  }
}

const AppNotFound: React.FC = () => (
  <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7] p-5 text-center">
    <section className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <img src="/favicon.svg" alt="BantayAral logo" className="mx-auto h-14 w-14" />
      <p className="mt-5 text-sm font-bold text-emerald-800">404 · Page not found</p>
      <h1 className="mt-2 text-2xl font-extrabold text-slate-950">This page isn&apos;t here.</h1>
      <p className="mt-2 text-sm text-slate-700">Return to the BantayAral Login Portal to sign in.</p>
      <a href="/" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800">
        Back to Login Portal
      </a>
    </section>
  </main>
);

type MainRoute =
  | { view: 'entry' }
  | { view: 'home' }
  | { view: 'classes' }
  | { view: 'portal' }
  | { view: 'print'; examId?: string }
  | { view: 'class-record' }
  | {
      view: 'exam';
      examId: string;
      sub: 'overview' | 'scan' | 'key' | 'results' | 'analysis' | 'reports';
    };

function hasPasswordResetToken(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(new URLSearchParams(window.location.hash.slice(1)).get('resetToken'));
}

const BantayAralAppShell: React.FC = () => {
  const {
    state,
    ready,
    storageError,
    clearStorageError,
    pendingSyncCount,
    isSyncing,
    hasSchoolSession,
    isLocked,
    unlockWithPin,
    unlockWithRecovery,
    lockApp,
    updateSettings,
    addClass,
    updateClass,
    deleteClass,
    addExam,
    updateExam,
    deleteExam,
    upsertScannedPaper,
    deletePaper,
    updatePaperOverride,
    addActivity,
    updateActivityScores,
    deleteActivity,
    setSubjectConfig,
    exportEncryptedBackup,
    importEncryptedBackup,
    syncNow,
    resetDemoData,
  } = useAppStore();

  const [route, setRoute] = useState<MainRoute>(() =>
    hasPasswordResetToken() ? { view: 'portal' } : { view: 'entry' }
  );
  const [loginPortal, setLoginPortal] = useState<LoginPortalKind>('faculty');
  const [authenticatedUser, setAuthenticatedUser] = useState<SchoolAuthUser | null>(null);
  const [showExamModal, setShowExamModal] = useState<Exam | 'new' | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [legalView, setLegalView] = useState<LegalView | null>(null);
  const [showStorageNotice, setShowStorageNotice] = useState(() => !hasAcknowledgedStorageNotice());
  const [storageNoticeError, setStorageNoticeError] = useState('');
  const [exportError, setExportError] = useState('');
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  const t = useT(state.settings.language);

  const hasAuthenticatedSession = Boolean(
    authenticatedUser && hasSchoolSyncSession(state.settings.schoolServerUrl)
  );

  const returnToLoginPortal = () => {
    logoutSchoolServer();
    setAuthenticatedUser(null);
    setLoginPortal('faculty');
    setRoute({ view: 'entry' });
  };

  useEffect(() => {
    const handleSessionExpired = () => {
      setAuthenticatedUser(null);
      setLoginPortal('faculty');
      setRoute({ view: 'entry' });
    };
    window.addEventListener(SCHOOL_SESSION_EXPIRED_EVENT, handleSessionExpired);
    return () => window.removeEventListener(SCHOOL_SESSION_EXPIRED_EVENT, handleSessionExpired);
  }, []);

  useEffect(() => {
    const handlePasswordResetLink = () => {
      if (!hasPasswordResetToken()) return;
      logoutSchoolServer();
      setAuthenticatedUser(null);
      setLoginPortal('faculty');
      setRoute({ view: 'portal' });
    };
    window.addEventListener('hashchange', handlePasswordResetLink);
    return () => window.removeEventListener('hashchange', handlePasswordResetLink);
  }, []);

  useEffect(() => {
    const updateOnlineStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    return () => {
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
    };
  }, []);

  useEffect(() => {
    if (!authenticatedUser || hasSchoolSyncSession(state.settings.schoolServerUrl)) return;
    logoutSchoolServer();
    setAuthenticatedUser(null);
    setLoginPortal('faculty');
    setRoute({ view: 'entry' });
  }, [authenticatedUser, state.settings.schoolServerUrl]);

  const sharedDialogs = (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-700">Loading settings…</div>}>
      {showSettings && (
        <SettingsModal
          settings={state.settings}
          pendingSyncCount={pendingSyncCount}
          isSyncing={isSyncing}
          hasSchoolSession={hasSchoolSession}
          onUpdate={updateSettings}
          onExportBackup={exportEncryptedBackup}
          onImportBackup={importEncryptedBackup}
          onSyncNow={syncNow}
          onResetDemo={resetDemoData}
          onLockNow={lockApp}
          onClose={() => {
            updateSettings({ storageSetupComplete: true });
            setShowSettings(false);
          }}
        />
      )}
      {legalView && (
        <LegalInfoDialog
          initialView={legalView}
          onClose={() => setLegalView(null)}
        />
      )}
    </Suspense>
  );

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h1 className="font-bold text-slate-900">Opening local database…</h1>
          <p className="mt-2 text-sm text-slate-600">
            {storageError || 'Your records are being loaded from this device.'}
          </p>
        </div>
      </div>
    );
  }

  if (route.view === 'entry' || (!hasAuthenticatedSession && route.view !== 'portal')) {
    return (
      <>
        <LoginPortalView
          schoolName={state.settings.schoolName}
          schoolServerUrl={state.settings.schoolServerUrl || ''}
          lastSyncedAt={state.settings.lastSyncedAt}
          pendingSyncCount={pendingSyncCount}
          storageModeLabel={
            state.settings.storageMode === 'school'
              ? 'School Server'
              : state.settings.storageMode === 'drive'
                ? 'Google Drive'
                : 'Local Device'
          }
          onSelectPortal={(portal) => {
            setLoginPortal(portal);
            setRoute({ view: 'portal' });
          }}
          onOpenPrivacy={() => setLegalView('privacy')}
          onOpenTerms={() => setLegalView('terms')}
          onSaveSchoolServerUrl={(schoolServerUrl) => updateSettings({ schoolServerUrl })}
        />
        {sharedDialogs}
      </>
    );
  }

  if (
    (window.location.pathname !== '/' && window.location.pathname !== '/index.html') &&
    (hasAuthenticatedSession || route.view !== 'portal')
  ) {
    return <AppNotFound />;
  }

  if (hasAuthenticatedSession && isLocked) {
    return (
      <Suspense fallback={<div className="p-8 text-center text-sm text-slate-700">Loading secure screen…</div>}>
        <PinLockScreen
          onUnlockPin={unlockWithPin}
          onUnlockRecovery={unlockWithRecovery}
        />
      </Suspense>
    );
  }

  const handleExcelExport = async (exam: Exam, classRecord: typeof state.classes[number] | undefined, papers: typeof state.papers) => {
    setExportError('');
    try {
      const { exportExamToExcel } = await import('./lib/keyParser');
      exportExamToExcel(exam, classRecord, papers);
    } catch (error) {
      console.error('Could not export exam workbook.', error);
      setExportError(error instanceof Error ? error.message : 'The Excel export could not be created.');
    }
  };

  const activeExam =
    route.view === 'exam'
      ? state.exams.find((e) => e.id === route.examId)
      : undefined;
  const activeExamClass = activeExam
    ? state.classes.find((c) => c.id === activeExam.classId)
    : undefined;
  const activeExamPapers = activeExam
    ? state.papers.filter((p) => p.examId === activeExam.id)
    : [];

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F6F8F7] text-slate-900">
      {/* Top Navbar */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:px-6">
          <button
            type="button"
            disabled={route.view === 'portal'}
            aria-label="BantayAral dashboard"
            onClick={() => setRoute({ view: 'home' })}
            className="flex min-w-0 items-center gap-3 text-left disabled:cursor-default"
          >
            <img src="/favicon.svg" alt="" aria-hidden="true" className="h-10 w-10 shrink-0 rounded-xl shadow-xs" />
            <div>
              <div className="font-extrabold text-lg leading-tight text-slate-900">
                BantayAral
              </div>
              <div className="text-[11px] text-slate-600 leading-tight">{t('subtitle')}</div>
            </div>
          </button>

          {route.view !== 'portal' && <nav className="order-3 flex w-full items-center gap-1 overflow-x-auto pb-0.5 text-sm font-semibold md:order-none md:w-auto md:gap-1.5" aria-label="Main navigation">
            <button
              onClick={() => setRoute({ view: 'home' })}
              className={`shrink-0 whitespace-nowrap px-3 py-2 rounded-xl transition sm:px-3.5 ${
                route.view === 'home' || route.view === 'exam'
                  ? 'bg-emerald-50 text-[#0E7C4A]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t('exams')}
            </button>
            <button
              onClick={() => setRoute({ view: 'classes' })}
              className={`shrink-0 whitespace-nowrap px-3 py-2 rounded-xl transition sm:px-3.5 ${
                route.view === 'classes'
                  ? 'bg-emerald-50 text-[#0E7C4A]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t('classes')}
            </button>
            <button
              onClick={() => setRoute({ view: 'class-record' })}
              className={`shrink-0 whitespace-nowrap px-3 py-2 rounded-xl transition sm:px-3.5 ${
                route.view === 'class-record'
                  ? 'bg-emerald-50 text-[#0E7C4A]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t('classRecord')}
            </button>
            <button
              onClick={() => setRoute({ view: 'portal' })}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2 rounded-xl text-slate-700 transition hover:bg-slate-100 sm:px-3.5"
            >
              <School className="w-4 h-4" aria-hidden="true" />
              School Portal
            </button>
            <button
              onClick={() => setRoute({ view: 'print' })}
              className={`shrink-0 whitespace-nowrap px-3 py-2 rounded-xl transition sm:px-3.5 ${
                route.view === 'print'
                  ? 'bg-emerald-50 text-[#0E7C4A]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t('printSheets')}
            </button>
          </nav>}

          {route.view !== 'portal' && <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            {(!isOnline || storageError.startsWith('Working offline')) && (
              <span role="status" className="rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-950 sm:text-xs">
                Working Offline — Changes Queued
              </span>
            )}
            <button
              onClick={() => setShowSettings(true)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-2 py-1.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50 sm:px-2.5 sm:text-[11px]"
              title={`Last synced: ${state.settings.lastSyncedAt ? new Date(state.settings.lastSyncedAt).toLocaleString() : 'Never'}`}
              aria-label={`Storage mode: ${state.settings.storageMode === 'school' ? 'School Server' : state.settings.storageMode === 'drive' ? 'Google Drive' : 'Local Device'}. ${pendingSyncCount} pending changes.`}
            >
              <Cloud className="h-3.5 w-3.5 shrink-0 text-[#0E7C4A]" aria-hidden="true" />
              <span className="hidden sm:inline">
                {state.settings.storageMode === 'school'
                  ? 'School Server'
                  : state.settings.storageMode === 'drive'
                    ? 'Google Drive'
                    : 'Local Device'}
              </span>
              <span className="hidden lg:inline text-slate-600">
                {state.settings.lastSyncedAt
                  ? `Synced ${new Date(state.settings.lastSyncedAt).toLocaleString()}`
                  : 'Not synced'}
              </span>
              {(state.settings.storageMode === 'school' || state.settings.storageMode === 'drive') && (
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-amber-800">{pendingSyncCount}</span>
              )}
              {isSyncing && <span className="animate-pulse text-emerald-700">syncing</span>}
            </button>
            <button
              onClick={() =>
                updateSettings({
                  language: state.settings.language === 'fil' ? 'en' : 'fil',
                })
              }
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100"
              title="Switch Taglish / English"
            >
              {state.settings.language === 'fil' ? 'FIL' : 'EN'}
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
              title="Settings & Backup"
              aria-label="Settings and backup"
            >
              <Settings className="w-4 h-4" />
            </button>
            {authenticatedUser && (
              <>
                <span className="hidden xl:inline max-w-36 truncate text-[11px] font-semibold text-slate-700" title={`${authenticatedUser.name} · ${authenticatedUser.role}`}>
                  {authenticatedUser.name} · {authenticatedUser.role}
                </span>
                <button
                  type="button"
                  onClick={returnToLoginPortal}
                  className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Sign out
                </button>
              </>
            )}
          </div>}
        </div>
      </header>

      {/* Main Content */}
      <Suspense fallback={<div className="mx-auto max-w-6xl p-8 text-center text-sm text-slate-700" role="status">Loading BantayAral feature…</div>}>
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {showStorageNotice && (
          <section className="flex flex-col gap-3 rounded-xl border border-sky-300 bg-sky-50 px-4 py-3 text-slate-950 sm:flex-row sm:items-center sm:justify-between" aria-label="Storage and session notice">
            <p className="text-sm leading-6">
              <strong>Storage &amp; session notice:</strong> records are stored in this browser&apos;s IndexedDB and some
              preferences in localStorage. School sign-in tokens stay in memory; BantayAral does not set session cookies
              or use third-party ad tracking.
            </p>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button type="button" onClick={() => setLegalView('storage')} className="min-h-11 rounded-lg border border-sky-800 px-3 py-2 text-sm font-bold text-sky-950 hover:bg-sky-100">
                Details
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowStorageNotice(false);
                  try {
                    localStorage.setItem(STORAGE_NOTICE_KEY, 'acknowledged');
                    setStorageNoticeError('');
                  } catch {
                    setStorageNoticeError('This browser could not save the notice acknowledgement; it may appear again.');
                  }
                }}
                className="min-h-11 rounded-lg bg-sky-950 px-3 py-2 text-sm font-bold text-white hover:bg-slate-950"
              >
                I understand
              </button>
            </div>
          </section>
        )}
        {storageNoticeError && <p role="status" className="text-sm text-slate-700">{storageNoticeError}</p>}
        {exportError && <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-900">{exportError}</p>}
        {storageError && (
          <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <span>{storageError}</span>
            <button onClick={clearStorageError} className="font-bold hover:underline">Dismiss</button>
          </div>
        )}
        {/* HOME DASHBOARD */}
        {route.view === 'home' && (
          <>
            {/* Quick Action Tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <button
                onClick={() => setRoute({ view: 'classes' })}
                className="flex items-center gap-3 p-4 rounded-2xl bg-[#B8EBD0] hover:bg-[#a3e4c2] text-slate-900 font-bold text-sm transition text-left shadow-xs"
              >
                <Users className="w-6 h-6 text-[#0E7C4A] shrink-0" />
                <div>
                  <div>{t('classes')}</div>
                  <div className="text-[11px] font-medium text-emerald-950">
                    {state.classes.length} section(s)
                  </div>
                </div>
              </button>

              <button
                onClick={() => setRoute({ view: 'print' })}
                className="flex items-center gap-3 p-4 rounded-2xl bg-[#B8EBD0] hover:bg-[#a3e4c2] text-slate-900 font-bold text-sm transition text-left shadow-xs"
              >
                <Printer className="w-6 h-6 text-[#0E7C4A] shrink-0" />
                <div>
                  <div>{t('printSheets')}</div>
                  <div className="text-[11px] font-medium text-emerald-950">
                    Form 20–100 &amp; Custom
                  </div>
                </div>
              </button>

              <button
                onClick={() => setRoute({ view: 'class-record' })}
                className="flex items-center gap-3 p-4 rounded-2xl bg-white border border-slate-200 hover:border-emerald-300 text-slate-900 font-bold text-sm transition text-left shadow-xs"
              >
                <GraduationCap className="w-6 h-6 text-[#0E7C4A] shrink-0" />
                <div>
                  <div>{t('classRecord')}</div>
                  <div className="text-[11px] font-medium text-slate-600">
                    DepEd DO 015, s. 2026
                  </div>
                </div>
              </button>

              <button
                onClick={() => setShowExamModal('new')}
                className="flex items-center gap-3 p-4 rounded-2xl bg-[#0E7C4A] hover:bg-emerald-700 text-white font-bold text-sm transition text-left shadow-xs"
              >
                <Plus className="w-6 h-6 shrink-0" />
                <div>
                  <div>{t('newExam')}</div>
                  <div className="text-[11px] font-medium text-white">
                    Up to 150 items
                  </div>
                </div>
              </button>
            </div>

            {/* Exams List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-slate-900 text-base">{t('exams')}</h2>
                <span className="text-xs text-slate-600">
                  {state.exams.length} exam(s) · Stored on this device
                </span>
              </div>

              {state.exams.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
                  <p className="text-slate-600 text-sm">No exams yet. Create one to start scanning!</p>
                  <button
                    onClick={() => setShowExamModal('new')}
                    className="px-4 py-2 rounded-xl bg-[#0E7C4A] text-white text-sm font-semibold"
                  >
                    + {t('newExam')}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {state.exams.map((exam) => {
                    const cls = state.classes.find((c) => c.id === exam.classId);
                    const papers = state.papers.filter((p) => p.examId === exam.id);
                    const analysis = computeItemAnalysis(exam, papers);

                    return (
                      <div
                        key={exam.id}
                        onClick={() =>
                          setRoute({ view: 'exam', examId: exam.id, sub: 'overview' })
                        }
                        className="bg-white rounded-2xl border border-slate-200 hover:border-emerald-300 p-5 cursor-pointer transition shadow-2xs space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-bold text-slate-900 text-base">
                              {exam.title}
                            </h3>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {cls?.name || 'No class'} · {exam.subject} · {exam.date} ·{' '}
                              {exam.itemCount} items
                            </p>
                          </div>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            {exam.term} · {exam.component}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-[#0E7C4A] text-xs font-semibold">
                            {t('scanned')} {papers.length}/{cls?.students.length || 0}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                            MPS {analysis.mps.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* CLASSES VIEW */}
        {route.view === 'classes' && (
          <div className="space-y-4">
            <button
              onClick={() => setRoute({ view: 'home' })}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-4 h-4" />
              {t('back')}
            </button>
            <ClassesManager
              classes={state.classes}
              defaultSchool={state.settings.schoolName}
              onAddClass={addClass}
              onUpdateClass={updateClass}
              onDeleteClass={deleteClass}
            />
          </div>
        )}

        {/* PRINT SHEETS VIEW */}
        {route.view === 'print' && (
          <div className="space-y-4">
            <button
              onClick={() => setRoute({ view: 'home' })}
              className="no-print inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-4 h-4" />
              {t('back')}
            </button>
            <PrintSheetsView
              exams={state.exams}
              classes={state.classes}
              schoolName={state.settings.schoolName}
              initialExamId={route.examId}
            />
          </div>
        )}

        {/* SCHOOL PORTAL DEMO */}
        {route.view === 'portal' && (
          <FeatureErrorBoundary title="School Portal" onRecover={returnToLoginPortal}>
            <SchoolPortalView
              loginPortal={loginPortal}
              authenticatedUser={authenticatedUser}
              classes={state.classes}
              exams={state.exams}
              papers={state.papers}
              activities={state.activities}
              subjectConfigs={state.subjectConfigs}
              settings={state.settings}
              pendingSyncCount={pendingSyncCount}
              onOpenStorageSettings={() => setShowSettings(true)}
              onAuthenticated={setAuthenticatedUser}
              onSignedOut={returnToLoginPortal}
              onEnterWorkspace={() => setRoute({ view: 'home' })}
              onUpdateActivityScores={updateActivityScores}
              onExitPortal={() => {
                setLoginPortal('faculty');
                setRoute({ view: 'entry' });
              }}
            />
          </FeatureErrorBoundary>
        )}

        {/* CLASS RECORD VIEW */}
        {route.view === 'class-record' && (
          <div className="space-y-4">
            <button
              onClick={() => setRoute({ view: 'home' })}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-4 h-4" />
              {t('back')}
            </button>
            <FeatureErrorBoundary title="Class Record" onRecover={() => setRoute({ view: 'home' })}>
              <ClassRecordView
                classes={state.classes}
                exams={state.exams}
                papers={state.papers}
                activities={state.activities}
                subjectConfigs={state.subjectConfigs}
                onUpdateClass={updateClass}
                onSetSubjectConfig={setSubjectConfig}
                onAddActivity={addActivity}
                onUpdateActivityScores={updateActivityScores}
                onDeleteActivity={deleteActivity}
              />
            </FeatureErrorBoundary>
          </div>
        )}

        {/* EXAM HUB VIEW */}
        {route.view === 'exam' && activeExam && (
          <div className="space-y-5">
            {/* Exam Header */}
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  onClick={() =>
                    route.sub === 'overview'
                      ? setRoute({ view: 'home' })
                      : setRoute({ view: 'exam', examId: activeExam.id, sub: 'overview' })
                  }
                  className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900">
                    {activeExam.title}
                  </h1>
                  <p className="text-xs text-slate-600">
                    {activeExamClass?.name} · {activeExam.subject} · {activeExam.date}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setRoute({ view: 'print', examId: activeExam.id })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold hover:bg-slate-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Sheets
                </button>
                <button
                  onClick={() => setShowExamModal(activeExam)}
                  className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50"
                  title="Edit Exam"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    deleteExam(activeExam.id);
                    setRoute({ view: 'home' });
                  }}
                  className="p-2 rounded-xl bg-white border border-slate-200 text-rose-700 hover:bg-rose-50"
                  title="Delete Exam"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Exam Sub-Navigation Tabs */}
            <div className="no-print flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
              {(
                [
                  { id: 'overview', label: t('summary'), icon: BookOpen },
                  { id: 'scan', label: t('scanPapers'), icon: ScanLine },
                  { id: 'key', label: t('answerKey'), icon: KeyRound },
                  { id: 'results', label: t('results'), icon: ClipboardCheck },
                  { id: 'analysis', label: t('itemAnalysis'), icon: BarChart3 },
                  { id: 'reports', label: 'PDF & Excel', icon: FileText },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = route.sub === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() =>
                      setRoute({ view: 'exam', examId: activeExam.id, sub: tab.id })
                    }
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                      active
                        ? 'bg-[#0E7C4A] text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {route.sub === 'overview' && (() => {
              const analysis = computeItemAnalysis(activeExam, activeExamPapers);
              const mastery = getDepEdMasteryLevel(analysis.mps);
              const keyDone = activeExam.keysBySet.A.filter(
                (k) => k.answers.length > 0 || k.bonus
              ).length;
              const maxPts =
                activeExam.keysBySet.A.reduce((s, k) => s + k.points, 0) ||
                activeExam.itemCount;

              return (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-5 space-y-4">
                    <button
                      onClick={() =>
                        setRoute({ view: 'exam', examId: activeExam.id, sub: 'scan' })
                      }
                      className="w-full py-4 px-5 rounded-full bg-[#0E7C4A] hover:bg-emerald-700 text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-sm transition"
                    >
                      <ScanLine className="w-5 h-5" />
                      {t('scanPapers')}
                    </button>

                    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5 text-sm">
                      <h3 className="font-bold text-slate-900 mb-2">{t('summary')}</h3>
                      <div className="flex justify-between">
                        <span className="text-slate-600">{t('scanned')}</span>
                        <span className="font-semibold">
                          {activeExamPapers.length} / {activeExamClass?.students.length || 0} student
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Items</span>
                        <span className="font-semibold">
                          {activeExam.itemCount} · {activeExam.sheet.choices}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Answer sheet</span>
                        <span className="font-semibold uppercase">
                          {activeExam.sheet.preset}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Key</span>
                        <span className="font-semibold">
                          {keyDone}/{activeExam.itemCount}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Mean</span>
                        <span className="font-semibold">
                          {analysis.mean.toFixed(2)} / {maxPts}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">MPS</span>
                        <span className="font-bold text-[#0E7C4A]">
                          {analysis.mps.toFixed(2)}%
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Mastery</span>
                        <span className="font-semibold">{mastery.label}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">
                          {t('passed')} ({activeExam.passingRate}%)
                        </span>
                        <span className="font-semibold">
                          {analysis.passedCount} / {activeExamPapers.length}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">{t('highestLowest')}</span>
                        <span className="font-semibold">
                          {analysis.highest} · {analysis.lowest}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-7 space-y-2.5">
                    {[
                      {
                        sub: 'key' as const,
                        label: t('answerKey'),
                        desc: 'Tap answers, multi-correct, bonus, points & paste key',
                        icon: KeyRound,
                      },
                      {
                        sub: 'analysis' as const,
                        label: t('competencies'),
                        desc: 'MELC mapping, difficulty (p), discrimination (D) & remediation',
                        icon: Target,
                      },
                      {
                        sub: 'results' as const,
                        label: t('results'),
                        desc: 'Scores, scanned paper images & 1-tap review overrides',
                        icon: ClipboardCheck,
                      },
                      {
                        sub: 'reports' as const,
                        label: t('reportCards'),
                        desc: 'Printable learner report cards & school head test report',
                        icon: FileText,
                      },
                    ].map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={card.sub}
                          onClick={() =>
                            setRoute({ view: 'exam', examId: activeExam.id, sub: card.sub })
                          }
                          className="w-full bg-white hover:border-emerald-300 border border-slate-200 rounded-2xl p-4 flex items-center gap-4 text-left transition"
                        >
                          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0E7C4A] flex items-center justify-center shrink-0">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 text-sm">{card.label}</div>
                            <div className="text-xs text-slate-600">{card.desc}</div>
                          </div>
                        </button>
                      );
                    })}

                    <button
                      onClick={() => void handleExcelExport(activeExam, activeExamClass, activeExamPapers)}
                      className="w-full bg-white hover:border-emerald-300 border border-slate-200 rounded-2xl p-4 flex items-center gap-4 text-left transition"
                    >
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0E7C4A] flex items-center justify-center shrink-0">
                        <FileSpreadsheet className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 text-sm">
                          {t('exportExcel')}
                        </div>
                        <div className="text-xs text-slate-600">
                          Summary, Scores, Answers, Item Analysis, Competencies &amp; Type of Test
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              );
            })()}

            {route.sub === 'scan' && (
              <FeatureErrorBoundary title="Scanner" onRecover={() => setRoute({ view: 'exam', examId: activeExam.id, sub: 'overview' })}>
                <ScannerView
                  exam={activeExam}
                  cls={activeExamClass}
                  existingPapers={activeExamPapers}
                  onSavePaper={upsertScannedPaper}
                  onClose={() =>
                    setRoute({ view: 'exam', examId: activeExam.id, sub: 'overview' })
                  }
                />
              </FeatureErrorBoundary>
            )}

            {route.sub === 'key' && (
              <AnswerKeyEditor exam={activeExam} onUpdateExam={updateExam} />
            )}

            {route.sub === 'results' && (
              <ResultsAndPaperView
                exam={activeExam}
                cls={activeExamClass}
                papers={activeExamPapers}
                onOverrideItem={updatePaperOverride}
                onDeletePaper={deletePaper}
              />
            )}

            {route.sub === 'analysis' && (
              <FeatureErrorBoundary title="Item Analysis" onRecover={() => setRoute({ view: 'exam', examId: activeExam.id, sub: 'overview' })}>
                <ItemAnalysisView
                  exam={activeExam}
                  cls={activeExamClass}
                  papers={activeExamPapers}
                  onUpdateExam={updateExam}
                />
              </FeatureErrorBoundary>
            )}

            {route.sub === 'reports' && (
              <FeatureErrorBoundary title="Reports" onRecover={() => setRoute({ view: 'exam', examId: activeExam.id, sub: 'overview' })}>
                <ReportsView
                  exam={activeExam}
                  cls={activeExamClass}
                  papers={activeExamPapers}
                  schoolName={state.settings.schoolName}
                />
              </FeatureErrorBoundary>
            )}
          </div>
        )}
      </main>

      {/* Modals */}
      {showExamModal && (
        <ExamFormModal
          classes={state.classes}
          initialExam={showExamModal === 'new' ? undefined : showExamModal}
          teacherName={state.settings.teacherName}
          schoolHeadName={state.settings.schoolHeadName}
          onSave={(ex) => {
            if (showExamModal === 'new') {
              addExam(ex);
              setRoute({ view: 'exam', examId: ex.id, sub: 'overview' });
            } else {
              updateExam(ex);
            }
            setShowExamModal(null);
          }}
          onClose={() => setShowExamModal(null)}
        />
      )}

      {sharedDialogs}
      </Suspense>
      <footer className="no-print mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 pb-6 text-sm sm:px-6">
        <p className="text-slate-700">BantayAral · Keep school records secure and use a storage mode approved by your school.</p>
        <nav className="flex flex-wrap gap-2" aria-label="Policy links">
          <button type="button" onClick={() => setLegalView('privacy')} className="min-h-11 rounded-lg px-3 py-2 font-semibold text-emerald-900 underline underline-offset-2 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-800">
            Privacy Policy
          </button>
          <button type="button" onClick={() => setLegalView('terms')} className="min-h-11 rounded-lg px-3 py-2 font-semibold text-emerald-900 underline underline-offset-2 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-800">
            Terms of Use
          </button>
        </nav>
      </footer>
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <BantayAralAppShell />
    </AppProvider>
  );
}

export default App;
