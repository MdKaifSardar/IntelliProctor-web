import { HiOutlineEye, HiOutlineDocumentReport, HiOutlineShieldCheck, HiOutlineDesktopComputer, HiOutlineClock, HiOutlineUsers } from "react-icons/hi";
import FadeIn from "@/components/ui/FadeIn";

export default function Features() {
  const features = [
    {
      title: "Real-Time Monitoring",
      description: "Detect suspicious behavior instantly via webcam and screen monitoring powered by advanced AI algorithms.",
      icon: <HiOutlineEye className="w-6 h-6" />,
      color: "text-blue-500",
      bg: "bg-blue-500/10",
      glow: "hover:shadow-blue-500/20",
      border: "hover:border-blue-500/30",
    },
    {
      title: "Comprehensive Reporting",
      description: "Receive detailed, point-by-point evidence highlighting exactly when and where anomalies occurred.",
      icon: <HiOutlineDocumentReport className="w-6 h-6" />,
      color: "text-indigo-500",
      bg: "bg-indigo-500/10",
      glow: "hover:shadow-indigo-500/20",
      border: "hover:border-indigo-500/30",
    },
    {
      title: "Data Privacy & Security",
      description: "Built with a privacy-first approach. All video feeds and data are securely processed and heavily encrypted.",
      icon: <HiOutlineShieldCheck className="w-6 h-6" />,
      color: "text-emerald-500",
      bg: "bg-emerald-500/10",
      glow: "hover:shadow-emerald-500/20",
      border: "hover:border-emerald-500/30",
    },
    {
      title: "Device Lockdown",
      description: "Prevent candidates from opening other tabs, taking screenshots, or accessing local files during the exam.",
      icon: <HiOutlineDesktopComputer className="w-6 h-6" />,
      color: "text-violet-500",
      bg: "bg-violet-500/10",
      glow: "hover:shadow-violet-500/20",
      border: "hover:border-violet-500/30",
    },
    {
      title: "Timeline View",
      description: "Scrub through video feeds with marked timestamps for rapid review of flagged incidents.",
      icon: <HiOutlineClock className="w-6 h-6" />,
      color: "text-amber-500",
      bg: "bg-amber-500/10",
      glow: "hover:shadow-amber-500/20",
      border: "hover:border-amber-500/30",
    },
    {
      title: "Organization Management",
      description: "Easily manage multiple exams, candidates, and team members from a centralized dashboard.",
      icon: <HiOutlineUsers className="w-6 h-6" />,
      color: "text-rose-500",
      bg: "bg-rose-500/10",
      glow: "hover:shadow-rose-500/20",
      border: "hover:border-rose-500/30",
    },
  ];

  return (
    <section className="py-24 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] relative overflow-hidden transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-6 relative z-10">
        <FadeIn className="w-full">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-[var(--color-text)] mb-4">Core Capabilities</h2>
            <p className="text-[var(--color-text-secondary)] max-w-2xl mx-auto text-lg flex items-center justify-center">
              Everything you need to run fair, secure, and stress-free assessments at scale.
            </p>
          </div>
        </FadeIn>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {features.map((feat, i) => (
            <FadeIn key={i} delay={i * 100} className="flex h-full">
              <div 
                className={`flex-1 p-8 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] shadow-sm hover:-translate-y-1 transition-all duration-300 group relative ${feat.border} hover:shadow-2xl ${feat.glow}`}
              >
                {/* Subtle gradient glow block on hover */}
                <div className="absolute inset-0 bg-gradient-to-b from-black/[0.02] to-transparent dark:from-white/[0.03] opacity-0 group-hover:opacity-100 rounded-2xl pointer-events-none transition-opacity duration-300" />
                
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-6 ${feat.bg} ${feat.color} group-hover:scale-110 transition-transform relative z-10`}>
                  {feat.icon}
                </div>
                <h3 className="text-xl font-semibold text-[var(--color-text)] mb-3 relative z-10">{feat.title}</h3>
                <p className="text-[var(--color-text-secondary)] leading-relaxed relative z-10">
                  {feat.description}
                </p>
              </div>
            </FadeIn>
          ))}
        </div>
      </div>
    </section>
  );
}
