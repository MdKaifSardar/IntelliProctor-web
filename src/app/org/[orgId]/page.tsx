"use client";

import React from "react";
import { useParams } from "next/navigation";
import useSWR from "swr";
import {
  HiOutlineBriefcase,
  HiOutlineUsers,
  HiOutlineClipboardCheck,
  HiOutlineExclamationCircle,
  HiOutlineDocumentText,
  HiChevronRight,
} from "react-icons/hi";
import Link from "next/link";
import { useAppSelector } from "@/store/hooks";
import {
  getOrganization,
  getActionRequiredSessions,
  type ActionRequiredSession,
} from "@/lib/actions/org/actions";
import TableSkeleton from "@/components/ui/Skeleton/TableSkeleton";

interface OrgStats {
  memberCount: number;
  activeJobs: number;
  totalCandidates: number;
  completedInterviews: number;
  pendingReviews: number;
}

export default function OrgOverviewPage() {
  const params = useParams();
  const orgId = params.orgId as string;
  const orgName = useAppSelector((s) => s.organization.currentOrgName);
  const currentRole = useAppSelector((s) => s.organization.currentRole);

  const fetcher = async () => {
    const res = await getOrganization(orgId);
    if (!res.success || !res.data) throw new Error(res.error ?? "Failed");
    return {
      memberCount: res.data.memberCount,
      activeJobs: res.data.activeJobs,
      totalCandidates: res.data.totalCandidates,
      completedInterviews: res.data.completedInterviews,
      pendingReviews: res.data.pendingReviews,
    } as OrgStats;
  };

  const { data: stats, isLoading } = useSWR(`org-stats-${orgId}`, fetcher, {
    revalidateOnFocus: true,
  });

  const sessionsFetcher = async () => {
    const res = await getActionRequiredSessions(orgId);
    if (!res.success || !res.data) throw new Error(res.error ?? "Failed");
    return res.data;
  };

  const { data: pendingSessions, isLoading: isSessionsLoading } = useSWR(
    `org-action-sessions-${orgId}`,
    sessionsFetcher,
    { revalidateOnFocus: true },
  );

  const statCards = [
    {
      label: "Team Members",
      value: stats?.memberCount ?? "—",
      icon: HiOutlineUsers,
      color: "from-blue-500/10 to-cyan-500/10",
      iconColor: "text-blue-500",
    },
    {
      label: "Active Jobs",
      value: stats?.activeJobs ?? "—",
      icon: HiOutlineBriefcase,
      color: "from-blue-500/10 to-cyan-500/10",
      iconColor: "text-blue-500",
    },
    {
      label: "Total Candidates",
      value: stats?.totalCandidates ?? "—",
      icon: HiOutlineUsers,
      color: "from-violet-500/10 to-purple-500/10",
      iconColor: "text-violet-500",
    },
    {
      label: "Completed Interviews",
      value: stats?.completedInterviews ?? "—",
      icon: HiOutlineClipboardCheck,
      color: "from-green-500/10 to-emerald-500/10",
      iconColor: "text-green-500",
    },
    {
      label: "Pending Reviews",
      value: stats?.pendingReviews ?? "—",
      icon: HiOutlineExclamationCircle,
      color: "from-orange-500/10 to-red-500/10",
      iconColor: "text-orange-500",
    },
  ];

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">
          {orgName ?? "Organization"} Dashboard
        </h1>
        <p className="text-[var(--color-text-secondary)] mt-1">
          Welcome back! Here&apos;s an overview of your organization.
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 animate-pulse"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-[var(--color-bg-tertiary)]" />
                </div>
                <div className="h-8 w-16 bg-[var(--color-bg-tertiary)] rounded mb-2" />
                <div className="h-4 w-24 bg-[var(--color-bg-tertiary)] rounded" />
              </div>
            ))
          : statCards.map((card) => (
              <div
                key={card.label}
                className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 hover:shadow-md transition"
              >
                <div className="flex items-center justify-between mb-3">
                  <div
                    className={`w-10 h-10 rounded-xl bg-gradient-to-br ${card.color} flex items-center justify-center`}
                  >
                    <card.icon className={`w-5 h-5 ${card.iconColor}`} />
                  </div>
                </div>
                <p className="text-2xl font-bold text-[var(--color-text)]">
                  {card.value}
                </p>
                <p className="text-sm text-[var(--color-text-secondary)]">
                  {card.label}
                </p>
              </div>
            ))}
      </div>

      {/* Quick Actions */}
      {(currentRole === "ORG_OWNER" || currentRole === "ORG_ADMIN") && (
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8">
          <h2 className="text-lg font-semibold text-[var(--color-text)] mb-4">
            Quick Actions
          </h2>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/org/${orgId}/jobs`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium text-sm hover:from-indigo-600 hover:to-violet-700 transition"
            >
              <HiOutlineBriefcase className="w-4 h-4" />
              Manage Jobs
            </Link>
            <Link
              href={`/org/${orgId}/members`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--color-border)] text-[var(--color-text)] font-medium text-sm hover:bg-[var(--color-bg-tertiary)] transition"
            >
              <HiOutlineUsers className="w-4 h-4" />
              Invite Members
            </Link>
          </div>
        </div>
      )}

      {/* Action Required: Pending Reviews */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl overflow-hidden shadow-sm mb-4">
        <div className="p-5 border-b border-[var(--color-border)] flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center">
            <HiOutlineDocumentText className="w-5 h-5 text-orange-500" />
          </div>
          <h2 className="text-lg font-bold text-[var(--color-text)]">
            Action Required: Pending Reviews
          </h2>
        </div>

        {isSessionsLoading ? (
          <TableSkeleton embedded />
        ) : pendingSessions && pendingSessions.length > 0 ? (
          <div className="overflow-x-auto min-w-[800px]">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-xs uppercase tracking-wider text-[var(--color-text-tertiary)] bg-[var(--color-bg-tertiary)]/50">
                  <th className="px-5 py-4 font-medium">Candidate</th>
                  <th className="px-5 py-4 font-medium">Job</th>
                  <th className="px-5 py-4 font-medium">Risk Score</th>
                  <th className="px-5 py-4 font-medium">Date Completed</th>
                  <th className="px-5 py-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {pendingSessions.map((session) => (
                  <tr
                    key={session.id}
                    className="hover:bg-[var(--color-bg-tertiary)]/30 transition group"
                  >
                    <td className="px-5 py-4">
                      <p className="font-medium text-[var(--color-text)]">
                        {session.candidateName}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-sm font-medium text-[var(--color-text-secondary)]">
                        {session.jobTitle}
                      </p>
                      <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
                        {session.interviewTitle}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      {session.riskScore !== null ? (
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${
                            session.riskScore >= 70
                              ? "bg-red-500/10 text-red-500 border-red-500/20"
                              : session.riskScore >= 40
                                ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                                : "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                          }`}
                        >
                          {session.riskScore}%
                        </span>
                      ) : (
                        <span className="text-sm text-[var(--color-text-tertiary)]">
                          N/A
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span className="text-sm text-[var(--color-text-secondary)]">
                        {session.completedAt
                          ? new Date(session.completedAt).toLocaleDateString(
                              "en-IN",
                              {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                              },
                            )
                          : "Unknown"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <Link
                        href={`/org/${orgId}/jobs/${session.jobId}/interviews/${session.interviewId}/sessions/${session.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-bg-hover)] text-[var(--color-text)] text-sm font-medium transition"
                      >
                        Review
                        <HiChevronRight className="w-4 h-4 text-[var(--color-text-tertiary)] group-hover:text-[var(--color-text)] transition" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center text-[var(--color-text-tertiary)] bg-[var(--color-bg-primary)]">
            <p className="text-sm">You have no pending candidate reviews!</p>
          </div>
        )}
      </div>
    </div>
  );
}
