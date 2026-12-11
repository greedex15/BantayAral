import React, { useEffect, useRef, useState } from 'react';
import { ContactRound, IdCard, List, X } from 'lucide-react';

export type LoginPortalKind = 'student' | 'faculty';

interface LoginPortalViewProps {
  schoolName: string;
  schoolServerUrl: string;
  storageModeLabel: string;
  lastSyncedAt?: string;
  pendingSyncCount: number;
  onSelectPortal: (portal: LoginPortalKind) => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  onSaveSchoolServerUrl: (url: string) => void;
}

export const LoginPortalView: React.FC<LoginPortalViewProps> = ({
  schoolName,
  schoolServerUrl,
  storageModeLabel,
  lastSyncedAt,
  pendingSyncCount,
  onSelectPortal,
  onOpenPrivacy,
  onOpenTerms,
  onSaveSchoolServerUrl,
}) => {
  const [servicesOpen, setServicesOpen] = useState(false);
  const [serverUrl, setServerUrl] = useState(schoolServerUrl);
  const [serverUrlError, setServerUrlError] = useState('');
  const [serverUrlSaved, setServerUrlSaved] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const servicesTriggerRef = useRef<HTMLButtonElement>(null);
  const servicesDialogRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => setServerUrl(schoolServerUrl), [schoolServerUrl]);

  useEffect(() => {
    if (!servicesOpen) return;
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setServicesOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = servicesDialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [servicesOpen]);

  const openServices = () => {
    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : servicesTriggerRef.current;
    setServicesOpen(true);
  };

  const saveSchoolServerUrl = () => {
    const value = serverUrl.trim();
    if (value) {
      try {
        const parsed = new URL(value);
        const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
        if (
          (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && localHost)) ||
          parsed.username ||
          parsed.password ||
          parsed.search ||
          parsed.hash
        ) {
          setServerUrlError('Use an HTTPS URL. HTTP is allowed only for localhost development.');
          setServerUrlSaved(false);
          return;
        }
      } catch {
        setServerUrlError('Enter a complete school server URL, such as https://school.example.edu.');
        setServerUrlSaved(false);
        return;
      }
    }

    setServerUrlError('');
    onSaveSchoolServerUrl(value);
    setServerUrlSaved(true);
  };

  return (
    <main className="relative flex min-h-screen items-center overflow-hidden bg-[#0B1D1A] px-4 py-10 text-white sm:px-6">
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-[-7rem] h-80 w-80 rounded-full bg-emerald-500/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 bottom-[-8rem] h-96 w-96 rounded-full bg-cyan-400/10 blur-3xl" />
      <section className="relative mx-auto w-full max-w-6xl">
        <header className="mb-9 text-center">
          <img src="/favicon.svg" alt="BantayAral logo" className="mx-auto h-16 w-16 rounded-2xl shadow-lg" />
          <p className="mt-5 text-xs font-bold uppercase tracking-[0.24em] text-emerald-300">Welcome to</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">BantayAral Login Portal</h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-200 sm:text-base">
            Sign in with an account provided by your school to continue to {schoolName}.
          </p>
        </header>

        <div className="grid gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => onSelectPortal('student')}
            className="group min-h-56 rounded-3xl bg-[#F4C95D] p-6 text-left text-[#29220B] shadow-xl transition hover:-translate-y-1 hover:bg-[#F8D878] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-amber-200"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#72540B] text-amber-50 shadow-inner">
              <IdCard className="h-7 w-7" aria-hidden="true" />
            </span>
            <span className="mt-6 block text-xl font-extrabold">Student Portal</span>
            <span className="mt-2 block text-sm font-medium leading-6 text-[#3D310C]">Access your student account</span>
            <span className="mt-5 block text-xs font-bold text-[#3D310C]">Subjects, schedule, attendance &amp; grades</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPortal('faculty')}
            className="group min-h-56 rounded-3xl bg-[#2859C5] p-6 text-left text-white shadow-xl transition hover:-translate-y-1 hover:bg-[#3268D8] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-blue-200"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#17316D] text-blue-50 shadow-inner">
              <ContactRound className="h-7 w-7" aria-hidden="true" />
            </span>
            <span className="mt-6 block text-xl font-extrabold">Faculty Portal</span>
            <span className="mt-2 block text-sm font-medium leading-6 text-blue-50">Faculty, Admin &amp; OJT online services</span>
            <span className="mt-5 block text-xs font-bold text-blue-100">Teachers · Principal · Co-Users · Super Admin</span>
          </button>

          <button
            ref={servicesTriggerRef}
            type="button"
            onClick={openServices}
            className="group min-h-56 rounded-3xl bg-[#43D6D0] p-6 text-left text-[#073635] shadow-xl transition hover:-translate-y-1 hover:bg-[#65E3DD] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-cyan-100"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#08716D] text-cyan-50 shadow-inner">
              <List className="h-7 w-7" aria-hidden="true" />
            </span>
            <span className="mt-6 block text-xl font-extrabold">Other Services</span>
            <span className="mt-2 block text-sm font-semibold leading-6 text-[#0B4543]">Explore additional services</span>
            <span className="mt-5 block text-xs font-bold text-[#0B4543]">Storage status · Privacy · Help</span>
          </button>
        </div>

        <p className="mt-8 text-center text-xs leading-5 text-slate-300">
          Accounts and roles are provisioned by the Technical/System Admin. There is no public registration.
        </p>
      </section>

      {servicesOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setServicesOpen(false);
          }}
        >
          <section
            ref={servicesDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="other-services-title"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl sm:rounded-3xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-teal-800">BantayAral</p>
                <h2 id="other-services-title" className="mt-1 text-2xl font-extrabold">Other Services</h2>
                <p className="mt-2 text-sm leading-6 text-slate-700">Storage, privacy information, terms, and help.</p>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setServicesOpen(false)}
                aria-label="Close other services"
                className="rounded-xl border border-slate-300 p-2 text-slate-700 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <section className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="font-bold text-slate-900">Storage &amp; sync status</h3>
              <p className="mt-1 text-sm text-slate-700">Current mode: <strong>{storageModeLabel}</strong></p>
              <p className="mt-1 text-xs text-slate-700">
                {pendingSyncCount} pending change(s) · Last synced: {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : 'Never'}
              </p>
              <label className="mt-4 block text-sm font-semibold text-slate-800">
                School server URL for sign-in
                <input
                  type="url"
                  value={serverUrl}
                  onChange={(event) => {
                    setServerUrl(event.target.value);
                    setServerUrlError('');
                    setServerUrlSaved(false);
                  }}
                  placeholder="https://school.example.edu"
                  aria-invalid={Boolean(serverUrlError)}
                  aria-describedby={serverUrlError ? 'entry-server-url-error' : 'entry-server-url-help'}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </label>
              {serverUrlError
                ? <p id="entry-server-url-error" role="alert" className="mt-2 text-sm font-semibold text-rose-800">{serverUrlError}</p>
                : <p id="entry-server-url-help" className="mt-2 text-xs leading-5 text-slate-700">
                  Your school IT admin can provide this address. This is a public server address, not a password or secret.
                </p>}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={saveSchoolServerUrl}
                  className="min-h-11 rounded-xl bg-teal-900 px-4 py-2 text-sm font-bold text-white hover:bg-teal-950"
                >
                  Save server address
                </button>
                {serverUrlSaved && <p role="status" className="text-sm font-semibold text-emerald-900">Server address saved.</p>}
              </div>
            </section>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={onOpenPrivacy} className="min-h-12 rounded-xl border border-slate-300 px-4 py-3 text-left text-sm font-bold text-slate-900 hover:bg-slate-50">
                Data Privacy Policy · RA 10173
              </button>
              <button type="button" onClick={onOpenTerms} className="min-h-12 rounded-xl border border-slate-300 px-4 py-3 text-left text-sm font-bold text-slate-900 hover:bg-slate-50">
                Terms of Use
              </button>
            </div>
            <section className="mt-4 rounded-xl bg-cyan-50 p-4 text-sm leading-6 text-cyan-950">
              <h3 className="font-bold">School resources, announcements &amp; help</h3>
              <p className="mt-1">
                Check with your school Technical/System Admin for current announcements, school resources, or account help.
                Super Admin access is provided through the Faculty Portal and retains system-wide control.
              </p>
            </section>
          </section>
        </div>
      )}
    </main>
  );
};
