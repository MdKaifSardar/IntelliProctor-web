"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { HiOutlineArrowLeft } from "react-icons/hi";
import { getInterview } from "@/lib/actions/interview/actions";
import QuestionManager from "@/components/QuestionManager";
import PageHeaderSkeleton from "@/components/ui/Skeleton/PageHeaderSkeleton";
import { toast } from "react-hot-toast";

export default function InterviewQuestionsPage() {
  const params = useParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const jobId = params.jobId as string;
  const interviewId = params.interviewId as string;

  const [interview, setInterview] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchInterview = async () => {
      const intRes = await getInterview(orgId, jobId, interviewId);
      if (intRes.success && intRes.data) {
        setInterview(intRes.data);
      } else {
        toast.error(intRes.error ?? "Interview not found");
        router.push(`/org/${orgId}/jobs/${jobId}/interviews/${interviewId}`);
      }
      setIsLoading(false);
    };
    fetchInterview();
  }, [orgId, jobId, interviewId, router]);

  if (isLoading) {
    return (
      <div className="pb-8">
        <PageHeaderSkeleton />
      </div>
    );
  }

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

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[var(--color-text)] mb-2">
          Interview Content
        </h1>
        <p className="text-[var(--color-text-secondary)] text-sm">
          Define and manage the questions for <span className="text-[var(--color-text)] font-semibold">{interview?.title}</span>.
        </p>
      </div>

      <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
        <QuestionManager
          orgId={orgId}
          jobId={jobId}
          interviewId={interviewId}
          isLocked={
            interview?.status === "COMPLETED" || interview?.status === "ARCHIVED"
          }
        />
      </div>
    </div>
  );
}
