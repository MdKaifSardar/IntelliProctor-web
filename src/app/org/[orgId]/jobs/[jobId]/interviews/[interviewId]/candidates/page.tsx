import { listSessions } from "@/lib/actions/candidate/actions";
import { getInterview } from "@/lib/actions/interview/actions";
import { getJob } from "@/lib/actions/job/actions";
import CandidateListClient from "./CandidateListClient";
import { getCurrentUser } from "@/lib/activity/auth";
import { verifyOrgMembership } from "@/lib/activity/org";
import { HiOutlineArrowLeft, HiOutlineUsers } from "react-icons/hi";
import Link from "next/link";
import { redirect } from "next/navigation";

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

export default async function CandidatesPage(props: PageProps) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  const { orgId, jobId, interviewId } = params;

  // 1. Auth & RBAC (Server Side)
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const role = await verifyOrgMembership(user.uid, orgId);
  if (!role) redirect("/dashboard");

  // 2. Data Fetching (Parallel)
  const page = parseInt(searchParams.page || "1");
  const limit = parseInt(searchParams.limit || "10");
  const search = searchParams.q || "";
  const statusFilter = searchParams.status || "ALL";
  const sortField = searchParams.sort || "createdAt";
  const sortDirection = (searchParams.dir as "asc" | "desc") || "desc";

  const [intRes, jobRes, sessRes] = await Promise.all([
    getInterview(orgId, jobId, interviewId),
    getJob(orgId, jobId),
    listSessions(
      orgId,
      jobId,
      interviewId,
      page,
      limit,
      search,
      statusFilter,
      sortField,
      sortDirection
    ),
  ]);

  if (!intRes.success || !intRes.data) {
    redirect(`/org/${orgId}/jobs/${jobId}`);
  }

  const interview = intRes.data;
  const job = jobRes.data;
  const sessionsData = sessRes.data || { items: [], totalCount: 0, totalPages: 0, currentPage: 1 };

  // 3. Permissions Logic
  const isAdmin = role === "ORG_OWNER" || role === "ORG_ADMIN";
  const canInvite = isAdmin || role === "HIRING_MANAGER";
  
  let canAdvance = false;
  if (job) {
    const stages = job.stageIds || [];
    const idx = stages.indexOf(interviewId);
    canAdvance = idx !== -1 && idx < stages.length - 1;
  }

  return (
    <div className="pb-8 max-w-7xl mx-auto">
      {/* Header & Back Navigation */}
      <Link
        href={`/org/${orgId}/jobs/${jobId}/interviews/${interviewId}`}
        className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition mb-6 group w-fit"
      >
        <HiOutlineArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
        Back to Interview Dashboard
      </Link>

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[var(--color-text)] mb-2">
          Candidate Management
        </h1>
        <p className="text-[var(--color-text-secondary)] text-sm">
          Invite and manage candidates for{" "}
          <span className="text-[var(--color-text)] font-semibold">
            {interview.title}
          </span>
        </p>
      </div>

      {/* Candidate List (Interactive Client Component) */}
      <CandidateListClient
        orgId={orgId}
        jobId={jobId}
        interviewId={interviewId}
        initialSessions={sessionsData.items}
        totalCount={sessionsData.totalCount}
        totalPages={sessionsData.totalPages}
        currentPage={sessionsData.currentPage}
        isAdmin={isAdmin}
        canInvite={canInvite}
        canAdvance={canAdvance}
      />
    </div>
  );
}
