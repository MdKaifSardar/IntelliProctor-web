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
  return JSON.parse(raw) as ServiceAccount;
}

const app =
  getApps().length === 0
    ? initializeApp({ credential: cert(getServiceAccount()) })
    : getApps()[0];

/** Firestore instance (admin — bypasses security rules) */
export const adminDb = getFirestore(app);

/** Firebase Auth instance (admin — can verify tokens, manage users) */
export const adminAuth = getAuth(app);
