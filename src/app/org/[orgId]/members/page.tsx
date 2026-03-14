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
  | { type: "revoke"; inviteId: string; email: string };

export default function MembersPage() {
  const params = useParams();
  const orgId = params.orgId as string;
  const currentRole = useAppSelector((s) => s.organization.currentRole);
  const currentUid = useAppSelector((s) => s.auth.user?.uid);

  const [members, setMembers] = useState<MemberData[]>([]);
  const [invites, setInvites] = useState<InviteData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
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

  const loadData = async () => {
    setIsLoading(true);
    const [membersRes, invitesRes] = await Promise.all([
      listOrgMembers(orgId),
      listInvites(orgId),
    ]);
    if (membersRes.success && membersRes.data) setMembers(membersRes.data);
    if (invitesRes.success && invitesRes.data) setInvites(invitesRes.data);
    setIsLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [orgId]);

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
      loadData();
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

  const handleRoleChange = async (uid: string, newRole: string) => {
    const result = await updateMemberRole(
      orgId,
      uid,
      newRole as "ORG_ADMIN" | "HIRING_MANAGER" | "ORG_OWNER",
    );
    if (result.success) {
      toast.success("Role updated");
      loadData();
    } else {
      toast.error(result.error ?? "Failed to update role");
    }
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
          loadData();
        } else {
          toast.error(result.error ?? "Failed to remove member");
        }
      } else if (confirmTarget.type === "revoke") {
        const result = await revokeInvite(orgId, confirmTarget.inviteId);
        if (result.success) {
          toast.success("Invite revoked");
          loadData();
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

  if (isLoading) {
    return (
      <div className="space-y-8">
        <PageHeaderSkeleton />
        <TableSkeleton />
      </div>
    );
  }

  return (
    <div>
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
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl overflow-hidden mb-8">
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
              {members.map((m) => (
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
                          handleRoleChange(m.uid, e.target.value)
                        }
                        className="px-3 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent"
                      >
                        <option value="ORG_ADMIN">Admin</option>
                        <option value="HIRING_MANAGER">Hiring Manager</option>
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
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pending Invites */}
      {isAdmin && invites.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-[var(--color-text)] mb-4">
            Pending Invites
          </h2>
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl overflow-hidden">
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
                  {invites.map((inv) => (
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
                          <button
                            onClick={() => requestRevoke(inv.id, inv.email)}
                            className="p-2 rounded-lg text-[var(--color-text-secondary)] hover:bg-red-500/10 hover:text-red-500 transition"
                            title="Revoke invite"
                          >
                            <HiOutlineTrash className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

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
            : "Revoke invite?"
        }
        message={
          confirmTarget?.type === "remove"
            ? `${confirmTarget.name} will lose access to this organization and be removed from all job assignments. This action cannot be undone.`
            : confirmTarget?.type === "revoke"
              ? `The invite link for ${confirmTarget.email} will be permanently invalidated.`
              : ""
        }
        confirmLabel={confirmTarget?.type === "remove" ? "Remove" : "Revoke"}
        variant={confirmTarget?.type === "remove" ? "danger" : "warning"}
        isLoading={confirmBusy}
        onConfirm={executeConfirmedAction}
        onCancel={() => !confirmBusy && setConfirmTarget(null)}
      />
    </div>
  );
}
