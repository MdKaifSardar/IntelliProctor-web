"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getInviteSummary, acceptInvite } from "@/lib/actions/invite/actions";
import { useAppSelector, useAppDispatch } from "@/store/hooks";
import { setUser, clearUser } from "@/store/modules/auth/slice";
import {
  checkSession,
  loginUser,
  signupUser,
  logoutUser,
} from "@/lib/actions/auth/actions";
import { setMemberships } from "@/store/modules/organization/slice";
import { signOutClient, signIn, signUp, signInWithGoogle } from "@/lib/firebase-client";
import { toast } from "react-hot-toast";

export default function InvitePortal() {
  const params = useParams();
  const router = useRouter();
  const inviteId = params.inviteId as string;
  const dispatch = useAppDispatch();

  const authState = useAppSelector((state) => state.auth);
  const user = authState.user;
  const isAuthLoading = authState.isLoading;

  const [inviteData, setInviteData] = useState<{
    orgName: string;
    role: string;
    email: string;
    orgId: string;
  } | null>(null);

  const [errorMsg, setErrorMsg] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);

  // Form states for Unauth users
  const [isSignUp, setIsSignUp] = useState(false);
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");

  // 1. Fetch Invite Summary & Auth Session
  useEffect(() => {
    async function init() {
      const [resInvite, resSession] = await Promise.all([
        getInviteSummary(inviteId),
        checkSession(),
      ]);

      if (resInvite.success && resInvite.data) {
        setInviteData(resInvite.data);
      } else {
        setErrorMsg(resInvite.error || "Failed to load invite");
      }
      setPageLoading(false);

      if (resSession.success && resSession.data) {
        dispatch(
          setUser({
            uid: resSession.data.uid,
            email: resSession.data.email,
            displayName: resSession.data.displayName,
          }),
        );
      } else {
        dispatch(clearUser());
      }
    }
    init();
  }, [inviteId, dispatch]);

  // 2. Handle Acceptance
  const handleAccept = async () => {
    setIsProcessing(true);
    const res = await acceptInvite(inviteData!.orgId, inviteId);
    if (res.success) {
      toast.success("Successfully joined the organization!");
      router.push(`/org/${inviteData!.orgId}`);
    } else {
      toast.error(res.error || "Failed to accept invite");
      setErrorMsg(res.error || "Failed to accept invite");
    }
    setIsProcessing(false);
  };

  const handleLogoutSwitch = async () => {
    setIsProcessing(true);
    try {
      await signOutClient();
      await logoutUser();
      dispatch(clearUser());
    } catch (err: any) {
      toast.error(err.message || "Failed to log out");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      toast.error("Password is required");
      return;
    }
    if (isSignUp && !displayName) {
      toast.error("Name is required");
      return;
    }

    setIsProcessing(true);
    try {
      let idToken = "";
      if (isSignUp) {
        idToken = await signUp(inviteData!.email, password, displayName);
        toast.success("Account created successfully!");
      } else {
        idToken = await signIn(inviteData!.email, password);
        toast.success("Logged in successfully!");
      }

      // Establish server-side session
      const loginRes = await loginUser(idToken);
      if (!loginRes.success || !loginRes.data) {
        toast.error(loginRes.error || "Failed to establish session");
        setIsProcessing(false);
        return;
      }

      // Update local Redux state
      dispatch(
        setUser({
          uid: loginRes.data.uid,
          email: loginRes.data.email,
          displayName: loginRes.data.displayName,
        }),
      );
      dispatch(
        setMemberships(
          loginRes.data.orgMemberships.map((m) => ({
            orgId: m.orgId,
            orgName: m.orgName,
            role: m.role,
          })),
        ),
      );
    } catch (err: any) {
      toast.error(err.message || "Authentication failed");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleGoogleAuth = async () => {
    setGoogleLoading(true);
    try {
      const idToken = await signInWithGoogle();

      // Try logging in first
      let loginRes = await loginUser(idToken);

      // If user document does not exist yet in Firestore, auto-create it
      if (!loginRes.success && loginRes.error?.includes("No account found")) {
        const payload = JSON.parse(atob(idToken.split(".")[1]));
        const googleName =
          payload.name ?? payload.email?.split("@")[0] ?? "User";
        loginRes = await signupUser(idToken, googleName);
      }

      if (!loginRes.success || !loginRes.data) {
        toast.error(loginRes.error || "Google sign-in failed");
        return;
      }

      // Update Redux state
      dispatch(
        setUser({
          uid: loginRes.data.uid,
          email: loginRes.data.email,
          displayName: loginRes.data.displayName,
        }),
      );
      dispatch(
        setMemberships(
          loginRes.data.orgMemberships.map((m) => ({
            orgId: m.orgId,
            orgName: m.orgName,
            role: m.role,
          })),
        ),
      );
      toast.success("Authenticated with Google!");
    } catch (err: unknown) {
      const msg = (err as Error)?.message;
      if (msg !== "cancelled") {
        toast.error("Google sign-in failed. Please try again.");
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  // Render Loading
  if (pageLoading || isAuthLoading) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center">
        <svg
          className="animate-spin h-8 w-8 text-[var(--color-primary)]"
          viewBox="0 0 24 24"
          fill="none"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      </div>
    );
  }

  // Render Error (Invite Not Found / Invalid)
  if (errorMsg && !inviteData) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-8 text-center shadow-xl">
          <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg
              className="w-8 h-8 text-red-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M6 18L18 6M6 6l12 12"
              ></path>
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-[var(--color-text)] mb-2">
            Invalid Invite
          </h1>
          <p className="text-[var(--color-text-secondary)] mb-6">{errorMsg}</p>
          <button
            onClick={() => router.push("/")}
            className="px-6 py-2.5 rounded-xl bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)] transition text-sm font-medium text-[var(--color-text)]"
          >
            Go to Home
          </button>
        </div>
      </div>
    );
  }

  // STATE 2: Authenticated Check
  if (user) {
    const isMismatch =
      user.email?.toLowerCase().trim() !==
      inviteData!.email.toLowerCase().trim();

    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-8 text-center shadow-xl relative overflow-hidden">
          {/* Decorative Background */}
          <div className="absolute top-0 inset-x-0 h-32 bg-gradient-to-b from-[var(--color-primary)]/10 to-transparent pointer-events-none" />

          {isMismatch ? (
            <>
              {/* Email Mismatch */}
              <div className="w-16 h-16 bg-yellow-500/10 rounded-full flex items-center justify-center mx-auto mb-6 relative">
                <svg
                  className="w-8 h-8 text-yellow-500"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  ></path>
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-[var(--color-text)] mb-3">
                Account Mismatch
              </h1>
              <p className="text-[var(--color-text-secondary)] text-sm mb-6 leading-relaxed">
                You are currently logged in as{" "}
                <strong className="text-[var(--color-text)] font-semibold">
                  {user.email}
                </strong>
                , but this invitation was sent to{" "}
                <strong className="text-[var(--color-text)] font-semibold">
                  {inviteData!.email}
                </strong>
                .
              </p>
              <div className="space-y-3">
                <button
                  onClick={handleLogoutSwitch}
                  disabled={isProcessing}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-yellow-500 to-orange-500 text-white font-medium hover:from-yellow-600 hover:to-orange-600 disabled:opacity-50 transition"
                >
                  {isProcessing ? "Switching..." : "Switch Accounts"}
                </button>
                <button
                  onClick={() => router.push("/")}
                  className="w-full py-2.5 rounded-xl bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)] text-[var(--color-text)] font-medium transition"
                >
                  Back to Dashboard
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Correct Account */}
              <div className="w-16 h-16 bg-[var(--color-primary)]/10 rounded-full flex items-center justify-center mx-auto mb-6 relative">
                <svg
                  className="w-8 h-8 text-[var(--color-primary)]"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                  ></path>
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-[var(--color-text)] mb-2">
                Join {inviteData!.orgName}
              </h1>
              <p className="text-[var(--color-text-secondary)] mb-6 text-sm">
                You've been invited to join as a{" "}
                <span className="font-medium text-[var(--color-text)]">
                  {inviteData!.role.replace("_", " ")}
                </span>
                .
              </p>
              {errorMsg && (
                <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 text-red-500 text-sm rounded-xl">
                  {errorMsg}
                </div>
              )}
              <div className="space-y-3">
                <button
                  onClick={handleAccept}
                  disabled={isProcessing}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 transition"
                >
                  {isProcessing ? "Accepting..." : "Accept Invitation"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // STATE 3: Unauthenticated
  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-8 shadow-xl relative overflow-hidden">
        {/* Decorative Background */}
        <div className="absolute top-0 inset-x-0 h-32 bg-gradient-to-b from-[var(--color-primary)]/10 to-transparent pointer-events-none" />

        <div className="text-center mb-8 relative">
          <div className="w-16 h-16 bg-[var(--color-primary)]/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg
              className="w-8 h-8 text-[var(--color-primary)]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
              ></path>
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-[var(--color-text)] mb-2">
            Join {inviteData!.orgName}
          </h1>
          <p className="text-[var(--color-text-secondary)] text-sm">
            Sign {isSignUp ? "up" : "in"} to accept your invitation to become a{" "}
            {inviteData!.role.replace("_", " ")}.
          </p>
        </div>

        <form onSubmit={handleAuthSubmit} className="space-y-4">
          {/* Email (Always Pre-filled and Disabled) */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5 flex justify-between">
              <span>Email Address</span>
              <span className="text-[var(--color-text-secondary)] text-xs font-normal">
                Locked
              </span>
            </label>
            <input
              type="email"
              value={inviteData!.email}
              disabled
              className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text-secondary)] cursor-not-allowed opacity-80 transition"
            />
          </div>

          {isSignUp && (
            <div>
              <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Jane Doe"
                className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
            />
          </div>

          <button
            type="submit"
            disabled={isProcessing || googleLoading}
            className="w-full py-2.5 mt-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 transition"
          >
            {isProcessing
              ? "Processing..."
              : isSignUp
                ? "Create Account & Join"
                : "Sign In & Join"}
          </button>
        </form>

        {/* Divider */}
        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[var(--color-border)]" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-[var(--color-bg-secondary)] px-2 text-[var(--color-text-secondary)]">
              Or continue with
            </span>
          </div>
        </div>

        {/* Google Sign In */}
        <button
          type="button"
          disabled={isProcessing || googleLoading}
          onClick={handleGoogleAuth}
          className="w-full flex items-center justify-center gap-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] font-medium hover:bg-[var(--color-bg-tertiary)] disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
              fill="#4285F4"
            />
            <path
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              fill="#34A853"
            />
            <path
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              fill="#FBBC05"
            />
            <path
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              fill="#EA4335"
            />
          </svg>
          {googleLoading ? "Signing in\u2026" : "Continue with Google"}
        </button>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => setIsSignUp(!isSignUp)}
            className="text-sm font-medium text-[var(--color-primary)] hover:text-indigo-400 transition"
          >
            {isSignUp
              ? "Already have an account? Sign in"
              : "Need an account? Sign up"}
          </button>
        </div>
      </div>
    </div>
  );
}
