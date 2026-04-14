"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  HiOutlinePlus,
  HiOutlineBriefcase,
  HiOutlineTrash,
  HiSortAscending,
  HiSortDescending,
  HiSelector,
  HiOutlineRefresh,
  HiChevronDown,
  HiOutlinePencil,
} from "react-icons/hi";
import { useAppSelector } from "@/store/hooks";
import { listJobs, createJob, deleteJob, updateJobStatus, updateJob } from "@/lib/actions/job/actions";
import ConfirmModal from "@/components/ConfirmModal";
import PageHeaderSkeleton from "@/components/ui/Skeleton/PageHeaderSkeleton";
import TableSkeleton from "@/components/ui/Skeleton/TableSkeleton";

interface Job {
  id: string;
  title: string;
  department: string;
  location: string;
  remote: boolean;
  status: string;
  interviewCount: number;
  seniority: string;
  description?: string;
  assignedManagers?: string[];
  stageIds?: string[];
  createdAt: string | null;
}

const SENIORITY_LEVELS = [
  "Entry-Level",
  "Junior",
  "Mid-Level",
  "Senior",
  "Lead",
  "Staff",
  "Principal",
];

const statusColors: Record<string, string> = {
  DRAFT: "bg-gray-500/10 text-gray-400",
  ACTIVE: "bg-green-500/10 text-green-500",
  PAUSED: "bg-yellow-500/10 text-yellow-500",
  CLOSED: "bg-red-500/10 text-red-500",
};

