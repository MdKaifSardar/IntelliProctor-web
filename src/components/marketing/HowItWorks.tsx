import { HiOutlineUpload, HiOutlineDesktopComputer, HiOutlineCheckCircle } from "react-icons/hi";
import FadeIn from "@/components/ui/FadeIn";

export default function HowItWorks() {
  const steps = [
    {
      title: "1. Create & Upload",
      description: "Setup your assessment parameters and invite candidates via a secure link.",
      icon: <HiOutlineUpload className="w-8 h-8 text-[var(--color-primary)]" />,
    },
    {
      title: "2. Monitor & Analyze",
      description: "Candidates take the exam while our AI continuously monitors behavior and flags anomalies.",
      icon: <HiOutlineDesktopComputer className="w-8 h-8 text-[var(--color-primary)]" />,
    },
    {
      title: "3. Review & Decide",
      description: "Access a detailed report with video evidence to make informed, fair decisions.",
      icon: <HiOutlineCheckCircle className="w-8 h-8 text-[var(--color-primary)]" />,
    },
  ];

  return (
    <section className="py-24 bg-[var(--color-bg)] transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-6">
        <FadeIn>
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-[var(--color-text)] mb-4">How IntelliProctor Works</h2>
            <p className="text-[var(--color-text-secondary)] max-w-2xl mx-auto text-lg">
              A seamless, simple three-step process to secure any assessment without friction.
            </p>
          </div>
        </FadeIn>

        <div className="flex flex-col md:flex-row gap-12 relative">
          {/* Connecting line for desktop */}
          <div className="hidden md:block absolute top-[2.5rem] left-[15%] right-[15%] h-0.5 bg-[var(--color-border)] z-0" />
          
          {steps.map((step, i) => (
            <FadeIn key={i} delay={i * 150} className="flex-1 relative z-10 flex flex-col items-center justify-start text-center group">
              <div className="w-20 h-20 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] flex items-center justify-center shadow-lg shadow-[var(--color-primary)]/5 mb-6 group-hover:-translate-y-2 group-hover:border-[var(--color-primary)]/40 group-hover:shadow-[var(--color-primary)]/20 transition-all duration-300 relative overflow-hidden">
                {/* Subtle shine effect on hover */}
                <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-black/5 to-transparent dark:via-white/10 -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                {step.icon}
              </div>
              <h3 className="text-xl font-semibold text-[var(--color-text)] mb-3">{step.title}</h3>
              <p className="text-[var(--color-text-secondary)] leading-relaxed">
                {step.description}
              </p>
            </FadeIn>
          ))}
        </div>
      </div>
    </section>
  );
}
