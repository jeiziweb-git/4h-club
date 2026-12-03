"use client";

import { useEffect, useRef } from "react";
import { FileText, ShieldCheck, X } from "lucide-react";
import { CURRENT_TERMS_VERSION, POLICY_EFFECTIVE_DATE } from "@/lib/membership-consent";
import {
  getPrivacySections,
  getTermsSections,
  type PolicySettingsInput,
} from "@/lib/policy-content";

interface PolicyModalProps {
  policy: "terms" | "privacy" | null;
  onClose: () => void;
  settings: PolicySettingsInput;
}

export function PolicyModal({ policy, onClose, settings }: PolicyModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!policy) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 10);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [policy, onClose]);

  if (!policy) return null;

  const isPrivacy = policy === "privacy";
  const title = isPrivacy ? "Privacy Policy" : "Terms of Use";
  const badge = isPrivacy ? "Data Privacy" : "Official Policy";
  const sections = isPrivacy ? getPrivacySections(settings) : getTermsSections(settings);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="policy-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#172E23]/55 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#172E23]/15 bg-[#F5F4EE] shadow-2xl sm:h-auto sm:max-h-[85vh] sm:max-w-3xl sm:rounded-2xl">
        {/* Sticky Header */}
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#172E23]/12 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#172E23] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#DCEB97]">
                {isPrivacy ? (
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <FileText className="h-3 w-3" aria-hidden="true" />
                )}
                {badge}
              </span>
              <span className="text-[11px] font-medium text-[#738269]">
                Version {CURRENT_TERMS_VERSION} &middot; Effective {POLICY_EFFECTIVE_DATE}
              </span>
            </div>
            <h2
              id="policy-modal-title"
              className="mt-1.5 text-lg font-semibold text-[#172E23] sm:text-xl"
            >
              {title}
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#172E23]/15 bg-[#F5F4EE] text-[#172E23] transition-colors hover:bg-[#DCEB97]/50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Full Policy Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {sections.map((section) => (
            <section
              key={section.id}
              className="rounded-xl border border-[#172E23]/10 bg-white p-4 sm:p-5"
            >
              <h3 className="text-sm font-semibold text-[#172E23] sm:text-base">
                {section.title}
              </h3>
              <div className="mt-2 space-y-2 text-xs leading-relaxed text-[#202520]/85 sm:text-sm">
                {section.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
              {section.bullets && section.bullets.length > 0 && (
                <ul className="mt-2.5 space-y-1.5 pl-4 text-xs leading-relaxed text-[#202520]/85 sm:text-sm">
                  {section.bullets.map((b, idx) => (
                    <li key={idx} className="list-disc">
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        {/* Sticky Footer */}
        <footer className="flex items-center justify-between gap-3 border-t border-[#172E23]/12 bg-white px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-3">
          <p className="text-xs text-[#738269]">
            Returning to Step 5 keeps all your registration details.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-[#172E23] px-5 text-xs font-semibold text-[#DCEB97] transition-colors hover:bg-[#172E23]/90"
          >
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
