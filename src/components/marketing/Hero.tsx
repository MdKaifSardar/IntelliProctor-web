import Link from "next/link";
import { HiArrowRight } from "react-icons/hi";
import FadeIn from "@/components/ui/FadeIn";

export default function Hero() {
  return (
    <section className="relative pt-32 md:pt-40 pb-16 md:pb-24 overflow-hidden border-b border-[var(--color-border)] bg-[var(--color-bg)] transition-colors duration-200">
      {/* Animated Background glowing effects */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] opacity-40 dark:opacity-30 pointer-events-none">
        <div className="absolute top-10 left-[15%] w-[400px] h-[400px] bg-indigo-500/40 blur-[100px] rounded-full animate-float mix-blend-multiply dark:mix-blend-screen" />
        <div className="absolute bottom-10 right-[15%] w-[400px] h-[400px] bg-violet-500/40 blur-[100px] rounded-full animate-float mix-blend-multiply dark:mix-blend-screen" style={{ animationDelay: "2s" }} />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 text-center z-10 flex flex-col items-center">
        <FadeIn delay={100} className="flex justify-center w-full">
          <div className="inline-flex items-center px-4 py-1.5 mb-6 md:mb-8 rounded-full border border-[var(--color-border)] bg-[var(--color-bg-secondary)]/50 backdrop-blur-sm text-xs sm:text-sm text-[var(--color-primary)] font-medium shadow-sm transition hover:border-[var(--color-primary)]/50 cursor-default">
            <span className="flex w-2 h-2 rounded-full bg-[var(--color-primary)] mr-2 animate-pulse-slow" />
            Next-Generation AI Proctoring
          </div>
        </FadeIn>
        
        <FadeIn delay={300} className="w-full">
          <h1 className="text-4xl sm:text-5xl md:text-7xl font-extrabold text-[var(--color-text)] tracking-tight mb-6 md:mb-8 max-w-4xl mx-auto leading-[1.15] md:leading-tight">
            Ensure Academic Integrity with <br className="hidden sm:block" /> <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-500 to-violet-500">Advanced AI</span>
          </h1>
        </FadeIn>
        
        <FadeIn delay={500} className="w-full">
          <p className="text-base sm:text-lg md:text-xl text-[var(--color-text-secondary)] max-w-2xl mx-auto mb-10 md:mb-12 leading-relaxed">
            Monitor, analyze, and prevent cheating in real-time. Secure your assessments with unparalleled accuracy and comprehensive behavioral reporting.
          </p>
        </FadeIn>
        
        <FadeIn delay={700} className="w-full">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full px-4 sm:px-0">
            <Link href="/signup" className="flex items-center justify-center gap-2 px-6 sm:px-8 py-3.5 sm:py-4 text-base font-medium text-white bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] rounded-xl transition shadow-xl shadow-[var(--color-primary)]/25 hover:shadow-[var(--color-primary)]/40 hover:-translate-y-0.5 w-full sm:w-auto group">
              Start for Free <HiArrowRight className="group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link href="/login" className="flex items-center justify-center gap-2 px-6 sm:px-8 py-3.5 sm:py-4 text-base font-medium text-[var(--color-text)] bg-[var(--color-bg-secondary)]/50 backdrop-blur-sm border border-[var(--color-border)] hover:bg-[var(--color-bg-tertiary)] hover:-translate-y-0.5 rounded-xl transition w-full sm:w-auto shadow-sm">
              Sign In
            </Link>
          </div>
        </FadeIn>
      </div>
    </section>
  );
}
