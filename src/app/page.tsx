import Navbar from "@/components/marketing/Navbar";
import Hero from "@/components/marketing/Hero";
import Stats from "@/components/marketing/Stats";
import BentoFeatures from "@/components/marketing/BentoFeatures";
import HowItWorks from "@/components/marketing/HowItWorks";
import Footer from "@/components/marketing/Footer";

export default function RootPage() {
  return (
    <main className="min-h-screen bg-[var(--color-bg)] selection:bg-[var(--color-primary)]/20">
      <Navbar />
      <Hero />
      <Stats />
      <BentoFeatures />
      <HowItWorks />
      <Footer />
    </main>
  );
}
