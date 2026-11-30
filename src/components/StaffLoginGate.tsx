import React, { useState } from 'react';
import {
  ArrowUpRight,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react';
import { getStandalonePublicPortalUrl, isAdminApp, useResilink } from '../context/ResilinkContext';
import { isFirebaseConfigured } from '../lib/firebase';
import { ResilinkLogoMark } from './ResilinkEmblem';
import { getDepartmentBadgeLightClasses, getRoleShortLabel } from '../utils/permissions';

const STAFF_PIN_SESSION_KEY = 'resilink_staff_pin_unlocked';
const VALID_STAFF_PINS = new Set(['2026', 'DMAD2026', 'EORMD2026', 'CAID2026', 'ISAD2026', 'EXEC2026']);

export const StaffLoginGate: React.FC = () => {
  const {
    state,
    loginWithCredentials,
    setTheme,
  } = useResilink();

  const [pinUnlocked, setPinUnlocked] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(STAFF_PIN_SESSION_KEY);
      } catch {
        // Ignore sessionStorage restrictions
      }
    }
    return false;
  });
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const standalonePublicUrl = getStandalonePublicPortalUrl();

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim().toUpperCase();
    if (!VALID_STAFF_PINS.has(cleaned)) {
      setPinError('Invalid Staff Access PIN. Please verify your division access code.');
      return;
    }
    setPinError(null);
    setPinUnlocked(true);
  };

  const handleLockGate = () => {
    setPinUnlocked(false);
    setPinInput('');
    setPinError(null);
    setErrorMsg(null);
    try {
      window.sessionStorage.removeItem(STAFF_PIN_SESSION_KEY);
    } catch {
      // Ignore sessionStorage restrictions
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = loginWithCredentials(identifier, password);
    if (!res.ok) {
      setErrorMsg(res.error || 'Authentication failed.');
    }
  };

  const handleAutofill = (username: string, pass: string) => {
    setIdentifier(username);
    setPassword(pass);
    setErrorMsg(null);
  };

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden flex flex-col justify-between bg-[#0B1220] text-slate-100 relative">
      {/* Subtle architectural grid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #94A3B8 1px, transparent 1px), linear-gradient(to bottom, #94A3B8 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      {/* Top utility bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-3 sm:px-6 pt-4 sm:pt-5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <ResilinkLogoMark size={32} />
          <div>
            <div className="text-sm tracking-tight text-white leading-none">
              <strong className="font-extrabold">AGAP</strong>
              <span className="font-normal text-[#F59E0B]">AY</span>
            </div>
            <div className="text-[10px] font-semibold tracking-widest text-slate-400 uppercase mt-0.5">
              BATANGAS COMMAND PORTAL
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg border text-[11px] font-semibold whitespace-nowrap ${
              isFirebaseConfigured
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-amber-300'
            }`}
          >
            {isFirebaseConfigured ? (
              <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <CloudOff className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
            )}
            <span>
              {isFirebaseConfigured ? 'Cloud Sync: Live' : 'Local Mode: Add Firebase Keys'}
            </span>
          </div>

          {!isAdminApp && (
            <a
              href={standalonePublicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="tactile min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900/90 text-xs font-medium text-slate-200 hover:border-[#F59E0B] whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span className="hidden sm:inline">Public Community Portal</span>
              <span className="sm:hidden">Public Portal</span>
              <ArrowUpRight className="w-3 h-3 text-slate-400" />
            </a>
          )}

          <button
            type="button"
            onClick={() => setTheme(state.theme === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle workspace color theme"
            className="tactile min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-200 hover:border-[#F59E0B]"
          >
            {state.theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#F59E0B]" />
            ) : (
              <Moon className="w-4 h-4 text-slate-300" />
            )}
          </button>
        </div>
      </header>

      {/* Main Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        {!pinUnlocked ? (
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#F6F8FA] dark:bg-[#1E293B] text-[#0F172A] dark:text-slate-100 shadow-2xl overflow-hidden">
            {/* Midnight-Navy Card Header */}
            <div className="bg-[#0B1220] px-6 py-5 border-b border-slate-800 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5 text-[#F59E0B]" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-extrabold tracking-tight text-white">
                  Staff Access PIN Required
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Authorized Batangas DRRMO Command Access Gate
                </p>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Enter the Staff Workspace PIN to access the 5-department selector and operations console. Public citizens do not need a PIN and can use the Community Portal directly.
              </p>

              {pinError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#E11D48]/40 bg-[#E11D48]/12 px-4 py-3 flex items-start gap-2.5 text-xs text-[#BE123C] dark:text-rose-200"
                >
                  <ShieldAlert className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
                  <div className="font-semibold leading-relaxed">{pinError}</div>
                </div>
              )}

              <form onSubmit={handlePinSubmit} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="resilink-staff-pin"
                    className="block text-xs font-bold text-[#0F172A] dark:text-slate-200 mb-1.5"
                  >
                    Staff Access PIN
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="resilink-staff-pin"
                      type={showPin ? 'text' : 'password'}
                      inputMode="numeric"
                      autoComplete="off"
                      required
                      value={pinInput}
                      onChange={(e) => {
                        setPinInput(e.target.value);
                        if (pinError) setPinError(null);
                      }}
                      placeholder="Enter Staff Access PIN"
                      className="w-full h-11 pl-9 pr-11 max-sm:text-base sm:text-sm font-mono tracking-widest rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                      className="tactile absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-slate-500 hover:text-[#0F172A] dark:hover:text-slate-200"
                    >
                      {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      Testing Demo PIN:{' '}
                      <span className="font-mono font-bold text-[#0F172A] dark:text-[#F59E0B]">
                        2026
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPinInput('2026');
                        setPinError(null);
                      }}
                      className="text-[11px] font-semibold text-[#D97706] dark:text-[#F59E0B] hover:underline"
                    >
                      Autofill PIN
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="tactile w-full min-h-[44px] rounded-lg bg-[#F59E0B] hover:bg-amber-400 text-[#0B1220] text-xs font-extrabold tracking-wide flex items-center justify-center gap-2 shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Unlock 5-Division Selector
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#F6F8FA] dark:bg-[#1E293B] text-[#0F172A] dark:text-slate-100 shadow-2xl overflow-hidden">
            {/* Midnight-Navy Card Header */}
            <div className="bg-[#0B1220] px-6 py-5 border-b border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <ResilinkLogoMark size={40} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-extrabold tracking-tight text-white">
                      RESI<span className="text-[#F59E0B]">LINK</span>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#F59E0B] text-[10px] font-bold tracking-wider uppercase whitespace-nowrap">
                      5-Division Command Portal
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">
                    Sign in with your division credentials to enter the Response Workspace
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLockGate}
                title="Re-lock Staff Access PIN Gate"
                className="tactile inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-[11px] font-semibold text-slate-300 hover:border-[#F59E0B] hover:text-white shrink-0"
              >
                <Lock className="w-3 h-3 text-[#F59E0B]" />
                <span className="hidden sm:inline">Lock Gate</span>
              </button>
            </div>

            {/* Login Form Body */}
            <div className="p-6 space-y-5">
              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#E11D48]/40 bg-[#E11D48]/12 px-4 py-3 flex items-start gap-2.5 text-xs text-[#BE123C] dark:text-rose-200"
                >
                  <ShieldAlert className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
                  <div className="font-semibold leading-relaxed">{errorMsg}</div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="resilink-login-id"
                      className="block text-xs font-bold text-[#0F172A] dark:text-slate-200 mb-1.5"
                    >
                      Username / Email
                    </label>
                    <div className="relative">
                      <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="resilink-login-id"
                        type="text"
                        required
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="e.g. dave.aguete or rafael.dmad"
                        className="w-full h-10 pl-9 pr-3 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/60"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="resilink-login-password"
                      className="block text-xs font-bold text-[#0F172A] dark:text-slate-200 mb-1.5"
                    >
                      Password / Passcode
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="resilink-login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your staff passcode"
                        className="w-full h-10 pl-9 pr-11 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        title={showPassword ? 'Hide password' : 'Show password'}
                        className="tactile absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-slate-500 hover:text-[#0F172A] dark:hover:text-slate-200"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  className="tactile w-full min-h-[44px] rounded-lg bg-[#F59E0B] hover:bg-amber-400 text-[#0B1220] text-xs font-extrabold tracking-wide flex items-center justify-center gap-2 shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Sign in to Workspace
                </button>
              </form>

              {/* Quick-Switch 5-Division Demo Accounts Panel */}
              <div className="pt-4 border-t border-[#CBD5E1] dark:border-slate-700 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#F59E0B]" />
                    Quick Demo Accounts (5 Divisions · 3 Tiers)
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Click chip to autofill credentials
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {state.staffMembers.map((staff) => {
                    const roleShort = getRoleShortLabel(staff.role);
                    const isSelected =
                      identifier.trim().toLowerCase() === staff.username.toLowerCase() &&
                      password === staff.password;

                    return (
                      <button
                        key={staff.id}
                        type="button"
                        onClick={() => handleAutofill(staff.username, staff.password)}
                        className={`tactile min-h-[44px] text-left px-2.5 py-2 rounded-lg border text-[11px] transition-colors ${
                          isSelected
                            ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#0F172A] dark:text-amber-200 ring-1 ring-[#F59E0B]/50'
                            : !staff.enabled
                            ? 'border-[#E11D48]/35 bg-rose-50/80 dark:bg-rose-950/30 text-slate-700 dark:text-slate-300'
                            : 'border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900/70 text-[#0F172A] dark:text-slate-200 hover:border-[#F59E0B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 text-[9px] font-mono font-bold rounded border ${getDepartmentBadgeLightClasses(
                              staff.department
                            )}`}
                          >
                            {staff.department}
                          </span>
                          <span className="font-mono text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                            {roleShort}
                          </span>
                        </div>
                        <div className="font-bold mt-1 truncate flex items-center gap-1.5">
                          <span className="truncate">{staff.fullName}</span>
                          {!staff.enabled && (
                            <span className="px-1 py-0.2 rounded bg-[#E11D48] text-white text-[9px] font-bold shrink-0">
                              Disabled
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {staff.username} / {staff.password}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer note */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 pb-5 text-center text-[11px] text-slate-400">
        AGAPAY Response Workspace · 5-Division Organizational Architecture synced with ISAD User &amp; Access Control
      </footer>
    </div>
  );
};
