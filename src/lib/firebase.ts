import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Firestore, getFirestore, initializeFirestore } from 'firebase/firestore';

/**
 * Firebase Web App Configuration (RESILINK Cloud Sync)
 * ---------------------------------------------------------------------------
 * Configured directly for single-deployment Staff (/) & Public (?portal=public)
 * real-time Firestore synchronization without requiring .env secrets.
 */
const firebaseConfig = {
  apiKey: 'AIzaSyAHCosKwZEvuOrZnlrOB0JUI_mw-9WVldc',
  authDomain: 'resilink-910fc.firebaseapp.com',
  projectId: 'resilink-910fc',
  storageBucket: 'resilink-910fc.firebasestorage.app',
  messagingSenderId: '29735482680',
  appId: '1:29735482680:web:10c3e5fe8b0f2b0c4c3dcd',
  measurementId: 'G-F7KDN79R6Q',
};

function isPlaceholderValue(value: unknown): boolean {
  if (typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  const upper = trimmed.toUpperCase();
  return (
    upper.startsWith('YOUR_') ||
    upper.startsWith('MY_') ||
    upper.startsWith('PASTE_') ||
    upper.startsWith('REPLACE_') ||
    upper.includes('PLACEHOLDER') ||
    upper.includes('CHANGE_ME') ||
    upper.includes('<') ||
    upper.includes('>')
  );
}

export const isFirebaseConfigured: boolean =
  !isPlaceholderValue(firebaseConfig.apiKey) &&
  !isPlaceholderValue(firebaseConfig.projectId);

if (!isFirebaseConfigured) {
  console.warn(
    '[RESILINK] Firebase is running in Local Mode (isFirebaseConfigured=false). Paste real apiKey and projectId in src/lib/firebase.ts to enable live cross-device Firestore sync.'
  );
}

let firebaseApp: FirebaseApp | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  try {
    firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    try {
      db = initializeFirestore(firebaseApp, {
        experimentalForceLongPolling: true,
      });
    } catch {
      db = getFirestore(firebaseApp);
    }
  } catch (err) {
    console.warn('[RESILINK] Firebase initialization skipped due to config error:', err);
    firebaseApp = null;
    db = null;
  }
}

export { firebaseApp, db };
