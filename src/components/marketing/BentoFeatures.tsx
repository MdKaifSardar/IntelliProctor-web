import { 
  HiOutlineEye, 
  HiOutlineDesktopComputer, 
  HiOutlineClock, 
  HiOutlineDocumentReport,
  HiOutlineUserCircle,
  HiOutlineVolumeUp,
  HiOutlineExclamationCircle
} from "react-icons/hi";
import FadeIn from "@/components/ui/FadeIn";

export default function BentoFeatures() {
  return (
    <section className="py-24 bg-[var(--color-bg-secondary)] relative overflow-hidden transition-colors duration-200 border-b border-[var(--color-border)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
        <FadeIn className="w-full">
          <div className="text-center mb-12 md:mb-16">
            <h2 className="text-3xl md:text-5xl font-extrabold text-[var(--color-text)] mb-4 md:mb-6 tracking-tight">
              An ecosystem built for <br className="md:hidden" /><span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-500 to-indigo-500">absolute security.</span>
            </h2>
            <p className="text-[var(--color-text-secondary)] max-w-2xl mx-auto text-base md:text-xl">
              Ditch the clunky, invasive monitoring tools. IntelliProctor natively embeds everything you need to secure exams into a seamless interface.
            </p>
          </div>
        </FadeIn>

        {/* Bento Grid: 3 columns, 2 rows on desktop. 1 flex column on mobile. */}
        <div className="grid grid-cols-1 md:grid-cols-3 md:grid-rows-2 auto-rows-fr gap-4 md:gap-6 w-full min-h-[600px]">
          
          {/* Box 1: Large Featured Box (Spans 2 columns) */}
          <div className="md:col-span-2 md:row-span-1 rounded-3xl bg-[var(--color-bg)] border border-[var(--color-border)] shadow-sm hover:shadow-xl hover:border-indigo-500/30 transition-all duration-300 relative overflow-hidden group flex flex-col sm:flex-row hover:-translate-y-1">
            <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
            <div className="p-6 md:p-8 flex-1 flex flex-col justify-center relative z-10 w-full sm:w-1/2">
              <div className="w-12 h-12 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mb-4 md:mb-6">
                <HiOutlineEye size={28} />
              </div>
              <h3 className="text-xl md:text-2xl font-bold text-[var(--color-text)] mb-2 md:mb-3">AI Behavior Analysis</h3>
              <p className="text-sm md:text-base text-[var(--color-text-secondary)] leading-relaxed">
                Our proprietary neural network processes over 1,000 data points per minute, analyzing pupil tracking, posture variance, and ambient audio to instantly flag behavioral anomalies.
              </p>
            </div>
            {/* Mockup decoration area */}
            <div className="hidden sm:flex flex-1 bg-[var(--color-bg-tertiary)] border-l border-[var(--color-border)] rounded-tr-3xl sm:rounded-tr-none md:rounded-bl-xl overflow-hidden relative">
              <div className="absolute inset-0 bg-gradient-to-b from-transparent to-[var(--color-bg-tertiary)] z-10 pointer-events-none" />
              <div className="w-full h-full flex flex-col gap-3 p-6 opacity-60 group-hover:opacity-100 transition-opacity duration-500">
                {/* Mockup Log Item 1 */}
                <div className="w-full py-2.5 px-3 bg-[var(--color-bg)]/50 rounded-lg border border-[var(--color-border)] flex items-center gap-3 shadow-sm">
                  <HiOutlineUserCircle className="text-emerald-500 w-5 h-5 flex-shrink-0" />
                  <div className="flex flex-col gap-1.5 w-full">
                    <div className="h-1.5 w-24 bg-emerald-500/40 rounded-full" />
                    <div className="h-1.5 w-16 bg-[var(--color-border)] rounded-full" />
                  </div>
                </div>
                
                {/* Mockup Log Item 2 - Alert */}
                <div className="w-11/12 py-2.5 px-3 bg-rose-500/10 rounded-lg border border-rose-500/20 group-hover:bg-rose-500/20 transition-colors flex items-center gap-3 shadow-[0_0_15px_rgba(244,63,94,0.1)]">
                  <HiOutlineExclamationCircle className="text-rose-500 w-5 h-5 flex-shrink-0 animate-pulse" />
                  <div className="flex flex-col gap-1.5 w-full">
                    <div className="h-1.5 w-32 bg-rose-500/60 rounded-full" />
                    <div className="h-1.5 w-20 bg-rose-500/30 rounded-full" />
                  </div>
                </div>

                {/* Mockup Log Item 3 */}
                <div className="w-4/5 py-2.5 px-3 bg-[var(--color-bg)]/50 rounded-lg border border-[var(--color-border)] flex items-center gap-3 shadow-sm">
                  <HiOutlineVolumeUp className="text-blue-500 w-5 h-5 flex-shrink-0" />
                  <div className="flex flex-col gap-1.5 w-full">
                    <div className="h-1.5 w-20 bg-blue-500/40 rounded-full" />
                    <div className="h-1.5 w-12 bg-[var(--color-border)] rounded-full" />
                  </div>
                </div>

                {/* Mockup Log Item 4 */}
                <div className="w-full py-2.5 px-3 bg-[var(--color-bg)]/50 rounded-lg border border-[var(--color-border)] flex items-center gap-3 shadow-sm">
                  <HiOutlineEye className="text-indigo-500 w-5 h-5 flex-shrink-0" />
                  <div className="flex flex-col gap-1.5 w-full">
                    <div className="h-1.5 w-28 bg-indigo-500/40 rounded-full" />
                    <div className="h-1.5 w-16 bg-[var(--color-border)] rounded-full" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Box 2: Tall Vertical Pillar (Spans 2 rows on desktop) */}
          <div className="md:col-span-1 md:row-span-2 rounded-3xl bg-gradient-to-b from-slate-900 to-[var(--color-border)] border border-[var(--color-border)] shadow-sm hover:shadow-xl hover:border-violet-500/30 transition-all duration-300 relative overflow-hidden group hover:-translate-y-1">
             <div className="absolute -top-32 -right-32 w-64 h-64 bg-violet-500/30 blur-[80px] rounded-full group-hover:bg-violet-500/50 transition-colors pointer-events-none" />
             <div className="p-6 md:p-8 flex flex-col h-full relative z-10 justify-center text-center sm:text-left">
              <div className="w-12 h-12 rounded-xl bg-violet-500/20 text-violet-400 flex items-center justify-center mb-4 md:mb-6 mx-auto sm:mx-0">
                <HiOutlineDesktopComputer size={28} />
              </div>
              <h3 className="text-xl md:text-2xl font-bold text-white mb-2 md:mb-3">Ironclad Device Lockdown</h3>
              <p className="text-sm md:text-base text-slate-300 leading-relaxed mb-6 md:mb-auto">
                Candidates are securely locked into the testing environment. Native interception completely prevents opening new tabs, executing keyboard shortcuts, or running virtual machines.
              </p>
              
              <div className="mt-4 md:mt-8 w-full bg-slate-800/80 rounded-2xl border border-slate-700 p-6 flex flex-col items-center justify-center gap-3 hover:bg-slate-800 transition-colors backdrop-blur-md">
                 <div className="w-4 h-4 bg-emerald-400 rounded-full animate-pulse-slow shadow-[0_0_15px_rgba(52,211,153,0.5)] flex items-center justify-center">
                    <div className="w-2 h-2 bg-white rounded-full mix-blend-overlay"></div>
                 </div>
                 <div className="text-xs font-mono font-bold text-emerald-400 tracking-widest uppercase">SECURE SESSION ENFORCED</div>
              </div>
             </div>
          </div>

          {/* Box 3: Smaller Box (Bottom Left) */}
          <div className="md:col-span-1 md:row-span-1 rounded-3xl bg-[var(--color-bg)] border border-[var(--color-border)] shadow-sm hover:shadow-xl hover:border-blue-500/30 transition-all duration-300 relative overflow-hidden group hover:-translate-y-1">
            <div className="p-6 md:p-8 flex flex-col justify-center h-full relative z-10 text-center sm:text-left">
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center mb-4 mx-auto sm:mx-0">
                <HiOutlineClock size={28} />
              </div>
              <h3 className="text-lg md:text-xl font-bold text-[var(--color-text)] mb-2">Video Timeline Review</h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                Instantly scrub through HD candidate feeds utilizing precisely marked, auto-generated timestamp citations for flagged incidents.
              </p>
            </div>
          </div>

          {/* Box 4: Smaller Box (Bottom Middle) */}
          <div className="md:col-span-1 md:row-span-1 rounded-3xl bg-[var(--color-bg)] border border-[var(--color-border)] shadow-sm hover:shadow-xl hover:border-emerald-500/30 transition-all duration-300 relative overflow-hidden group hover:-translate-y-1">
            <div className="p-6 md:p-8 flex flex-col justify-center h-full relative z-10 text-center sm:text-left">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mb-4 mx-auto sm:mx-0">
                <HiOutlineDocumentReport size={28} />
              </div>
              <h3 className="text-lg md:text-xl font-bold text-[var(--color-text)] mb-2">Comprehensive Data</h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                Receive heavily encrypted, compliance-ready behavioral reports to ensure your organization's credentials remain flawless.
              </p>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
