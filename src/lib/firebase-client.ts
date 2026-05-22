import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  type Auth,
  type User,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
};

/**
 * Lazy-initialize Firebase client. This prevents errors during
 * Next.js static prerendering when env vars are not available.
 */
let _app: FirebaseApp | null = null;
let _auth: Auth | null = null;

function getFirebaseApp(): FirebaseApp {
  if (!_app) {
    _app =
      getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
  }
  return _app;
}

function getFirebaseAuth(): Auth {
  if (!_auth) {
    _auth = getAuth(getFirebaseApp());
  }
  return _auth;
}

if (typeof window !== "undefined") {
  // Eagerly pre-warm the Firebase Auth instance to load credentials from IndexedDB in the background
  setTimeout(() => {
    try {
      getFirebaseAuth();
    } catch (e) {
      console.warn("Failed to eager-initialize Firebase Auth:", e);
    }
  }, 0);
}

/**
 * Sign in with email/password. Returns the Firebase ID token.
 */
export async function signIn(email: string, password: string): Promise<string> {
  const auth = getFirebaseAuth();
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user.getIdToken();
}

/**
 * Sign up with email/password. Returns the Firebase ID token.
 */
export async function signUp(
  email: string,
  password: string,
  displayName: string,
): Promise<string> {
  const auth = getFirebaseAuth();
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName });
  return cred.user.getIdToken();
}

/**
 * Sign out of Firebase client-side.
 */
export async function signOutClient() {
  const auth = getFirebaseAuth();
  await firebaseSignOut(auth);
}

/**
 * Get the current Firebase user (client-side).
 */
export function getCurrentFirebaseUser(): User | null {
  const auth = getFirebaseAuth();
  return auth.currentUser;
}

/**
 * Get a fresh ID token for the current user.
 * Wait for auth initialization if currentUser is not yet populated.
 */
export async function getIdToken(): Promise<string | null> {
  const auth = getFirebaseAuth();
  if (auth.currentUser) {
    return auth.currentUser.getIdToken(true);
  }

  return new Promise<string | null>((resolve) => {
    let resolved = false;
    
    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        unsubscribe();
        resolve(null);
      }
    }, 15000);

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        unsubscribe();
        if (!user) {
          resolve(null);
        } else {
          try {
            const token = await user.getIdToken(true);
            resolve(token);
          } catch {
            resolve(null);
          }
        }
      }
    });
  });
}

/**
 * Sign in with Google popup. Returns the Firebase ID token.
 * Includes popup-close detection to prevent hanging if the user
 * closes the popup manually (signInWithPopup can fail to reject).
 */
export async function signInWithGoogle(): Promise<string> {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  // Open popup manually so we can monitor when it closes
  const result = await signInWithPopup(auth, provider).catch((err) => {
    const code = (err as { code?: string }).code;
    if (
      code === "auth/popup-closed-by-user" ||
      code === "auth/cancelled-popup-request"
    ) {
      throw new Error("cancelled");
    }
    throw err;
  });

  return result.user.getIdToken();
}
