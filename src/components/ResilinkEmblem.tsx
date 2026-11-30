import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useResilink } from '../context/ResilinkContext';

export const ResilinkLogoMark: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M20 3L34 8.5V19C34 27.8 27.9 34.4 20 37C12.1 34.4 6 27.8 6 19V8.5L20 3Z"
      stroke="#F59E0B"
      strokeWidth="2.4"
      strokeLinejoin="round"
      fill="#F59E0B"
      fillOpacity="0.14"
    />
    <path
      d="M20 7.5L30 11.5V19.2C30 25.7 25.6 30.8 20 32.8C14.4 30.8 10 25.7 10 19.2V11.5L20 7.5Z"
      stroke="#F59E0B"
      strokeWidth="1.4"
      strokeOpacity="0.55"
      strokeLinejoin="round"
    />
    <path
      d="M11.5 20H15.5L18 14.5L21.5 25.5L24.5 18L26.5 20H28.5"
      stroke="#F59E0B"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const LaunchSplashOverlay: React.FC = () => {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 1400);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[10060] flex flex-col items-center justify-center bg-[#0B1220] text-white select-none"
          aria-live="polite"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center px-6 w-full max-w-xs"
          >
            <div className="relative flex items-center justify-center w-24 h-24 mb-5">
              <div className="absolute inset-0 rounded-full border-2 border-slate-800" />
              <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#F59E0B] border-r-[#F59E0B]/40 animate-spin" />
              <ResilinkLogoMark size={52} />
            </div>

            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="text-3xl tracking-tight text-white"
            >
              <span>
                <strong className="font-extrabold">AGAP</strong>
                <span className="font-normal text-[#F59E0B]">AY</span>
              </span>
            </motion.div>

            <div className="mt-1.5 text-[10px] font-bold tracking-[0.22em] text-slate-400 uppercase">
              BATANGAS PDRRMC · RESILIENCE NETWORK
            </div>

            {/* Smooth 1.4s Startup Progress Bar */}
            <div className="mt-5 w-full h-1.5 rounded-full bg-slate-800/90 overflow-hidden border border-slate-700/60">
              <motion.div
                initial={{ width: '0%' }}
                animate={{ width: '100%' }}
                transition={{ duration: 1.25, ease: [0.16, 1, 0.3, 1] }}
                className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-amber-400 to-[#F59E0B]"
              />
            </div>

            <div className="mt-2.5 flex items-center gap-2 text-xs font-medium text-slate-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Initializing Batangas live sync...</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const WelcomeAnimationOverlay: React.FC = () => {
  const { showWelcomeOverlay, dismissWelcomeOverlay, activeUser } = useResilink();

  return (
    <AnimatePresence>
      {showWelcomeOverlay && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={dismissWelcomeOverlay}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#0B1220]/90 backdrop-blur-sm cursor-pointer"
        >
          <motion.div
            initial={{ scale: 0.85, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center px-8 py-10 rounded-2xl border border-slate-700/70 bg-[#0F172A] shadow-2xl max-w-md"
          >
            <motion.div
              initial={{ rotate: -15, scale: 0.7 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="mb-4"
            >
              <ResilinkLogoMark size={72} />
            </motion.div>
            <h2 className="text-2xl tracking-tight text-white">
              <span>
                <strong className="font-extrabold">AGAP</strong>
                <span className="font-normal text-[#F59E0B]">AY</span>
              </span>
            </h2>
            <p className="text-xs font-medium tracking-widest text-slate-400 uppercase mt-1">
              Response Workspace · Batangas Provincial Command
            </p>
            <div className="mt-5 px-4 py-2 rounded-lg bg-slate-800/80 border border-slate-700 text-xs text-slate-200">
              Signed in as <span className="font-semibold text-[#F59E0B]">{activeUser.fullName}</span> · {activeUser.role}
            </div>
            <p className="mt-4 text-[11px] text-slate-400">Click anywhere to continue</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
