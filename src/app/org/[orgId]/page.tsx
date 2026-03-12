"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  HiOutlineBriefcase,
  HiOutlineUsers,
  HiOutlineClipboardCheck,
  HiOutlineExclamationCircle,
} from "react-icons/hi";
import { useAppSelector } from "@/store/hooks";
import { getOrganization } from "@/lib/actions/org/actions";

interface OrgStats {
  memberCount: number;
}

export default function OrgOverviewPage() {
  const params = useParams();
  const orgId = params.orgId as string;
  const orgName = useAppSelector((s) => s.organization.currentOrgName);
  const currentRole = useAppSelector((s) => s.organization.currentRole);
  const [stats, setStats] = useState<OrgStats | null>(null);

  useEffect(() => {
    const load = async () => {
      const result = await getOrganization(orgId);
      if (result.success && result.data) {
        setStats({ memberCount: result.data.memberCount });
      }
    };
    load();
  }, [orgId]);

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
      value: "—",
      icon: HiOutlineBriefcase,
      color: "from-violet-500/10 to-purple-500/10",
      iconColor: "text-violet-500",
    },
    {
      label: "Total Interviews",
      value: "—",
      icon: HiOutlineClipboardCheck,
      color: "from-green-500/10 to-emerald-500/10",
      iconColor: "text-green-500",
    },
    {
      label: "Flagged Sessions",
      value: "—",
      icon: HiOutlineExclamationCircle,
      color: "from-red-500/10 to-orange-500/10",
      iconColor: "text-red-500",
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
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5"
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
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6">
          <h2 className="text-lg font-semibold text-[var(--color-text)] mb-4">
            Quick Actions
          </h2>
          <div className="flex flex-wrap gap-3">
            <a
              href={`/org/${orgId}/jobs`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium text-sm hover:from-indigo-600 hover:to-violet-700 transition"
            >
              <HiOutlineBriefcase className="w-4 h-4" />
              Manage Jobs
            </a>
            <a
              href={`/org/${orgId}/members`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--color-border)] text-[var(--color-text)] font-medium text-sm hover:bg-[var(--color-bg-tertiary)] transition"
            >
              <HiOutlineUsers className="w-4 h-4" />
              Invite Members
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
