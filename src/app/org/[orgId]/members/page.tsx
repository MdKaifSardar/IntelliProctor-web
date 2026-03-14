"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { HiOutlineUserAdd, HiOutlineTrash, HiOutlineX } from "react-icons/hi";
import ConfirmModal from "@/components/ConfirmModal";
import { useAppSelector } from "@/store/hooks";
import PageHeaderSkeleton from "@/components/ui/Skeleton/PageHeaderSkeleton";
import TableSkeleton from "@/components/ui/Skeleton/TableSkeleton";
import {
  listOrgMembers,
  updateMemberRole,
  removeMember,
} from "@/lib/actions/org/actions";
import {
  createInvite,
  listInvites,
  revokeInvite,
} from "@/lib/actions/invite/actions";

interface MemberData {
  uid: string;
  email: string;
  displayName: string;
  role: string;
}

interface InviteData {
  id: string;
  email: string;
  role: string;
  status: string;
}

type ConfirmTarget =
  | { type: "remove"; uid: string; name: string }
  | { type: "revoke"; inviteId: string; email: string }
  | { type: "role_change"; uid: string; name: string; newRole: string };

export default function MembersPage() {
  const params = useParams();
  const orgId = params.orgId as string;
  const currentRole = useAppSelector((s) => s.organization.currentRole);
  const currentUid = useAppSelector((s) => s.auth.user?.uid);

  const [members, setMembers] = useState<MemberData[]>([]);
  const [invites, setInvites] = useState<InviteData[]>([]);
  const [membersSearch, setMembersSearch] = useState("");
  const [membersPage, setMembersPage] = useState(1);
  const [membersPerPage, setMembersPerPage] = useState(10);
  const [invitesSearch, setInvitesSearch] = useState("");
  const [invitesStatusFilter, setInvitesStatusFilter] = useState("ALL");
  const [invitesPage, setInvitesPage] = useState(1);
  const [invitesPerPage, setInvitesPerPage] = useState(10);
  const [isMembersLoading, setIsMembersLoading] = useState(true);
  const [isInvitesLoading, setIsInvitesLoading] = useState(true);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"ORG_ADMIN" | "HIRING_MANAGER">(
    "HIRING_MANAGER",
  );
  const [inviteBusy, setInviteBusy] = useState(false);
  const [generatedInviteLink, setGeneratedInviteLink] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(
    null,
  );
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadMembers = useCallback(async () => {
    setIsMembersLoading(true);
    const membersRes = await listOrgMembers(orgId);
    if (membersRes.success && membersRes.data) setMembers(membersRes.data);
    setIsMembersLoading(false);
  }, [orgId]);

  const loadInvites = useCallback(async () => {
    setIsInvitesLoading(true);
    const invitesRes = await listInvites(orgId);
    if (invitesRes.success && invitesRes.data) setInvites(invitesRes.data);
    setIsInvitesLoading(false);
  }, [orgId]);

  const loadData = useCallback(() => {
    loadMembers();
    loadInvites();
  }, [loadMembers, loadInvites]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleInvite = async () => {
    if (!inviteEmail.trim()) {
      toast.error("Please enter an email");
      return;
    }
    setInviteBusy(true);
    const result = await createInvite(orgId, inviteEmail.trim(), inviteRole);
    if (result.success && result.data?.inviteId) {
      toast.success("Invite created successfully.");
      const link = `${window.location.origin}/invite/${result.data.inviteId}`;
      setGeneratedInviteLink(link);
      setInviteEmail("");
      loadInvites();
    } else {
      toast.error(result.error ?? "Failed to create invite");
    }
    setInviteBusy(false);
  };

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(generatedInviteLink);
      toast.success("Copied to clipboard!");
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const requestRoleChange = (uid: string, name: string, newRole: string) => {
    setConfirmTarget({ type: "role_change", uid, name, newRole });
  };

  // Destructive actions only set the confirm target — never call server actions directly
  const requestRemove = (uid: string, name: string) => {
    setConfirmTarget({ type: "remove", uid, name });
  };

  const requestRevoke = (inviteId: string, email: string) => {
    setConfirmTarget({ type: "revoke", inviteId, email });
  };

  // The ONLY place destructive server actions are called
  const executeConfirmedAction = useCallback(async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    try {
      if (confirmTarget.type === "remove") {
        const result = await removeMember(orgId, confirmTarget.uid);
        if (result.success) {
          toast.success("Member removed");
          loadMembers();
        } else {
          toast.error(result.error ?? "Failed to remove member");
        }
      } else if (confirmTarget.type === "role_change") {
        const result = await updateMemberRole(
          orgId,
          confirmTarget.uid,
          confirmTarget.newRole as "ORG_ADMIN" | "HIRING_MANAGER" | "ORG_OWNER",
        );
        if (result.success) {
          toast.success("Role updated");
          loadMembers();
        } else {
          toast.error(result.error ?? "Failed to update role");
        }
      } else if (confirmTarget.type === "revoke") {
        const result = await revokeInvite(orgId, confirmTarget.inviteId);
        if (result.success) {
          toast.success("Invite revoked");
          loadInvites();
        } else {
          toast.error(result.error ?? "Failed to revoke invite");
        }
      }
    } finally {
      setConfirmBusy(false);
      setConfirmTarget(null);
    }
  }, [confirmTarget, orgId]);

  const isAdmin = currentRole === "ORG_OWNER" || currentRole === "ORG_ADMIN";

  // --- Filtering & Pagination Logic ---
  const filteredMembers = members.filter(
    (m) =>
      m.email.toLowerCase().includes(membersSearch.toLowerCase()) ||
      (m.displayName || "").toLowerCase().includes(membersSearch.toLowerCase()),
  );
  const totalMemberPages = Math.max(
    1,
    Math.ceil(filteredMembers.length / membersPerPage),
  );
  const paginatedMembers = filteredMembers.slice(
    (membersPage - 1) * membersPerPage,
    membersPage * membersPerPage,
  );

  const filteredInvites = invites.filter((i) => {
    const matchesSearch = i.email
      .toLowerCase()
      .includes(invitesSearch.toLowerCase());
    const matchesStatus =
      invitesStatusFilter === "ALL" || i.status === invitesStatusFilter;
    return matchesSearch && matchesStatus;
  });
  const totalInvitePages = Math.max(
    1,
    Math.ceil(filteredInvites.length / invitesPerPage),
  );
  const paginatedInvites = filteredInvites.slice(
    (invitesPage - 1) * invitesPerPage,
    invitesPage * invitesPerPage,
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">
            Team Members
          </h1>
          <p className="text-[var(--color-text-secondary)] mt-1">
            {members.length} member{members.length !== 1 ? "s" : ""}
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setShowInviteModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium text-sm hover:from-indigo-600 hover:to-violet-700 transition"
          >
            <HiOutlineUserAdd className="w-4 h-4" />
            Invite Member
          </button>
        )}
      </div>

      {/* Members Table */}
      {isMembersLoading ? (
        <TableSkeleton />
      ) : (
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl overflow-hidden mb-8">
          {/* Members Toolbar */}
          <div className="p-4 border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-4">
            <input
              type="text"
              placeholder="Search members..."
              value={membersSearch}
              onChange={(e) => {
                setMembersSearch(e.target.value);
                setMembersPage(1); // Reset page on search
              }}
              className="px-4 py-2 w-full max-w-[280px] rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition text-sm"
            />
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-[var(--color-text-secondary)] whitespace-nowrap">
                Rows per page:
              </label>
              <select
                value={membersPerPage}
                onChange={(e) => {
                  setMembersPerPage(Number(e.target.value));
                  setMembersPage(1); // Reset page on limit change
                }}
                className="pl-3 pr-8 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent cursor-pointer"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px]">
              <thead>
                <tr className="border-b border-[var(--color-border)]">
                  <th className="text-left px-6 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                    Member
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                    Role
                  </th>
                  {isAdmin && (
                    <th className="text-right px-6 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {paginatedMembers.length > 0 ? (
                  paginatedMembers.map((m) => (
                    <tr
                      key={m.uid}
                      className="hover:bg-[var(--color-bg-tertiary)] transition"
                    >
                      <td className="px-6 py-4">
                        <div>
                          <p className="font-medium text-[var(--color-text)]">
                            {m.displayName || m.email}
                            {m.uid === currentUid && (
                              <span className="ml-2 text-xs text-[var(--color-primary)]">
                                (you)
                              </span>
                            )}
                          </p>
                          <p className="text-sm text-[var(--color-text-secondary)]">
                            {m.email}
                          </p>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {isAdmin &&
                        m.role !== "ORG_OWNER" &&
                        m.uid !== currentUid ? (
                          <select
                            value={m.role}
                            onChange={(e) =>
                              requestRoleChange(
                                m.uid,
                                m.displayName || m.email,
                                e.target.value,
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent"
                          >
                            <option value="ORG_ADMIN">Admin</option>
                            <option value="HIRING_MANAGER">
                              Hiring Manager
                            </option>
                          </select>
                        ) : (
                          <span className="inline-flex px-3 py-1 rounded-full text-xs font-medium bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]">
                            {m.role.replace("_", " ")}
                          </span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="px-6 py-4 text-right">
                          {m.role !== "ORG_OWNER" && m.uid !== currentUid && (
                            <button
                              onClick={() =>
                                requestRemove(m.uid, m.displayName || m.email)
                              }
                              className="p-2 rounded-lg text-[var(--color-text-secondary)] hover:bg-red-500/10 hover:text-red-500 transition"
                              title="Remove member"
                            >
                              <HiOutlineTrash className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={isAdmin ? 3 : 2}
                      className="px-6 py-8 text-center text-sm text-[var(--color-text-secondary)]"
                    >
                      No members found matching "{membersSearch}"
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Members Pagination */}
          {totalMemberPages > 1 && (
            <div className="p-4 border-t border-[var(--color-border)] flex items-center justify-between">
              <span className="text-sm text-[var(--color-text-secondary)]">
                Showing{" "}
                {Math.min(
                  (membersPage - 1) * membersPerPage + 1,
                  filteredMembers.length,
                )}{" "}
                to{" "}
                {Math.min(membersPage * membersPerPage, filteredMembers.length)}{" "}
                of {filteredMembers.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setMembersPage((p) => Math.max(1, p - 1))}
                  disabled={membersPage === 1}
                  className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  Previous
                </button>
                <div className="text-sm font-medium text-[var(--color-text)] bg-[var(--color-bg-tertiary)] px-3 py-1.5 rounded-lg">
                  {membersPage} / {totalMemberPages}
                </div>
                <button
                  onClick={() =>
                    setMembersPage((p) => Math.min(totalMemberPages, p + 1))
                  }
                  disabled={membersPage === totalMemberPages}
                  className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Invite History */}
      {isAdmin &&
        (isInvitesLoading ? (
          <div className="mt-8">
            <h2 className="text-lg font-semibold text-[var(--color-text)] mb-4">
              Invite History
            </h2>
            <TableSkeleton />
          </div>
        ) : invites.length > 0 ? (
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-text)] mb-4">
              Invite History
            </h2>
            <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl overflow-hidden">
              {/* Invites Toolbar */}
              <div className="p-4 border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[300px]">
                  <input
                    type="text"
                    placeholder="Search invites by email..."
                    value={invitesSearch}
                    onChange={(e) => {
                      setInvitesSearch(e.target.value);
                      setInvitesPage(1);
                    }}
                    className="px-4 py-2 w-full max-w-[280px] rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition text-sm"
                  />
                  <select
                    value={invitesStatusFilter}
                    onChange={(e) => {
                      setInvitesStatusFilter(e.target.value);
                      setInvitesPage(1);
                    }}
                    className="pl-3 pr-8 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] text-sm focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent appearance-none cursor-pointer"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="PENDING">Pending</option>
                    <option value="ACCEPTED">Accepted</option>
                    <option value="DECLINED">Declined</option>
                    <option value="EXPIRED">Expired</option>
                  </select>
                </div>

                <div className="flex items-center gap-3">
                  <label className="text-sm font-medium text-[var(--color-text-secondary)] whitespace-nowrap">
                    Rows per page:
                  </label>
                  <select
                    value={invitesPerPage}
                    onChange={(e) => {
                      setInvitesPerPage(Number(e.target.value));
                      setInvitesPage(1);
                    }}
                    className="pl-3 pr-8 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent cursor-pointer"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[800px]">
                  <thead>
                    <tr className="border-b border-[var(--color-border)]">
                      <th className="text-left px-6 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">
                        Email
                      </th>
                      <th className="text-left px-6 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">
                        Role
                      </th>
                      <th className="text-left px-6 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">
                        Status
                      </th>
                      <th className="text-right px-6 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {paginatedInvites.length > 0 ? (
                      paginatedInvites.map((inv) => (
                        <tr
                          key={inv.id}
                          className="hover:bg-[var(--color-bg-tertiary)] transition"
                        >
                          <td className="px-6 py-4 text-[var(--color-text)]">
                            {inv.email}
                          </td>
                          <td className="px-6 py-4 text-sm text-[var(--color-text-secondary)]">
                            {inv.role.replace("_", " ")}
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                                inv.status === "PENDING"
                                  ? "bg-yellow-500/10 text-yellow-500"
                                  : inv.status === "ACCEPTED"
                                    ? "bg-green-500/10 text-green-500"
                                    : "bg-red-500/10 text-red-500"
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            {inv.status === "PENDING" && (
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={async () => {
                                    try {
                                      await navigator.clipboard.writeText(
                                        `${window.location.origin}/invite/${inv.id}`,
                                      );
                                      toast.success("Link copied!");
                                    } catch {
                                      toast.error("Failed to copy");
                                    }
                                  }}
                                  className="p-2 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-primary)] transition"
                                  title="Copy invite link"
                                >
                                  <svg
                                    className="w-4 h-4"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={2}
                                      d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                                    />
                                  </svg>
                                </button>
                                <button
                                  onClick={() =>
                                    requestRevoke(inv.id, inv.email)
                                  }
                                  className="p-2 rounded-lg text-[var(--color-text-secondary)] hover:bg-red-500/10 hover:text-red-500 transition"
                                  title="Revoke invite"
                                >
                                  <HiOutlineTrash className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={isAdmin ? 4 : 3}
                          className="px-6 py-8 text-center text-sm text-[var(--color-text-secondary)]"
                        >
                          No invites found matching your criteria.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Invites Pagination */}
            {totalInvitePages > 1 && (
              <div className="p-4 bg-[var(--color-bg-secondary)] border-x border-b border-[var(--color-border)] rounded-b-2xl flex items-center justify-between">
                <span className="text-sm text-[var(--color-text-secondary)]">
                  Showing{" "}
                  {Math.min(
                    (invitesPage - 1) * invitesPerPage + 1,
                    filteredInvites.length,
                  )}{" "}
                  to{" "}
                  {Math.min(
                    invitesPage * invitesPerPage,
                    filteredInvites.length,
                  )}{" "}
                  of {filteredInvites.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setInvitesPage((p) => Math.max(1, p - 1))}
                    disabled={invitesPage === 1}
                    className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-50 disabled:cursor-not-allowed transition"
                  >
                    Previous
                  </button>
                  <div className="text-sm font-medium text-[var(--color-text)] bg-[var(--color-bg-tertiary)] px-3 py-1.5 rounded-lg">
                    {invitesPage} / {totalInvitePages}
                  </div>
                  <button
                    onClick={() =>
                      setInvitesPage((p) => Math.min(totalInvitePages, p + 1))
                    }
                    disabled={invitesPage === totalInvitePages}
                    className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-50 disabled:cursor-not-allowed transition"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null)}

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-semibold text-[var(--color-text)]">
                {generatedInviteLink
                  ? "Invite Link Ready"
                  : "Invite Team Member"}
              </h3>
              <button
                onClick={() => {
                  setShowInviteModal(false);
                  setGeneratedInviteLink("");
                }}
                className="p-1 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition"
              >
                <HiOutlineX className="w-5 h-5" />
              </button>
            </div>

            {generatedInviteLink ? (
              <div className="space-y-4">
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Share this secure link with the invited user. They must sign
                  in with the email you invited them with.
                </p>
                <div className="flex items-center gap-2 p-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl mt-2">
                  <span className="text-sm text-[var(--color-text)] truncate flex-1">
                    {generatedInviteLink}
                  </span>
                  <button
                    onClick={copyToClipboard}
                    className="px-3 py-1.5 bg-[var(--color-primary)]/10 text-[var(--color-primary)] text-xs font-semibold rounded-lg hover:bg-[var(--color-primary)]/20 transition whitespace-nowrap"
                  >
                    Copy
                  </button>
                </div>
                <button
                  onClick={() => {
                    setShowInviteModal(false);
                    setGeneratedInviteLink("");
                  }}
                  className="w-full py-2.5 mt-4 rounded-xl bg-[var(--color-bg-tertiary)] text-[var(--color-text)] font-medium hover:bg-[var(--color-border)] transition"
                >
                  Close
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="colleague@company.com"
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Role
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(
                        e.target.value as "ORG_ADMIN" | "HIRING_MANAGER",
                      )
                    }
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                  >
                    <option value="HIRING_MANAGER">Hiring Manager</option>
                    <option value="ORG_ADMIN">Organization Admin</option>
                  </select>
                </div>
                <button
                  onClick={handleInvite}
                  disabled={inviteBusy}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {inviteBusy ? "Generating link…" : "Generate Invite Link"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modal — the ONLY gateway to destructive actions */}
      <ConfirmModal
        isOpen={confirmTarget !== null}
        title={
          confirmTarget?.type === "remove"
            ? `Remove ${confirmTarget.name}?`
            : confirmTarget?.type === "role_change"
              ? `Change role for ${confirmTarget.name}?`
              : "Revoke invite?"
        }
        message={
          confirmTarget?.type === "remove"
            ? `${confirmTarget.name} will lose access to this organization and be removed from all job assignments. This action cannot be undone.`
            : confirmTarget?.type === "role_change"
              ? `${confirmTarget.name} will be assigned the role of ${confirmTarget.newRole.replace("_", " ")}.`
              : confirmTarget?.type === "revoke"
                ? `The invite link for ${confirmTarget.email} will be permanently invalidated.`
                : ""
        }
        confirmLabel={
          confirmTarget?.type === "remove"
            ? "Remove"
            : confirmTarget?.type === "role_change"
              ? "Confirm Change"
              : "Revoke"
        }
        variant={confirmTarget?.type === "remove" ? "danger" : "warning"}
        isLoading={confirmBusy}
        onConfirm={executeConfirmedAction}
        onCancel={() => !confirmBusy && setConfirmTarget(null)}
      />
    </div>
  );
}
