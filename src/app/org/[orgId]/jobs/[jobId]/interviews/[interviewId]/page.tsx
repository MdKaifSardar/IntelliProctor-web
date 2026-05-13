import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  HiOutlineUsers,
  HiOutlineClock,
  HiOutlineShieldCheck,
  HiOutlineExclamationCircle,
  HiOutlineDocumentText,
  HiOutlineEye,
  HiOutlineCog,
  HiOutlineDeviceMobile,
  HiOutlineVolumeUp,
  HiOutlineArrowRight,
  HiOutlineCalendar,
} from "react-icons/hi";
import { getInterview } from "@/lib/actions/interview/actions";
import { getJob } from "@/lib/actions/job/actions";
import { getCurrentUserRole } from "@/lib/actions/org/actions";
import DashboardHeader from "./DashboardHeader";

interface PageProps {
  params: {
    orgId: string;
    jobId: string;
    interviewId: string;
  };
}

export default async function InterviewDetailPage({ params }: PageProps) {
  const { orgId, jobId, interviewId } = params;

  // Parallel fetching on the server
  const [intRes, jobRes, roleRes] = await Promise.all([
    getInterview(orgId, jobId, interviewId),
    getJob(orgId, jobId),
    getCurrentUserRole(orgId),
  ]);

  if (!intRes.success || !intRes.data) {
    notFound();
  }

  const interview = intRes.data;
  const job = jobRes.data;
  const currentRole = roleRes.data;
  const isAdmin = currentRole === "ORG_OWNER" || currentRole === "ORG_ADMIN";

  const am = interview.config?.active_modules || [];
  
  const configItems = [
    {
      icon: HiOutlineCog,
      label: "Active Modules",
      value: am.length > 0 ? am.join(", ").toUpperCase() : "None",
    },
    ...(am.includes("object") ? [
      {
        icon: HiOutlineDeviceMobile,
        label: "Forbidden Objects",
        value: interview.config.forbidden_objects?.length > 0 ? interview.config.forbidden_objects.join(", ") : "None",
      },
      {
        icon: HiOutlineShieldCheck,
        label: "Confidence",
        value: `${((interview.config.confidence_threshold || 0.5) * 100).toFixed(0)}%`,
      },
    ] : []),
    ...(am.includes("face") ? [
      {
        icon: HiOutlineEye,
        label: "Gaze Sensitivity",
        value: (interview.config.gaze_sensitivity ?? 0.2).toFixed(2),
      },
      {
        icon: HiOutlineClock,
        label: "Absence Timeout",
        value: `${interview.config.face_absence_timeout ?? 5}s`,
      },
    ] : []),
    ...(am.includes("audio") ? [
      {
        icon: HiOutlineVolumeUp,
        label: "Audio Monitoring",
        value: interview.config.audio_enabled ? "Enabled" : "Disabled",
      },
    ] : []),
    {
      icon: HiOutlineClock,
      label: "Exam Duration",
      value: `${interview.config.time_limit_minutes ?? 60} mins`,
    },
  ];

  return (
    <div className="max-w-6xl mx-auto pb-12 animate-in fade-in duration-500">
      {/* Breadcrumbs */}
      <nav className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] mb-6">
        <Link href={`/org/${orgId}/jobs`} className="hover:text-[var(--color-text)] transition">Jobs</Link>
        <span>/</span>
        <Link href={`/org/${orgId}/jobs/${jobId}`} className="hover:text-[var(--color-text)] transition truncate max-w-[150px]">{job?.title || "Job"}</Link>
        <span>/</span>
        <span className="text-[var(--color-text)] font-medium truncate max-w-[200px]">{interview.title}</span>
      </nav>

      {/* Interactive Header (Client Side) */}
      <DashboardHeader 
        orgId={orgId} 
        jobId={jobId} 
        interview={interview} 
        isAdmin={isAdmin} 
      />

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
          <div className="w-12 h-12 rounded-xl bg-indigo-500/10 flex items-center justify-center">
            <HiOutlineUsers className="w-6 h-6 text-indigo-500" />
          </div>
          <div>
            <p className="text-sm text-[var(--color-text-secondary)]">Total Candidates</p>
            <p className="text-2xl font-bold text-[var(--color-text)]">{interview.candidateCount || 0}</p>
          </div>
        </div>

        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
            <HiOutlineClock className="w-6 h-6 text-blue-500" />
          </div>
          <div>
            <p className="text-sm text-[var(--color-text-secondary)]">Time Limit</p>
            <p className="text-2xl font-bold text-[var(--color-text)]">{interview.config.time_limit_minutes}m</p>
          </div>
        </div>

        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
          <div className="w-12 h-12 rounded-xl bg-green-500/10 flex items-center justify-center">
            <HiOutlineShieldCheck className="w-6 h-6 text-green-500" />
          </div>
          <div>
            <p className="text-sm text-[var(--color-text-secondary)]">Status</p>
            <p className="text-xl font-bold text-[var(--color-text)] capitalize">{interview.status.toLowerCase()}</p>
          </div>
        </div>

        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
          <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center">
            <HiOutlineExclamationCircle className="w-6 h-6 text-purple-500" />
          </div>
          <div>
            <p className="text-sm text-[var(--color-text-secondary)]">AI Modules</p>
            <p className="text-2xl font-bold text-[var(--color-text)]">{am.length}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Management Hub */}
        <div className="lg:col-span-2 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Manage Questions Card */}
            <Link 
              href={`/org/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`}
              className="group bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-6 hover:border-indigo-500/50 transition-all duration-300"
            >
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <HiOutlineDocumentText className="w-6 h-6 text-indigo-500" />
              </div>
              <h3 className="text-lg font-bold text-[var(--color-text)] mb-2">Question Bank</h3>
              <p className="text-sm text-[var(--color-text-secondary)] mb-4">
                Define the assessment structure, pick questions, and manage code tasks.
              </p>
              <div className="flex items-center gap-2 text-sm font-semibold text-indigo-500">
                Manage Content
                <HiOutlineArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>

            {/* Manage Candidates Card */}
            <Link 
              href={`/org/${orgId}/jobs/${jobId}/interviews/${interviewId}/candidates`}
              className="group bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-6 hover:border-violet-500/50 transition-all duration-300"
            >
              <div className="w-12 h-12 rounded-2xl bg-violet-500/10 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <HiOutlineUsers className="w-6 h-6 text-violet-500" />
              </div>
              <h3 className="text-lg font-bold text-[var(--color-text)] mb-2">Candidate Pipeline</h3>
              <p className="text-sm text-[var(--color-text-secondary)] mb-4">
                Invite new candidates, track progress, and view automated proctoring reports.
              </p>
              <div className="flex items-center gap-2 text-sm font-semibold text-violet-500">
                View Candidates
                <HiOutlineArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          </div>

          {/* Quick Info / Recent Activity Placeholder */}
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-8">
            <h3 className="text-lg font-bold text-[var(--color-text)] mb-4">Proctoring Overview</h3>
            <div className="space-y-4">
              <div className="p-4 bg-[var(--color-bg-tertiary)] rounded-2xl border border-[var(--color-border)]">
                <p className="text-sm text-[var(--color-text-secondary)]">
                  This interview is configured with <span className="text-indigo-500 font-bold">{am.length} AI modules</span>. 
                  All sessions are automatically recorded and screened for violations using the weights defined in the settings.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Configuration Preview */}
        <div className="space-y-6">
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-6">
            <div className="flex items-center gap-2 mb-6">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                <HiOutlineCog className="w-5 h-5 text-emerald-500" />
              </div>
              <h3 className="font-bold text-[var(--color-text)]">Configuration</h3>
            </div>
            
            <div className="space-y-4">
              {configItems.map((item) => (
                <div key={item.label} className="flex items-start gap-3 p-3 rounded-xl hover:bg-[var(--color-bg-tertiary)] transition">
                  <item.icon className="w-5 h-5 text-[var(--color-text-secondary)] mt-0.5" />
                  <div>
                    <p className="text-xs text-[var(--color-text-secondary)] uppercase font-semibold tracking-wider">{item.label}</p>
                    <p className="text-sm text-[var(--color-text)] font-medium">{item.value}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 pt-6 border-t border-[var(--color-border)]">
              <p className="text-xs text-[var(--color-text-secondary)] mb-4">
                To modify these settings, click the "Edit" button in the header.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
