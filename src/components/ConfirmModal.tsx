"use client";

import React, { useEffect, useRef, useCallback } from "react";
import { HiOutlineExclamationCircle, HiOutlineX } from "react-icons/hi";

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning";
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl";
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  maxWidth = "sm",
  isLoading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  // Auto-focus cancel button when modal opens (safe default)
  useEffect(() => {
    if (isOpen) {
      // Small delay to ensure DOM is ready
      const timer = setTimeout(() => cancelRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Escape key handler
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoading) {
        e.preventDefault();
        onCancel();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  // Focus trap: keep focus within the modal
  useEffect(() => {
    if (!isOpen || !modalRef.current) return;

    const modal = modalRef.current;
    const focusableEls = modal.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    const firstEl = focusableEls[0];
    const lastEl = focusableEls[focusableEls.length - 1];

    const trapFocus = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      if (e.shiftKey) {
        if (document.activeElement === firstEl) {
          e.preventDefault();
          lastEl?.focus();
        }
      } else {
        if (document.activeElement === lastEl) {
          e.preventDefault();
          firstEl?.focus();
        }
      }
    };

    document.addEventListener("keydown", trapFocus);
    return () => document.removeEventListener("keydown", trapFocus);
  }, [isOpen]);

  // Prevent body scrolling while modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [isOpen]);

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === e.currentTarget && !isLoading) {
        onCancel();
      }
    },
    [isLoading, onCancel],
  );

  if (!isOpen) return null;

  const isDanger = variant === "danger";
  const iconBg = isDanger ? "bg-red-500/10" : "bg-yellow-500/10";
  const iconColor = isDanger ? "text-red-500" : "text-yellow-500";
  const confirmBg = isDanger
    ? "bg-red-600 hover:bg-red-700 focus:ring-red-500"
    : "bg-yellow-600 hover:bg-yellow-700 focus:ring-yellow-500";

  const maxWidthClasses = {
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-xl",
    "2xl": "max-w-2xl",
  };

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={handleBackdropClick}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-message"
    >
      <div
        ref={modalRef}
        className={`bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 w-full ${maxWidthClasses[maxWidth]} shadow-2xl mx-4 animate-in`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <div className="flex justify-end mb-1">
          <button
            onClick={onCancel}
            disabled={isLoading}
            className="p-1 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition disabled:opacity-50"
          >
            <HiOutlineX className="w-4 h-4" />
          </button>
        </div>

        {/* Icon */}
        <div className="flex justify-center mb-4">
          <div
            className={`w-14 h-14 ${iconBg} rounded-full flex items-center justify-center`}
          >
            <HiOutlineExclamationCircle className={`w-7 h-7 ${iconColor}`} />
          </div>
        </div>

        {/* Title */}
        <h3
          id="confirm-modal-title"
          className="text-lg font-semibold text-[var(--color-text)] text-center mb-2"
        >
          {title}
        </h3>

        {/* Message */}
        <p
          id="confirm-modal-message"
          className="text-sm text-[var(--color-text-secondary)] text-center mb-6 leading-relaxed"
        >
          {message}
        </p>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            ref={cancelRef}
            onClick={onCancel}
            disabled={isLoading}
            className="flex-1 py-2.5 rounded-xl bg-[var(--color-bg-tertiary)] text-[var(--color-text)] font-medium text-sm hover:bg-[var(--color-border)] transition disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            disabled={isLoading}
            className={`flex-1 py-2.5 rounded-xl ${confirmBg} text-white font-medium text-sm transition disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-offset-2`}
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <svg
                  className="animate-spin h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                Processing…
              </span>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
