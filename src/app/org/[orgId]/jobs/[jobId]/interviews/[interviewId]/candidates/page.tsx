import { listSessions } from "@/lib/actions/candidate/actions";
import { getInterview } from "@/lib/actions/interview/actions";
import { getJob } from "@/lib/actions/job/actions";
import CandidateListClient from "./CandidateListClient";
import { getCurrentUser } from "@/lib/activity/auth";
import { verifyOrgMembership } from "@/lib/activity/org";
import { HiOutlineArrowLeft, HiOutlineUsers } from "react-icons/hi";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import CandidateManagementSkeleton from "@/components/ui/Skeleton/CandidateManagementSkeleton";

interface PageProps {
  params: Promise<{
    orgId: string;
    jobId: string;
    interviewId: string;
  }>;
  searchParams: Promise<{
    q?: string;
    status?: string;
    sort?: string;
    dir?: string;
    page?: string;
    limit?: string;
  }>;
}

export default async function CandidatesPage({ params, searchParams }: PageProps) {
  const { orgId, jobId, interviewId } = await params;
  const sParams = await searchParams;

  // 1. Auth & RBAC (Server Side)
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { interview, job, isAdmin, canInvite, canAdvance } = await getMetadata(user.uid, orgId, jobId, interviewId);

  return (
    <div className="pb-8 max-w-7xl mx-auto">
      {/* ── Breadcrumbs & Header ── */}
      <div className="mb-8">
        <Link
          href={`/org/${orgId}/jobs/${jobId}/interviews/${interviewId}`}
          className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] mb-6 w-fit transition-colors group"
        >
          <HiOutlineArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Back to Interview Dashboard
        </Link>

        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold text-[var(--color-text)] tracking-tight">
            Candidate Management
          </h1>
          <p className="text-[var(--color-text-secondary)]">
            Manage and track applicants for <span className="text-[var(--color-text)] font-medium">{interview.title}</span> • {job.title}
          </p>
        </div>
      </div>

      {/* ── Granular Loading Boundary for the Table ── */}
      <Suspense fallback={<CandidateManagementSkeleton isTableOnly />}>
        <CandidateListWrapper 
          orgId={orgId}
          jobId={jobId}
          interviewId={interviewId}
          sParams={sParams}
          isAdmin={isAdmin}
          canInvite={canInvite}
          canAdvance={canAdvance}
        />
      </Suspense>
    </div>
  );
}

// ── Metadata Helper (Cached) ──
async function getMetadata(uid: string, orgId: string, jobId: string, interviewId: string) {
  const [interviewRes, jobRes] = await Promise.all([
    getInterview(orgId, jobId, interviewId),
    getJob(orgId, jobId),
  ]);

  if (!interviewRes.success || !interviewRes.data) redirect("/dashboard");
  if (!jobRes.success || !jobRes.data) redirect("/dashboard");

  const role = await verifyOrgMembership(uid, orgId);
  const isAdmin = role === "ORG_OWNER" || role === "ORG_ADMIN";
  const canInvite = isAdmin || role === "HIRING_MANAGER";
  const canAdvance = isAdmin || role === "HIRING_MANAGER";

  return {
    interview: interviewRes.data,
    job: jobRes.data,
    isAdmin,
    canInvite,
    canAdvance
  };
}

// ── Data Wrapper for Suspense ──
async function CandidateListWrapper({ 
  orgId, jobId, interviewId, sParams, isAdmin, canInvite, canAdvance 
}: { 
  orgId: string, jobId: string, interviewId: string, sParams: any, 
  isAdmin: boolean, canInvite: boolean, canAdvance: boolean 
}) {
  const page = Number(sParams.page) || 1;
  const limit = Number(sParams.limit) || 10;
  const search = sParams.q || "";
  const status = sParams.status || "ALL";
  const sort = sParams.sort || "createdAt";
  const dir = (sParams.dir as "asc" | "desc") || "desc";

  const sessionRes = await listSessions(
    orgId,
    jobId,
    interviewId,
    page,
    limit,
    search,
    status,
    sort,
    dir,
  );

  if (!sessionRes.success || !sessionRes.data) {
    return (
      <div className="p-12 text-center bg-[var(--color-bg-secondary)] rounded-2xl border border-[var(--color-border)]">
        <HiOutlineUsers className="w-12 h-12 text-[var(--color-text-secondary)] mx-auto mb-4 opacity-20" />
        <h3 className="text-lg font-medium text-[var(--color-text)] mb-2">Failed to load candidates</h3>
        <p className="text-[var(--color-text-secondary)] max-w-xs mx-auto">
          We encountered an error while fetching the candidate list. Please try again.
        </p>
      </div>
    );
  }

  return (
    <CandidateListClient
      orgId={orgId}
      jobId={jobId}
      interviewId={interviewId}
      initialSessions={sessionRes.data.items}
      totalCount={sessionRes.data.totalCount}
      totalPages={sessionRes.data.totalPages}
      currentPage={sessionRes.data.currentPage}
      isAdmin={isAdmin}
      canInvite={canInvite}
      canAdvance={canAdvance}
    />
  );
}
