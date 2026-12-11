import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export type LegalView = 'privacy' | 'terms' | 'storage';

interface LegalInfoDialogProps {
  initialView: LegalView;
  onClose: () => void;
}

export const LegalInfoDialog: React.FC<LegalInfoDialogProps> = ({ initialView, onClose }) => {
  const [view, setView] = useState(initialView);
  const closeButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialog.current) return;
      const focusable = [...dialog.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )];
      if (focusable.length === 0) return;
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
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-dialog-title"
        className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">BantayAral</p>
            <h2 id="legal-dialog-title" className="text-lg font-extrabold text-slate-950">
              {view === 'privacy' ? 'Privacy Policy' : view === 'terms' ? 'Terms of Use' : 'Storage & Session Notice'}
            </h2>
          </div>
          <button
            ref={closeButton}
            type="button"
            aria-label="Close legal information"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <nav className="flex gap-2 border-b border-slate-200 px-4 py-2 sm:px-6" aria-label="Legal information">
          <button
            type="button"
            aria-pressed={view === 'privacy'}
            onClick={() => setView('privacy')}
            className={`rounded-lg px-3 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-800 ${
              view === 'privacy' ? 'bg-emerald-800 text-white' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            Privacy
          </button>
          <button
            type="button"
            aria-pressed={view === 'terms'}
            onClick={() => setView('terms')}
            className={`rounded-lg px-3 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-800 ${
              view === 'terms' ? 'bg-emerald-800 text-white' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            Terms of Use
          </button>
          <button
            type="button"
            aria-pressed={view === 'storage'}
            onClick={() => setView('storage')}
            className={`rounded-lg px-3 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-800 ${
              view === 'storage' ? 'bg-emerald-800 text-white' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            Storage
          </button>
        </nav>

        <div className="overflow-y-auto px-4 py-5 text-sm leading-6 text-slate-800 sm:px-6">
          {view === 'privacy' ? (
            <div className="space-y-5">
              <p className="text-xs font-semibold text-slate-700">Last updated: December 11, 2026 · Philippine Data Privacy Act of 2012 (RA 10173)</p>
              <p>
                BantayAral is designed for school assessment and record-keeping. The school using it decides the lawful
                basis, notices, access, and retention period for its records and is responsible for meeting its obligations
                under RA 10173 and its implementing rules. This notice describes the app&apos;s data handling; it is not legal advice.
              </p>
              <section>
                <h3 className="font-bold text-slate-950">Data used in the app</h3>
                <p>
                  Depending on the features a school uses, records may include student names and school IDs, class and
                  subject rosters, assessment answer sheets and images, scores, grades, attendance, schedules, teacher
                  and OJT account details, review decisions, and audit events. App settings and backup files may also
                  contain school and teacher names.
                </p>
              </section>
              <section>
                <h3 className="font-bold text-slate-950">Purpose and access</h3>
                <p>
                  Records support assessment, OMR scanning, class records, attendance, student transparency, and school
                  administration. School-server access is role- and class-scoped. Students see only their own student
                  records; teachers and OJT Co-Users are limited to assigned scopes; account provisioning is restricted
                  to the Technical/System Admin. Protected edits wait for a Principal&apos;s review.
                </p>
              </section>
              <section>
                <h3 className="font-bold text-slate-950">Where records are stored</h3>
                <ul className="list-disc space-y-1 pl-5">
                  <li><strong>Local Device:</strong> records are stored in the browser&apos;s IndexedDB database and some preferences in localStorage. They remain subject to the device/browser profile and its backups.</li>
                  <li><strong>Google Drive:</strong> when configured and authorized, encrypted backup snapshots are uploaded to the user&apos;s Drive. The backup passphrase is not sent to Drive.</li>
                  <li><strong>School Server:</strong> selected records sync to the school&apos;s configured server. HTTPS protects data in transit; school administrators manage server access, retention, and backups.</li>
                </ul>
              </section>
              <section>
                <h3 className="font-bold text-slate-950">Network, retention, and your rights</h3>
                <p>
                  Standalone use does not require an account. Network requests are used for features you enable, such as
                  licensing, updates, Google Drive, or the school server; the app does not use advertising or analytics
                  trackers. The school should define retention and handle access, correction, objection, erasure, or other
                  data-subject requests as applicable. Use the app&apos;s backup/restore controls before changing devices.
                  Archived server records and audit history are retained rather than hard-deleted.
                </p>
              </section>
              <p className="rounded-lg bg-slate-100 p-3 text-xs">
                Ask your school&apos;s Data Protection Officer or administrator about its privacy notice, retention schedule,
                and requests concerning your records. If Turnstile is enabled for public sign-in, Cloudflare processes
                challenge data to help prevent automated abuse.
              </p>
            </div>
          ) : view === 'terms' ? (
            <div className="space-y-5">
              <p className="text-xs font-semibold text-slate-700">Last updated: December 11, 2026</p>
              <section>
                <h3 className="font-bold text-slate-950">Authorized school use</h3>
                <p>
                  Use BantayAral only for legitimate school activities and records you are authorized to handle. Keep
                  devices and credentials secure, use accurate information, and do not access or disclose another
                  student&apos;s records outside your role.
                </p>
              </section>
              <section>
                <h3 className="font-bold text-slate-950">Accounts and roles</h3>
                <p>
                  The Technical/System Admin exclusively provisions accounts and assigns roles, scopes, and OJT
                  supervisor links. Do not share accounts or attempt to bypass role-based access controls.
                </p>
              </section>
              <section>
                <h3 className="font-bold text-slate-950">Academic edits and records</h3>
                <p>
                  Protected edits are submitted with a justification and remain pending until a different Principal
                  approves or rejects them. Accounts and academic records are archived or deactivated rather than
                  hard-deleted; review and security events are retained in an append-only audit history.
                </p>
              </section>
              <section>
                <h3 className="font-bold text-slate-950">Backups and school responsibility</h3>
                <p>
                  You are responsible for safeguarding backup passphrases and using storage modes approved by your
                  school. The school is responsible for its server configuration, network, user authorization, backup,
                  and retention practices. Stop using the service if you suspect unauthorized access and notify the
                  school administrator.
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-5">
              <p>
                BantayAral stores its offline database in this browser&apos;s IndexedDB. Some settings and the School Portal
                preview also use localStorage. Browser storage is not a substitute for a backup and may be removed by
                clearing browser data or uninstalling the app.
              </p>
              <p>
                School Server and Google Drive authentication tokens are held in memory for the active tab/session. This
                app does not set session cookies. It does not include third-party advertising cookies or analytics
                trackers. If your school enables Turnstile for sign-in, Cloudflare receives the anti-abuse challenge
                request.
              </p>
              <p>
                Choose Local Device, Google Drive, or School Server in Storage &amp; Sync. Local Device works offline;
                Drive and School Server need a network connection to sync. Keep encrypted backups and their passphrases
                safe, lock shared devices, and sign out of School Portal when finished.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
