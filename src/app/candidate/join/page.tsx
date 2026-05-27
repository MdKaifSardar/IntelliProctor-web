"use client";

import { Suspense, useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { validateJoinCode } from "@/lib/actions/session/actions";
import { HiOutlineLockClosed, HiOutlineArrowRight, HiOutlineExclamationCircle } from "react-icons/hi";
import toast from "react-hot-toast";
import { getIdToken } from "@/lib/firebase-client";
import { loginUser } from "@/lib/actions/auth/actions";

function CandidateJoinForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [code, setCode] = useState(searchParams.get("code") ?? "");
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const verifyingRef = useRef<string | null>(null);

  useEffect(() => {
    // Auto-verify if code is in URL
    const urlCode = searchParams.get("code");
    if (urlCode) {
      handleJoin(urlCode);
    }
  }, [searchParams]);

  const handleJoin = async (submitCode: string) => {
    if (!submitCode || submitCode.length < 6) return;
    if (verifyingRef.current === submitCode) return;
    verifyingRef.current = submitCode;
    
    setIsVerifying(true);
    setError(null);
    
    try {
      let res = await validateJoinCode(submitCode);
      
      if (!res.success && res.error === "AUTH_REQUIRED") {
        console.log("[Join] Auth required, attempting silent cookie recovery...");
        const token = await getIdToken();
        if (token) {
          const loginRes = await loginUser(token);
          if (loginRes.success) {
            console.log("[Join] Silent cookie recovery succeeded. Waiting for cookie jar to sync...");
            for (let attempt = 1; attempt <= 2; attempt++) {
              await new Promise((resolve) => setTimeout(resolve, attempt * 150));
              res = await validateJoinCode(submitCode);
              if (res.success || res.error !== "AUTH_REQUIRED") break;
            }
          }
        }
      }
      
      if (res.success && res.data) {
        toast.success("Code verified! Connecting to session...");
        router.replace(`/candidate/session/${res.data.sessionId}/preflight`);
      } else {
        verifyingRef.current = null;
        if (res.error === "AUTH_REQUIRED") {
          toast.error("Please sign in to access this interview.");
          router.push(`/login?callbackUrl=${encodeURIComponent(`/candidate/join?code=${submitCode}`)}`);
        } else {
          const msg = res.error ?? "Invalid code";
          // Show specific toast messages for known error types
          if (msg.includes("different email") || msg.includes("belongs to a different email")) {
            toast.error("This interview belongs to a different account.");
          } else if (msg.includes("expired")) {
            toast.error("This interview link has expired.");
          } else if (msg.includes("completed")) {
            toast.error("This interview has already been completed.");
          } else if (msg.includes("could not be found")) {
            toast.error("The interview session could not be found.");
          } else if (msg === "DESKTOP_REQUIRED") {
            toast.error("Desktop application is required for this interview.");
          } else {
            toast.error(msg);
          }
          setError(msg);
        }
      }
    } catch (err) {
      verifyingRef.current = null;
      toast.error("Something went wrong. Please try again.");
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleJoin(code);
  };

  return (
    <div className="w-full max-w-md bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-8 shadow-2xl">
      <div className="flex flex-col items-center text-center mb-8">
        <div className="w-16 h-16 bg-indigo-500/10 rounded-2xl flex items-center justify-center mb-4 border border-indigo-500/20">
          <HiOutlineLockClosed className="w-8 h-8 text-indigo-500" />
        </div>
        <h1 className="text-2xl font-bold text-[var(--color-text)] mb-2">Join Interview</h1>
        <p className="text-[var(--color-text-secondary)]">Enter your 6-digit magic link code to begin</p>
      </div>

      <form onSubmit={onSubmit} className="space-y-6">
        <div>
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="IP-XXXXXX"
            className="w-full px-5 py-4 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] text-center text-xl font-mono tracking-widest text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
            disabled={isVerifying}
            autoComplete="off"
          />
          {error && (
            <div className="mt-4 flex items-start gap-3 p-3 rounded-xl bg-red-500/5 border border-red-500/15">
              <HiOutlineExclamationCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <div className="text-left">
                <p className="text-sm text-red-500 font-medium">
                  {error === "DESKTOP_REQUIRED" ? "Desktop Application Required" : error}
                </p>
                {error.includes("different email") && (
                  <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                    Try signing out and logging in with the invited email address.
                  </p>
                )}
                {error === "DESKTOP_REQUIRED" && (
                  <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                    This interview is configured for desktop delivery only. Please download and start our secure desktop application to proceed.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={isVerifying || code.length < 6}
          className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-4 rounded-2xl transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isVerifying ? (
            <span className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              Continue to Session
              <HiOutlineArrowRight className="w-5 h-5" />
            </>
          )}
        </button>
      </form>
    </div>
  );
}

export default function CandidateJoinPage() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4 relative">
      <div className="absolute top-4 left-4 sm:top-6 sm:left-6">
        <button
          onClick={() => router.push("/dashboard")}
          className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text)] bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-xl transition shadow-sm cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Back to Dashboard
        </button>
      </div>

      <Suspense fallback={
        <div className="w-full max-w-md bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-8 shadow-2xl flex flex-col items-center justify-center min-h-[400px]">
          <div className="w-10 h-10 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin mb-4" />
          <p className="text-[var(--color-text-secondary)] font-medium">Loading secure entry...</p>
        </div>
      }>
        <CandidateJoinForm />
      </Suspense>
    </div>
  );
}
