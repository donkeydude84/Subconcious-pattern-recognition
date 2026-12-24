import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cloud, Download, LogIn, LogOut, ShieldAlert, Trash2, X } from 'lucide-react';
import type { AuthUserProfile } from '../lib/firebase.ts';

interface SettingsModalProps {
  authUser: AuthUserProfile | null;
  firebaseConfigured: boolean;
  entryCount: number;
  cloudSyncCount: number;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onExportJson: () => void;
  onDeleteAllData: () => Promise<void>;
  onClose: () => void;
}

export default function SettingsModal({
  authUser,
  firebaseConfigured,
  entryCount,
  cloudSyncCount,
  onSignIn,
  onSignOut,
  onExportJson,
  onDeleteAllData,
  onClose,
}: SettingsModalProps) {
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wipeBusy, setWipeBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  async function handleGoogleSignIn() {
    setAuthError(null);
    setStatusNote(null);
    setAuthBusy(true);
    try {
      await onSignIn();
      setStatusNote('Signed in. Compact Ledger Records will now sync to Firestore.');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not complete Google Sign-In.'
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    setAuthError(null);
    setStatusNote(null);
    setAuthBusy(true);
    try {
      await onSignOut();
      setStatusNote('Signed out. Local archive stays on this device.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-out failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleConfirmDeleteAll() {
    setAuthError(null);
    setWipeBusy(true);
    try {
      await onDeleteAllData();
      setConfirmWipe(false);
      setStatusNote(
        authUser
          ? 'All local and cloud Ledger Records deleted.'
          : 'All local data deleted from this device.'
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not delete all data.');
    } finally {
      setWipeBusy(false);
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040507]/85 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto subtext-scroll rounded-2xl dossier-card p-5 sm:p-6 space-y-5 dossier-enter">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="font-mono text-[10px] tracking-widest text-[#D9383A]">
              ARCHIVE &amp; PRIVACY
            </p>
            <h2 id="settings-modal-title" className="font-serif text-3xl leading-tight text-[#ECEAE4]">
              Settings
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-lg text-[#8C93A0] hover:text-[#ECEAE4] hover:bg-[#151923] transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Cloud Memory & Google Sign-In */}
        <section className="rounded-xl border border-[#1E232E] bg-[#07080B] p-4 space-y-3">
          <div className="flex items-center gap-2 font-mono text-[10px] tracking-wider text-[#ECEAE4]">
            <Cloud className="w-3.5 h-3.5 text-[#D9383A]" aria-hidden="true" />
            <span>LONGITUDINAL CLOUD MEMORY</span>
          </div>

          {authUser ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#ECEAE4] truncate">
                    {authUser.displayName || authUser.email || 'Signed-in account'}
                  </p>
                  <p className="font-mono text-[10px] text-[#8C93A0] truncate">
                    {authUser.email || authUser.uid}
                  </p>
                </div>
                <span className="shrink-0 rounded bg-[#141824] border border-[#2B3242] px-2 py-0.5 font-mono text-[10px] text-[#ECEAE4] tabular-nums">
                  {cloudSyncCount} SYNCED
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-[#8C93A0]">
                Only compact 120–150 token Ledger Records are saved to Firestore. Raw audio is processed in memory and discarded immediately.
              </p>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleSignOut()}
                className="min-h-[44px] w-full rounded-lg border border-[#2B3242] bg-[#0F1117] hover:bg-[#151923] text-xs font-medium text-[#ECEAE4] inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{authBusy ? 'Signing out...' : 'Sign Out'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-[11px] leading-relaxed text-[#8C93A0]">
                Entry #1 works with zero login using localStorage. Sign in with Google to sync compact Ledger Records across Entry #2+ so recurring loops are detected automatically.
              </p>
              {firebaseConfigured ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="min-h-[44px] w-full rounded-lg bg-[#ECEAE4] hover:bg-white text-xs font-semibold text-[#07080B] inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{authBusy ? 'Connecting...' : 'Sign in with Google'}</span>
                </button>
              ) : (
                <p className="rounded-lg border border-[#2B3242] bg-[#0F1117] p-2.5 font-mono text-[10px] leading-relaxed text-[#8C93A0]">
                  Cloud sync unavailable until <span className="text-[#ECEAE4]">VITE_FIREBASE_*</span> env vars are configured. Local storage remains active.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Export JSON */}
        <section className="rounded-xl border border-[#1E232E] bg-[#07080B] p-4 space-y-2.5">
          <p className="font-mono text-[10px] tracking-wider text-[#ECEAE4]">
            EXPORT ARCHIVE ({entryCount} {entryCount === 1 ? 'ENTRY' : 'ENTRIES'})
          </p>
          <p className="text-[11px] text-[#8C93A0] leading-relaxed">
            Download a portable JSON backup of your entries and dossiers. Raw audio is never included.
          </p>
          <button
            type="button"
            disabled={entryCount === 0}
            onClick={onExportJson}
            className="min-h-[44px] w-full rounded-lg border border-[#2B3242] bg-[#0F1117] hover:bg-[#151923] text-xs font-medium text-[#ECEAE4] inline-flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export JSON Backup</span>
          </button>
        </section>

        {/* Danger Zone: Delete All Data */}
        <section className="rounded-xl border border-[#4A2022] bg-[#160D0E] p-4 space-y-2.5">
          <div className="flex items-center gap-2 font-mono text-[10px] tracking-wider text-[#F2A0A2]">
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            <span>DELETE ALL DATA</span>
          </div>
          <p className="text-[11px] text-[#C7C3BA] leading-relaxed">
            Permanently wipes all local entries, drafts, synthesis, and plan state
            {authUser ? ', plus your synced Firestore Ledger Records' : ''}.
          </p>

          {confirmWipe ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={wipeBusy}
                onClick={() => setConfirmWipe(false)}
                className="min-h-[44px] rounded-lg border border-[#2B3242] bg-[#07080B] text-xs font-medium text-[#ECEAE4]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={wipeBusy}
                onClick={() => void handleConfirmDeleteAll()}
                className="min-h-[44px] rounded-lg bg-[#D9383A] hover:bg-[#E24446] text-xs font-semibold text-[#ECEAE4] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{wipeBusy ? 'Deleting...' : 'Confirm Wipe'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="min-h-[44px] w-full rounded-lg border border-[#D9383A]/55 bg-[#07080B] hover:bg-[#231012] text-xs font-semibold text-[#F2A0A2] inline-flex items-center justify-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Delete All Data</span>
            </button>
          )}
        </section>

        {statusNote && (
          <p role="status" className="rounded-lg border border-[#2B3242] bg-[#0F1117] p-3 text-xs text-[#ECEAE4]">
            {statusNote}
          </p>
        )}
        {authError && (
          <p role="alert" className="rounded-lg border border-[#4A2022] bg-[#190D0E] p-3 text-xs text-[#F2A0A2]">
            {authError}
          </p>
        )}
      </div>
    </div>,
    document.body
  );
}
