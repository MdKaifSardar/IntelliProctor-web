"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { HiOutlineOfficeBuilding } from "react-icons/hi";
import { createOrganization } from "@/lib/actions/org/actions";

export default function CreateOrgPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Organization name must be at least 2 characters");
      return;
    }

    setIsLoading(true);
    const result = await createOrganization(name.trim());
    if (result.success && result.data) {
      toast.success("Organization created!");
      router.push(`/org/${result.data.orgId}`);
    } else {
      toast.error(result.error ?? "Failed to create organization");
    }
    setIsLoading(false);
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--color-bg)] px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 mb-4">
            <HiOutlineOfficeBuilding className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">
            Create Organization
          </h1>
          <p className="text-[var(--color-text-secondary)] mt-1">
            Set up your organization to start managing interviews
          </p>
        </div>

        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-8 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="orgName"
                className="block text-sm font-medium text-[var(--color-text)] mb-1.5"
              >
                Organization Name
              </label>
              <input
                id="orgName"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Acme Corp"
                className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                disabled={isLoading}
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {isLoading ? "Creating…" : "Create Organization"}
            </button>
          </form>
        </div>

        <p className="text-center text-sm text-[var(--color-text-secondary)] mt-6">
          <button
            onClick={() => router.push("/home")}
            className="text-[var(--color-primary)] hover:underline font-medium"
          >
            ← Back to Home
          </button>
        </p>
      </div>
    </main>
  );
}
