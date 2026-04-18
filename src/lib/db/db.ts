import {
  initializeApp,
  getApps,
  cert,
  type ServiceAccount,
} from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

function getServiceAccount(): ServiceAccount {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_KEY environment variable is not set.",
    );
  }
  
  try {
    return JSON.parse(raw) as ServiceAccount;
  } catch (initialError) {
    try {
      // 1. If single slashes were stripped, re-escape them
      let repaired = raw.replace(/\\n/g, '\\\\n');
      // 2. If it is multiline unescaped text (bad control chars), escape physical newlines
      repaired = repaired.replace(/\n/g, '\\n');
      
      return JSON.parse(repaired) as ServiceAccount;
    } catch (repairError) {
      // Throw safely with context if both strategies fail
      throw new Error(
        `FIREBASE_SERVICE_ACCOUNT_KEY config is completely malformed: ${(initialError as Error).message}. Ensure your JSON is compressed into a single line or properly escaped.`
      );
    }
  }
}

const app =
  getApps().length === 0
    ? initializeApp({ credential: cert(getServiceAccount()) })
    : getApps()[0];

/** Firestore instance (admin — bypasses security rules) */
export const adminDb = getFirestore(app);

/** Firebase Auth instance (admin — can verify tokens, manage users) */
export const adminAuth = getAuth(app);
