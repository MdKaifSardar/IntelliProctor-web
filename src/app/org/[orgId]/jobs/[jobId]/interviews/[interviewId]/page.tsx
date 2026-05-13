import { getInterview } from "@/lib/actions/interview/actions";
import { listSessions } from "@/lib/actions/candidate/actions";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import InterviewDashboardView from "@/components/interview/InterviewDashboardView";

export default async function InterviewDetailsPage({
  params,
}: {
  params: Promise<{ orgId: string; jobId: string; interviewId: string }>;
}) {
  const { orgId, jobId, interviewId } = await params;

  // Parallel fetch for monolithic view
  const [interviewRes, sessionsRes] = await Promise.all([
    getInterview(orgId, jobId, interviewId),
    listSessions(orgId, jobId, interviewId, 1, 10)
  ]);

  if (!interviewRes.success || !interviewRes.data) {
    return <div>Interview not found</div>;
  }

  const isAdmin = true; // Replace with actual auth logic if available

  return (
    <InterviewDashboardView
      interview={interviewRes.data}
      initialSessions={sessionsRes.data?.items || []}
      initialTotalCount={sessionsRes.data?.totalCount || 0}
      initialActiveCount={sessionsRes.data?.activeCount || 0}
      initialCompletedCount={sessionsRes.data?.completedCount || 0}
      orgId={orgId}
      jobId={jobId}
      interviewId={interviewId}
      isAdmin={isAdmin}
    />
  );
}
