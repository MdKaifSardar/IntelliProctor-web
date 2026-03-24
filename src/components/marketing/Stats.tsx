import FadeIn from "@/components/ui/FadeIn";

export default function Stats() {
  const stats = [
    { label: "Threat Detection Rate", value: "99.9%" },
    { label: "Real-time Video Latency", value: "< 50ms" },
    { label: "Privacy & GDPR Compliant", value: "100%" },
  ];

  return (
    <section className="py-12 border-b border-[var(--color-border)] bg-[var(--color-bg)] transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-6">
        <FadeIn delay={800}>
          <div className="flex flex-col md:flex-row justify-center divide-y md:divide-y-0 md:divide-x divide-[var(--color-border)]">
            {stats.map((stat, i) => (
              <div key={i} className="px-8 py-6 text-center flex-1 flex flex-col justify-center items-center">
                <span className="text-3xl md:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-br from-[var(--color-primary)] to-violet-500 mb-2">
                  {stat.value}
                </span>
                <span className="text-sm md:text-base font-medium text-[var(--color-text-secondary)]">
                  {stat.label}
                </span>
              </div>
            ))}
          </div>
        </FadeIn>
      </div>
    </section>
  );
}