export default function JobsListPage() {
  const params = useParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const currentRole = useAppSelector((s) => s.organization.currentRole);

  const [jobs, setJobs] = useState<Job[]>([]);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [isTableLoading, setIsTableLoading] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortField, setSortField] = useState("created_at");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // SWR Caching Logic
  const queryCache = useRef<Record<string, any>>({});
  const activeFetchKey = useRef<string>("");

  // Create Job Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newJobTitle, setNewJobTitle] = useState("");
  const [newJobDept, setNewJobDept] = useState("");
  const [newJobLocation, setNewJobLocation] = useState("");
  const [newJobDesc, setNewJobDesc] = useState("");
  const [newJobSeniority, setNewJobSeniority] = useState(SENIORITY_LEVELS[2]); // Default Mid-Level
  const [newJobRemote, setNewJobRemote] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [createBusy, setCreateBusy] = useState(false);

  // Delete Job / Status modal target
  const [confirmTarget, setConfirmTarget] = useState<{ type: "delete"; job: Job } | { type: "status"; job: Job; newStatus: string } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [updatingJobId, setUpdatingJobId] = useState<string | null>(null);

  const isAdmin = currentRole === "ORG_OWNER" || currentRole === "ORG_ADMIN";

  const fetchJobs = async (
    page: number = currentPage,
    search: string = searchQuery,
    status: string = statusFilter,
    sField: string = sortField,
    sDir: "asc" | "desc" = sortDirection,
    forceRefresh: boolean = false,
    fetchLimit: number = limit,
  ) => {
    const cacheKey = JSON.stringify({
      page,
      limit: fetchLimit,
      search,
      status,
      sField,
      sDir,
    });
    activeFetchKey.current = cacheKey;

    if (!forceRefresh && queryCache.current[cacheKey]) {
      const cached = queryCache.current[cacheKey];
      setJobs(cached.items);
      setTotalPages(cached.totalPages);
      setTotalCount(cached.totalCount);
      setCurrentPage(cached.currentPage);
      setIsRevalidating(false);
      setIsTableLoading(false);
      setIsInitialLoad(false);
      return; 
    }

    if (forceRefresh) setIsRevalidating(true);
    else setIsTableLoading(true);

    const result = await listJobs(
      orgId,
      page,
      fetchLimit,
      search,
      status,
      sField,
      sDir
    );

    if (activeFetchKey.current !== cacheKey) return;

    if (result.success && result.data) {
      queryCache.current[cacheKey] = result.data;
      setJobs(result.data.items);
      setTotalPages(result.data.totalPages);
      setTotalCount(result.data.totalCount);
      setCurrentPage(result.data.currentPage);
    } else {
       toast.error(result.error ?? "Failed to load jobs");
    }
    
    setIsTableLoading(false);
    setIsRevalidating(false);
    setIsInitialLoad(false);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      let forceRefresh = false;
      if (typeof window !== "undefined" && sessionStorage.getItem("jobsListStale") === "true") {
        sessionStorage.removeItem("jobsListStale");
        queryCache.current = {};
        forceRefresh = true;
      }

      fetchJobs(
        currentPage,
        searchQuery,
        statusFilter,
        sortField,
        sortDirection,
        forceRefresh,
        limit
      );
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentPage,
    limit,
    searchQuery,
    statusFilter,
    sortField,
    sortDirection,
    orgId,
  ]);

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setCurrentPage(1);
  };

  const handleStatusFilterChange = (val: string) => {
    setStatusFilter(val);
    setCurrentPage(1);
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
    setCurrentPage(1);
  };

  const handleRefresh = () => {
    queryCache.current = {}; 
    fetchJobs(
      currentPage,
      searchQuery,
      statusFilter,
      sortField,
      sortDirection,
      true, 
      limit
    );
  };

  const executeConfirmedAction = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    const targetId = confirmTarget.job.id;

    if (confirmTarget.type === "delete") {
      const res = await deleteJob(orgId, targetId);
      if (res.success) {
        toast.success("Job deleted");
        queryCache.current = {};
        fetchJobs(1, searchQuery, statusFilter, sortField, sortDirection, true, limit);
      } else {
        toast.error(res.error ?? "Failed to delete job");
      }
    } else if (confirmTarget.type === "status") {
      const newStatus = confirmTarget.newStatus;
      setUpdatingJobId(targetId);
      const res = await updateJobStatus(orgId, targetId, newStatus as any);
      if (res.success) {
        toast.success(`Job status updated to ${newStatus}`);
        queryCache.current = {};
        // Background refresh while keeping current view
        await fetchJobs(currentPage, searchQuery, statusFilter, sortField, sortDirection, true, limit);
      } else {
        toast.error(res.error ?? "Failed to update job status");
      }
      setUpdatingJobId(null);
    }
    
    setConfirmBusy(false);
    setConfirmTarget(null);
  };

  const handleStatusChange = async (job: Job, newStatus: string) => {
    setConfirmTarget({ type: "status", job, newStatus });
  };

  const handleCreateOrEdit = async () => {
    if (!newJobTitle.trim() || !newJobDesc.trim() || !newJobSeniority) {
      toast.error("Title, Description and Seniority are required");
      return;
    }
    setCreateBusy(true);

    const inputData = {
      title: newJobTitle.trim(),
      description: newJobDesc.trim(),
      seniority: newJobSeniority,
      department: newJobDept.trim(),
      location: newJobLocation.trim(),
      remote: newJobRemote,
    };

    if (editingJob) {
      const result = await updateJob(orgId, editingJob.id, inputData);
      if (result.success && result.data) {
        toast.success("Job updated");
        // Reactive UI update: update only the edited job in state
        const updatedJob = result.data;
        setJobs(prev => prev.map(j => j.id === editingJob.id ? {
           ...j,
           title: updatedJob.title,
           department: updatedJob.department,
           location: updatedJob.location,
           remote: updatedJob.remote,
           seniority: updatedJob.seniority,
           description: updatedJob.description || j.description
        } as Job : j));
        
        // Also update cache if exists
        const currentCacheKey = activeFetchKey.current;
        if (queryCache.current[currentCacheKey]) {
          queryCache.current[currentCacheKey].items = queryCache.current[currentCacheKey].items.map((j: any) => 
            j.id === editingJob.id ? { ...j, ...updatedJob } : j
          );
        }

        setShowCreateModal(false);
        setEditingJob(null);
      } else {
        toast.error(result.error ?? "Failed to update job");
      }
    } else {
      const result = await createJob(orgId, inputData);
      if (result.success) {
        toast.success("Job created");
        setShowCreateModal(false);
        setNewJobTitle("");
        setNewJobDept("");
        setNewJobLocation("");
        setNewJobDesc("");
        setNewJobRemote(false);
        
        // Wipe cache and load securely
        queryCache.current = {};
        fetchJobs(1, searchQuery, statusFilter, sortField, sortDirection, true, limit);
      } else {
        toast.error(result.error ?? "Failed to create job");
      }
    }
    setCreateBusy(false);
  };

  const handleStartEdit = (job: Job) => {
    setEditingJob(job);
    setNewJobTitle(job.title);
    setNewJobDept(job.department || "");
    setNewJobLocation(job.location || "");
    setNewJobDesc(job.description || "");
    setNewJobSeniority(job.seniority || SENIORITY_LEVELS[2]);
    setNewJobRemote(job.remote);
    setShowCreateModal(true);
  };

  const handleOpenCreate = () => {
    setEditingJob(null);
    setNewJobTitle("");
    setNewJobDept("");
    setNewJobLocation("");
    setNewJobDesc("");
    setNewJobSeniority(SENIORITY_LEVELS[2]);
    setNewJobRemote(false);
    setShowCreateModal(true);
  };

  const renderSortIcon = (field: string) => {
    if (sortField !== field) {
      return <HiSelector className="w-4 h-4 text-[var(--color-text-secondary)] opacity-50" />;
    }
    return sortDirection === "asc" ? (
      <HiSortAscending className="w-4 h-4 text-[var(--color-primary)]" />
    ) : (
      <HiSortDescending className="w-4 h-4 text-[var(--color-primary)]" />
    );
  };

  if (isInitialLoad && isTableLoading) {
    return (
      <div className="pb-8">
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
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Jobs</h1>
          <p className="text-[var(--color-text-secondary)] mt-1">
            {totalCount} job{totalCount !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex gap-2">
           <button
             onClick={handleRefresh}
             disabled={isRevalidating}
             className="p-2.5 rounded-xl border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)] disabled:opacity-50 transition"
             title="Refresh Data"
           >
             <HiOutlineRefresh
               className={`w-4 h-4 ${isRevalidating ? "animate-spin" : ""}`}
             />
           </button>
          {isAdmin && (
            <button
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium text-sm hover:from-indigo-600 hover:to-violet-700 transition"
            >
              <HiOutlinePlus className="w-4 h-4" />
              New Job
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-4 mb-6">
        <div className="flex-1">
          <input
            type="text"
            placeholder="Search jobs..."
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
          />
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => handleStatusFilterChange(e.target.value)}
              className="appearance-none pl-4 pr-10 py-2.5 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/50 focus:border-[var(--color-primary)]/50 transition cursor-pointer hover:bg-[var(--color-bg-tertiary)]"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
              <option value="DRAFT">Draft</option>
              <option value="CLOSED">Closed</option>
            </select>
            <HiChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)] pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="appearance-none pl-4 pr-10 py-2.5 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/50 focus:border-[var(--color-primary)]/50 transition cursor-pointer hover:bg-[var(--color-bg-tertiary)]"
            >
              <option value={10}>10 per page</option>
              <option value={20}>20 per page</option>
              <option value={50}>50 per page</option>
            </select>
            <HiChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)] pointer-events-none" />
          </div>
        </div>
      </div>

      <div className="border border-[var(--color-border)] rounded-2xl overflow-hidden bg-[var(--color-bg-secondary)]">
        <div className="overflow-x-auto min-h-[400px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--color-border)] bg-[var(--color-bg-tertiary)]/50">
                <th
                  onClick={() => handleSort("title")}
                  className="px-6 py-4 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider cursor-pointer hover:bg-[var(--color-bg-tertiary)] transition group"
                >
                  <div className="flex items-center gap-2">
                    Job Base
                    {renderSortIcon("title")}
                  </div>
                </th>
                <th
                  onClick={() => handleSort("department")}
                  className="px-6 py-4 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider cursor-pointer hover:bg-[var(--color-bg-tertiary)] transition group"
                >
                  <div className="flex items-center gap-2">
                    Location
                    {renderSortIcon("department")}
                  </div>
                </th>
                <th
                  onClick={() => handleSort("status")}
                  className="px-6 py-4 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider cursor-pointer hover:bg-[var(--color-bg-tertiary)] transition group"
                >
                  <div className="flex items-center gap-2">
                    Status
                    {renderSortIcon("status")}
                  </div>
                </th>
                <th className="px-6 py-4 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                  <div className="flex items-center gap-2">
                    Stages
                  </div>
                </th>
                <th
                  onClick={() => handleSort("created_at")}
                  className="px-6 py-4 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider cursor-pointer hover:bg-[var(--color-bg-tertiary)] transition group"
                >
                  <div className="flex items-center gap-2">
                    Created At
                    {renderSortIcon("created_at")}
                  </div>
                </th>
                {isAdmin && (
                  <th className="px-6 py-4 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider text-right">
                    Actions
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {isTableLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-sm text-[var(--color-text-secondary)]">
                    <svg className="animate-spin h-6 w-6 text-[var(--color-primary)] mx-auto mb-3" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Loading jobs...
                  </td>
                </tr>
              ) : jobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <HiOutlineBriefcase className="w-10 h-10 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-50" />
                    <p className="text-[var(--color-text-secondary)]">
                      {searchQuery || statusFilter !== "ALL"
                        ? "No jobs found matching your filters"
                        : "No jobs generated yet"}
                    </p>
                  </td>
                </tr>
              ) : (
                jobs.map((job) => (
                  <tr
                    key={job.id}
                    onClick={() => router.push(`/org/${orgId}/jobs/${job.id}`)}
                    className="hover:bg-[var(--color-bg-tertiary)] transition cursor-pointer group"
                  >
                     <td className="px-6 py-4">
                       <p className="font-semibold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition text-sm">
                         {job.title}
                       </p>
                     </td>
                     <td className="px-6 py-4">
                       <p className="text-sm text-[var(--color-text-secondary)]">
                         {[job.department, job.location, job.remote && "Remote"]
                           .filter(Boolean)
                           .join(" · ") || "No details"}
                       </p>
                     </td>
                      <td className="px-6 py-4" onClick={(e) => isAdmin && e.stopPropagation()}>
                        {isAdmin ? (
                          <div className="relative inline-block group/status">
                            <select
                              value={job.status}
                              onChange={(e) => handleStatusChange(job, e.target.value)}
                              className={`appearance-none py-1.5 pl-3 pr-8 rounded-xl text-[10px] font-bold tracking-wide uppercase border border-[var(--color-border)] cursor-pointer focus:ring-2 focus:ring-[var(--color-primary)]/50 transition-all bg-[var(--color-bg)] text-[var(--color-text)] hover:border-[var(--color-primary)]/40 min-w-[100px] text-left ${
                                statusColors[job.status]?.split(" ").slice(1, 2).join(" ") ?? "text-gray-400"
                              }`}
                            >
                              <option value="DRAFT" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)] tracking-wider">Draft</option>
                              <option value="ACTIVE" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)] tracking-wider">Active</option>
                              <option value="PAUSED" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)] tracking-wider">Paused</option>
                              <option value="CLOSED" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)] tracking-wider">Closed</option>
                            </select>
                            <HiChevronDown className={`absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 pointer-events-none opacity-60 group-hover/status:opacity-100 transition ${
                              statusColors[job.status]?.split(" ").slice(1, 2).join(" ") ?? "text-gray-400"
                            }`} />
                          </div>
                        ) : (
                         <span
                           className={`px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide uppercase ${
                             statusColors[job.status] ?? statusColors.DRAFT
                           }`}
                         >
                           {job.status}
                         </span>
                       )}
                     </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-[var(--color-text)]">
                          {job.interviewCount} interview{job.interviewCount !== 1 ? "s" : ""}
                        </p>
                      </td>
                     <td className="px-6 py-4">
                       <p className="text-sm text-[var(--color-text-secondary)]">
                         {job.createdAt ? new Date(job.createdAt).toLocaleDateString("en-IN", {
                            year: "numeric", month: "short", day: "numeric"
                         }) : "N/A"}
                       </p>
                     </td>
                      {isAdmin && (
                        <td className="px-6 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex justify-end gap-1">
                            <button
                              onClick={() => handleStartEdit(job)}
                              className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 transition"
                              title="Edit Job"
                            >
                              <HiOutlinePencil className="w-5 h-5" />
                            </button>
                            <button
                              onClick={() => setConfirmTarget({ type: "delete", job })}
                              className="p-2 rounded-xl text-red-400 hover:text-red-500 hover:bg-red-500/10 transition"
                              title="Delete Job"
                            >
                              <HiOutlineTrash className="w-5 h-5" />
                            </button>
                          </div>
                        </td>
                      )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        
        {/* Pagination Controls */}
        {!isTableLoading && jobs.length > 0 && (
          <div className="px-6 py-4 border-t border-[var(--color-border)] flex items-center justify-between bg-[var(--color-bg)]">
            <p className="text-sm text-[var(--color-text-secondary)]">
              Showing{" "}
              <span className="font-medium text-[var(--color-text)]">
                {Math.min((currentPage - 1) * limit + 1, totalCount)}
              </span>{" "}
              to{" "}
              <span className="font-medium text-[var(--color-text)]">
                {Math.min(currentPage * limit, totalCount)}
              </span>{" "}
              of <span className="font-medium text-[var(--color-text)]">{totalCount}</span> jobs
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-4 py-2 rounded-xl border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                Previous
              </button>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-4 py-2 rounded-xl border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 w-full max-w-2xl shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold text-[var(--color-text)] mb-5">
              {editingJob ? "Edit Job" : "Create New Job"}
            </h3>
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Job Title *
                  </label>
                  <input
                    type="text"
                    value={newJobTitle}
                    onChange={(e) => setNewJobTitle(e.target.value)}
                    placeholder="e.g. Software Engineer"
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Seniority *
                  </label>
                  <div className="relative">
                    <select
                      value={newJobSeniority}
                      onChange={(e) => setNewJobSeniority(e.target.value)}
                      className="w-full appearance-none px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition cursor-pointer"
                    >
                      {SENIORITY_LEVELS.map(lvl => (
                        <option key={lvl} value={lvl}>{lvl}</option>
                      ))}
                    </select>
                    <HiChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)] pointer-events-none" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                  Job Description *
                </label>
                <textarea
                  value={newJobDesc}
                  onChange={(e) => setNewJobDesc(e.target.value)}
                  placeholder="Paste the full job description here..."
                  rows={6}
                  className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition resize-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Department
                  </label>
                  <input
                    type="text"
                    value={newJobDept}
                    onChange={(e) => setNewJobDept(e.target.value)}
                    placeholder="e.g. Engineering"
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Location
                  </label>
                  <input
                    type="text"
                    value={newJobLocation}
                    onChange={(e) => setNewJobLocation(e.target.value)}
                    placeholder="e.g. San Francisco, CA"
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
                <input
                  type="checkbox"
                  checked={newJobRemote}
                  onChange={(e) => setNewJobRemote(e.target.checked)}
                  className="w-4 h-4 rounded border-[var(--color-border)] accent-[var(--color-primary)]"
                />
                Remote position
              </label>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-[var(--color-border)] text-[var(--color-text)] font-medium hover:bg-[var(--color-bg-tertiary)] transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateOrEdit}
                  disabled={createBusy}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {createBusy ? (editingJob ? "Updating…" : "Creating…") : (editingJob ? "Update Job" : "Create Job")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete/Status Confirm Modal */}
      {confirmTarget && (
        <ConfirmModal
          isOpen={true}
          title={confirmTarget.type === "delete" ? "Delete Job" : "Update Job Status"}
          message={
            confirmTarget.type === "delete"
              ? `Are you sure you want to completely delete "${confirmTarget.job.title}"? This action cannot be undone and will permanently erase all associated stages and sessions.`
              : confirmTarget.newStatus === "CLOSED"
              ? `Are you sure you want to close "${confirmTarget.job.title}"? Candidates will no longer be able to submit interviews for this job.`
              : `Are you sure you want to change the status of "${confirmTarget.job.title}" to ${confirmTarget.newStatus}?`
          }
          confirmLabel={confirmTarget.type === "delete" ? "Delete Job" : "Update Status"}
          variant={confirmTarget.type === "delete" || (confirmTarget.type === "status" && confirmTarget.newStatus === "CLOSED") ? "danger" : "warning"}
          isLoading={confirmBusy}
          onConfirm={executeConfirmedAction}
          onCancel={() => setConfirmTarget(null)}
        />
      )}
    </div>
  );
}
