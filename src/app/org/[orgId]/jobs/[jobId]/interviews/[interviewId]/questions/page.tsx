"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { HiOutlineArrowLeft } from "react-icons/hi";
import { getInterview } from "@/lib/actions/interview/actions";
import { listQuestions } from "@/lib/actions/question/actions";
import QuestionManager from "@/components/QuestionManager";
import InterviewQuestionsHeaderSkeleton from "@/components/ui/Skeleton/InterviewQuestionsHeaderSkeleton";
import { toast } from "react-hot-toast";

export default function InterviewQuestionsPage() {
  const params = useParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const jobId = params.jobId as string;
  const interviewId = params.interviewId as string;

  const [interview, setInterview] = useState<any>(null);
  const [questions, setQuestions] = useState<any[] | null>(null);
  const [groups, setGroups] = useState<any[] | null>(null);
  const [isInterviewLoading, setIsInterviewLoading] = useState(true);
  const [isQuestionsLoading, setIsQuestionsLoading] = useState(true);

  useEffect(() => {
    // Parallel fetching
    const fetchInterview = async () => {
      const res = await getInterview(orgId, jobId, interviewId);
      if (res.success && res.data) {
        setInterview(res.data);
      } else {
        toast.error(res.error ?? "Interview not found");
        router.push(`/org/${orgId}/jobs/${jobId}/interviews/${interviewId}`);
      }
      setIsInterviewLoading(false);
    };

    const fetchQuestionsAndGroups = async () => {
      const [qRes, gRes] = await Promise.all([
        listQuestions(orgId, jobId, interviewId),
        import("@/lib/actions/questionGroup/actions").then((m) =>
          m.listGroups(orgId, jobId, interviewId)
        ),
      ]);
      
      if (qRes.success && qRes.data) {
        setQuestions(qRes.data);
      } else {
        toast.error(qRes.error ?? "Failed to load questions");
      }

      if (gRes.success && gRes.data) {
        setGroups(gRes.data);
      } else {
        toast.error(gRes.error ?? "Failed to load groups");
      }
      
      setIsQuestionsLoading(false);
    };

    fetchInterview();
    fetchQuestionsAndGroups();
  }, [orgId, jobId, interviewId, router]);

  return (
    <div className="pb-8 max-w-5xl mx-auto">
      {/* Back to Interview Dashboard */}
      <button
        onClick={() => router.push(`/org/${orgId}/jobs/${jobId}/interviews/${interviewId}`)}
        className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition mb-6 group"
      >
        <HiOutlineArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
        Back to Interview Dashboard
      </button>

      {isInterviewLoading ? (
        <InterviewQuestionsHeaderSkeleton />
      ) : (
        <div className="mb-8 animate-in fade-in slide-in-from-top-2 duration-500">
          <h1 className="text-2xl font-bold text-[var(--color-text)] mb-2">
            Interview Content
          </h1>
          <p className="text-[var(--color-text-secondary)] text-sm">
            Define and manage the questions for{" "}
            <span className="text-[var(--color-text)] font-semibold">
              {interview?.title}
            </span>
            .
          </p>
        </div>
      )}

      <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
        <QuestionManager
          orgId={orgId}
          jobId={jobId}
          interviewId={interviewId}
          initialQuestions={questions ?? []}
          initialGroups={groups ?? []}
          initialLoading={isQuestionsLoading}
          isLocked={
            interview?.status === "COMPLETED" || interview?.status === "ARCHIVED"
          }
          initialBlueprint={interview?.config?.blueprint}
          initialShuffleOptions={interview?.config?.shuffle_options}
          deliveryMethod={interview?.delivery_method || interview?.deliveryMethod || interview?.config?.delivery_method}
        />
      </div>
    </div>
  );
}
