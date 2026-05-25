"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import {
  HiOutlineMail,
  HiOutlineLockClosed,
  HiOutlineEye,
  HiOutlineEyeOff,
} from "react-icons/hi";
import { signIn, signInWithGoogle, signOutClient, getIdToken } from "@/lib/firebase-client";
import { checkSession, loginUser } from "@/lib/actions/auth/actions";
import { useAppDispatch } from "@/store/hooks";
import { setUser } from "@/store/modules/auth/slice";
import { setMemberships } from "@/store/modules/organization/slice";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  const callbackUrl = searchParams.get("callbackUrl");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleRedirect = (fallback: string, replace = false) => {
    const isValidCallback = callbackUrl && callbackUrl.startsWith("/") && !callbackUrl.startsWith("//");
    const target = isValidCallback ? callbackUrl : fallback;
    if (replace) {
      router.replace(target);
    } else {
      router.push(target);
    }
  };

  // Prevent authenticated users from accessing login
  useEffect(() => {
    let mounted = true;
    (async () => {
      let res = await checkSession();
      if (!mounted) return;

      if (!res.success) {
        // Try silent session recovery using client-side auth state
        console.log("[Login] Server check failed, attempting silent context recovery...");
        const token = await getIdToken();
        if (token) {
          const loginRes = await loginUser(token);
          if (loginRes.success) {
            console.log("[Login] Silent recovery succeeded.");
            res = { success: true, data: loginRes.data };
          }
        }
      }

      if (res.success && res.data) {
        if (res.data.orgMemberships.length > 0) {
          handleRedirect("/hub", true);
        } else {
          handleRedirect("/dashboard", true);
        }
      } else {
        await signOutClient();
        setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [router, callbackUrl]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Please fill in all fields");
      return;
    }

    setIsLoading(true);
    try {
      // 1. Firebase client-side auth
      const idToken = await signIn(email, password);

      // 2. Server-side session + user resolution
      const result = await loginUser(idToken);
      if (!result.success || !result.data) {
        toast.error(result.error ?? "Login failed");
        return;
      }

      // 3. Update Redux state
      dispatch(
        setUser({
          uid: result.data.uid,
          email: result.data.email,
          displayName: result.data.displayName,
        }),
      );
      dispatch(
        setMemberships(
          result.data.orgMemberships.map((m) => ({
            orgId: m.orgId,
            orgName: m.orgName,
            role: m.role,
          })),
        ),
      );

      toast.success("Welcome back!");

      // 4. Route based on role
      if (result.data.orgMemberships.length > 0) {
        handleRedirect("/hub");
      } else {
        handleRedirect("/dashboard");
      }
    } catch (err: unknown) {
      const error = err as { code?: string; message?: string };
      if (
        error.code === "auth/user-not-found" ||
        error.code === "auth/wrong-password"
      ) {
        toast.error("Invalid email or password");
      } else if (error.code === "auth/invalid-credential") {
        toast.error("Invalid email or password");
      } else if (error.code === "auth/too-many-requests") {
        toast.error("Too many attempts. Please try again later.");
      } else {
        toast.error("Login failed. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[var(--color-bg)] px-4">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--color-primary)] border-t-transparent animate-spin" />
          <p className="text-sm text-[var(--color-text-secondary)] animate-pulse">
            Authenticating...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-[var(--color-bg)] px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center sm:justify-start">
          <Link href="/" className="text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] transition flex items-center gap-2 text-sm font-medium">
            &larr; Back to Home
          </Link>
        </div>
        {/* Logo & Title */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 mb-4">
            <span className="text-2xl font-bold text-white">IP</span>
          </div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">
            Welcome back
          </h1>
          <p className="text-[var(--color-text-secondary)] mt-1">
            Sign in to your IntelliProctor account
          </p>
        </div>

        {/* Form Card */}
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-8 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email */}
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-[var(--color-text)] mb-1.5"
              >
                Email
              </label>
              <div className="relative">
                <HiOutlineMail className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)] w-5 h-5" />
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                  disabled={isLoading}
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-[var(--color-text)] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <HiOutlineLockClosed className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)] w-5 h-5" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-12 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition"
                >
                  {showPassword ? (
                    <HiOutlineEyeOff className="w-5 h-5" />
                  ) : (
                    <HiOutlineEye className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold hover:from-indigo-600 hover:to-violet-700 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2 focus:ring-offset-[var(--color-bg)] disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
            >
              {isLoading ? (
                <span className="inline-flex items-center gap-2">
                  <svg
                    className="animate-spin h-4 w-4"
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
                  Signing in…
                </span>
              ) : (
                "Sign in"
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--color-border)]" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-[var(--color-bg-secondary)] px-3 text-xs text-[var(--color-text-secondary)] uppercase">
                or
              </span>
            </div>
          </div>

          {/* Google Sign In */}
          <button
            type="button"
            disabled={isLoading || googleLoading}
            onClick={async () => {
              setGoogleLoading(true);
              try {
                const idToken = await signInWithGoogle();
                const result = await loginUser(idToken);
                if (!result.success || !result.data) {
                  toast.error(result.error ?? "Google sign-in failed");
                  return;
                }
                dispatch(
                  setUser({
                    uid: result.data.uid,
                    email: result.data.email,
                    displayName: result.data.displayName,
                  }),
                );
                dispatch(
                  setMemberships(
                    result.data.orgMemberships.map((m) => ({
                      orgId: m.orgId,
                      orgName: m.orgName,
                      role: m.role,
                    })),
                  ),
                );
                toast.success("Welcome back!");
                handleRedirect(
                  result.data.orgMemberships.length > 0
                    ? "/hub"
                    : "/dashboard"
                );
              } catch (err) {
                const msg = (err as Error)?.message;
                if (msg !== "cancelled") {
                  toast.error("Google sign-in failed. Please try again.");
                }
              } finally {
                setGoogleLoading(false);
              }
            }}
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
            {googleLoading ? "Signing in…" : "Continue with Google"}
          </button>
        </div>

        {/* Footer */}
        <p className="text-center text-sm text-[var(--color-text-secondary)] mt-6">
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="text-[var(--color-primary)] hover:underline font-medium"
          >
            Create one
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <main className="min-h-screen flex items-center justify-center bg-[var(--color-bg)] px-4">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--color-primary)] border-t-transparent animate-spin" />
          <p className="text-sm text-[var(--color-text-secondary)] animate-pulse">
            Loading secure entry...
          </p>
        </div>
      </main>
    }>
      <LoginForm />
    </Suspense>
  );
}
