"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Pencil,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { MemberIdPhotoUploader } from "@/components/ui/MemberIdPhotoUploader";
import { PolicyModal } from "@/components/PolicyModal";
import { PsgcAddressSelector } from "@/components/ui/PsgcAddressSelector";
import { toast } from "@/components/ui/toast";
import {
  CURRENT_TERMS_VERSION,
  PUBLIC_DIRECTORY_CONSENT_TEXT,
} from "@/lib/membership-consent";
import type { PolicySettingsInput } from "@/lib/policy-content";
import {
  validateRegistrationStep,
  type RegistrationFormState,
  type RegistrationStep,
} from "@/lib/registration-steps";
import { UI } from "@/lib/ui";
import {
  calculateAgeFromBirthDate,
  INTEREST_AREAS,
  MAX_PROGRAM_ENTRIES,
  MAX_PROGRAM_ENTRY_LENGTH,
  normalizeProgramsReceived,
  SEX_ASSIGNED_AT_BIRTH_OPTIONS,
} from "@/lib/validation";

interface ChapterOption {
  id: number;
  name: string;
  province: string;
  municipality: string;
}

interface RegistrationConfirmation {
  applicationRef?: string;
  membershipNumber: string | null;
  fullName: string;
  registrationStatus: string;
  verificationStatus: string;
  approvalStatus: string;
  flaggedForReview?: boolean;
}

const STEPS: Array<{
  step: RegistrationStep;
  shortLabel: string;
  title: string;
  subtitle: string;
}> = [
  {
    step: 1,
    shortLabel: "Personal",
    title: "Let's Get to Know You",
    subtitle: "Enter your legal name, birth date, and basic applicant details.",
  },
  {
    step: 2,
    shortLabel: "Contact",
    title: "Your Contact Information",
    subtitle: "Tell us where we can reach you and your current residential address.",
  },
  {
    step: 3,
    shortLabel: "Membership",
    title: "Your 4-H Journey",
    subtitle: "Choose your preferred 4-H chapter and primary area of interest.",
  },
  {
    step: 4,
    shortLabel: "Emergency & Photo",
    title: "Emergency Contact & ID Photo",
    subtitle:
      "Provide your emergency contact details and a clear ID photo for your official 4-H Membership ID.",
  },
  {
    step: 5,
    shortLabel: "Review",
    title: "Review Your Application",
    subtitle: "Double-check your details, review the policies, and submit your application.",
  },
];

const DEFAULT_POLICY_SETTINGS: PolicySettingsInput = {
  org_name: "4-H Club Calapan City Federation",
  office_address: "Calapan City, Oriental Mindoro",
  contact_email: "4hclubcalapancity@gmail.com",
  contact_phone: "(043) 288-0000",
};

export function MembershipRegisterForm({
  chapters,
  policySettings,
  photoAspectRatio = 1,
}: {
  chapters: ChapterOption[];
  policySettings?: PolicySettingsInput;
  photoAspectRatio?: number;
}) {
  const resolvedPolicySettings = policySettings ?? DEFAULT_POLICY_SETTINGS;
  const wizardTopRef = useRef<HTMLDivElement | null>(null);
  const [step, setStep] = useState<0 | RegistrationStep>(0);
  const [activePolicyModal, setActivePolicyModal] = useState<"terms" | "privacy" | null>(
    null
  );
  const [fieldError, setFieldError] = useState<{
    field: string;
    message: string;
  } | null>(null);

  const [form, setForm] = useState<RegistrationFormState>({
    firstName: "",
    middleName: "",
    lastName: "",
    email: "",
    contactNumber: "",
    province: "Oriental Mindoro",
    municipality: "City of Calapan",
    barangay: "",
    provinceCode: "",
    cityCode: "",
    barangayCode: "",
    addressDetails: "",
    manualAddressFallback: false,
    chapterId: "",
    chapterAffiliationText: "",
    birthDate: "",
    sexAssignedAtBirth: "",
    interestArea: INTEREST_AREAS[0] as string,
    programsReceived: [""],
    rsbsaRegistered: null,
    ncfrsRegistered: null,
    emergencyContactName: "",
    emergencyContactNumber: "",
    emergencyContactAddress: "",
    eligibilityConfirmed: false,
    guardianName: "",
    guardianContact: "",
    guardianConsent: false,
    publicDirectoryConsent: false,
    privacyConsent: false,
    website: "",
  });

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const photoPreviewUrl = useMemo(
    () => (photoFile ? URL.createObjectURL(photoFile) : null),
    [photoFile]
  );

  useEffect(() => {
    if (!photoPreviewUrl) return;
    return () => {
      URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  const computedAge = form.birthDate ? calculateAgeFromBirthDate(form.birthDate) : null;
  const isMinor = computedAge !== null && computedAge >= 12 && computedAge < 18;
  const isOutOfAgeRange = computedAge !== null && (computedAge < 12 || computedAge > 30);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<RegistrationConfirmation | null>(null);

  const selectedChapterLabel = useMemo(() => {
    if (!form.chapterId) return "Independent / Not yet assigned";
    const found = chapters.find((ch) => String(ch.id) === form.chapterId);
    return found ? `${found.name} (${found.municipality}, ${found.province})` : "Selected chapter";
  }, [chapters, form.chapterId]);

  const scrollToWizardTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    wizardTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const focusField = (id?: string) => {
    if (!id) return;
    window.setTimeout(() => {
      const el = document.getElementById(id);
      if (el && typeof el.focus === "function") {
        el.focus();
      }
    }, 30);
  };

  const goToStep = (nextStep: 0 | RegistrationStep) => {
    setError("");
    setFieldError(null);
    setStep(nextStep);
    scrollToWizardTop();
  };

  const handleContinue = () => {
    if (step === 0) {
      goToStep(1);
      return;
    }
    const check = validateRegistrationStep(step, form, Boolean(photoFile));
    if (!check.valid) {
      const msg = check.error || "Please complete the required fields before continuing.";
      setError(msg);
      setFieldError(check.focusId ? { field: check.focusId, message: msg } : null);
      toast.error(msg);
      focusField(check.focusId);
      return;
    }
    if (step < 5) {
      goToStep((step + 1) as RegistrationStep);
    }
  };

  const handleBack = () => {
    if (step === 1) {
      goToStep(0);
      return;
    }
    if (step > 1) {
      goToStep((step - 1) as RegistrationStep);
    }
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    if (step < 5) {
      handleContinue();
      return;
    }

    const check = validateRegistrationStep(5, form, Boolean(photoFile));
    if (!check.valid) {
      const msg = check.error || "Please review and accept the required terms.";
      setError(msg);
      setFieldError(check.focusId ? { field: check.focusId, message: msg } : null);
      toast.error(msg);
      focusField(check.focusId);
      return;
    }

    setSubmitting(true);
    setError("");
    setFieldError(null);

    try {
      const payload = {
        ...form,
        programsReceived: normalizeProgramsReceived(form.programsReceived),
        termsVersion: CURRENT_TERMS_VERSION,
        publicDirectoryConsent: isMinor ? false : form.publicDirectoryConsent,
        chapterId: form.chapterId ? Number(form.chapterId) : null,
        sexAssignedAtBirth: form.sexAssignedAtBirth || null,
        emergencyContactName: form.emergencyContactName || null,
        emergencyContactNumber: form.emergencyContactNumber || null,
        emergencyContactAddress: form.emergencyContactAddress || null,
      };

      let res: Response;
      if (photoFile) {
        const formData = new FormData();
        formData.append("payload", JSON.stringify(payload));
        formData.append("photo", photoFile);
        res = await fetch("/api/membership/register", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch("/api/membership/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        const errMsg = data.error || "Registration could not be completed.";
        setError(errMsg);
        toast.error(errMsg);
        return;
      }
      toast.success("Your membership application has been submitted!");
      setConfirmation(data);
    } catch {
      const errMsg = "Network error while submitting registration.";
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmation) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#172E23]/20 bg-white p-8 sm:p-10">
        <div className="flex items-center gap-3 text-[#18382B]">
          <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#738269]">
            Registration Recorded
          </p>
        </div>

        <h2 className="mt-4 text-2xl font-semibold text-[#172E23]">
          Your Application Has Been Submitted!
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#202520]/80">
          Your membership application is pending administrative review. Your official
          Membership ID will be issued once your application is approved. No username or
          password is needed&mdash;you can access your Digital Membership ID anytime using
          email OTP verification after approval.
        </p>

        {confirmation.applicationRef && (
          <div className="mt-6 rounded-2xl border border-[#172E23]/15 bg-[#F5F4EE] p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#828D6C]">
              Application Reference (Pending Review)
            </p>
            <p className="mt-2 font-mono text-2xl font-semibold tracking-wider text-[#172E23]">
              {confirmation.applicationRef}
            </p>
          </div>
        )}

        <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-b border-[#18382B]/15 py-5 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs uppercase tracking-wider text-[#738269]">Registration</dt>
            <dd className="mt-1 font-medium capitalize text-[#18382B]">
              {confirmation.registrationStatus}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-[#738269]">Verification</dt>
            <dd className="mt-1 font-medium capitalize text-[#18382B]">
              {confirmation.verificationStatus.replace("_", " ")}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-[#738269]">Approval</dt>
            <dd className="mt-1 font-medium capitalize text-[#BD9455]">
              {confirmation.approvalStatus}
            </dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-wrap gap-3">
          {confirmation.membershipNumber && (
            <Link
              href={`/membership/digital-id?number=${encodeURIComponent(
                confirmation.membershipNumber
              )}`}
              className={UI.btnPrimary}
            >
              Open Digital Membership ID
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
          <Link href="/" className={UI.btnSecondary}>
            Return to Website
          </Link>
        </div>
      </div>
    );
  }

  if (step === 0) {
    return (
      <div ref={wizardTopRef} className="space-y-4 scroll-mt-20">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#163B2B]">
            Before You Begin
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#172E23] sm:text-3xl">
            Start Your 4-H Journey
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#202520]/75">
            Before completing your membership application, please review the requirements
            and understand how the registration and approval process works.
          </p>
        </div>

        {/* Membership Requirements */}
        <section className="rounded-2xl border border-[#172E23]/12 bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2 text-[#18382B]">
            <ShieldCheck className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold sm:text-base">Membership Requirements</h2>
          </div>
          <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-[#202923]/85 sm:text-sm">
            <li>&bull; Single Filipino youth aged 12&ndash;30 years old</li>
            <li>
              &bull; Voluntary participation in community-based agricultural and youth
              development activities
            </li>
            <li>&bull; Participation in relevant meetings, events, and programs</li>
            <li>&bull; Completion of the required orientation program</li>
          </ul>
          <p className="mt-3 rounded-xl bg-[#F5F4EE] px-3 py-2.5 text-xs leading-relaxed text-[#172E23]">
            <strong>Club Formation Note:</strong> Establishing a new 4-H Club requires at
            least 15 active members. Individual membership applications are accepted at
            any time.
          </p>
        </section>

        {/* Prepare Before Registering */}
        <section className="rounded-2xl border border-[#172E23]/12 bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2 text-[#18382B]">
            <ClipboardList className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold sm:text-base">
              Prepare Before Registering
            </h2>
          </div>
          <ul className="mt-3 grid grid-cols-1 gap-1.5 text-xs text-[#202923]/85 sm:grid-cols-2 sm:text-sm">
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-[#18382B]" aria-hidden="true" />
              <span>Personal information</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-[#18382B]" aria-hidden="true" />
              <span>Contact and address details</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-[#18382B]" aria-hidden="true" />
              <span>4-H membership preferences</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-[#18382B]" aria-hidden="true" />
              <span>Emergency contact information</span>
            </li>
            <li className="flex items-center gap-2 sm:col-span-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-[#18382B]" aria-hidden="true" />
              <span>Clear ID portrait photo</span>
            </li>
          </ul>
        </section>

        {/* Approval & Digital ID Process */}
        <section className="rounded-2xl border border-[#172E23]/12 bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2 text-[#18382B]">
            <CreditCard className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold sm:text-base">
              Approval &amp; Digital ID Process
            </h2>
          </div>
          <ol className="mt-3 space-y-2 text-xs leading-relaxed text-[#202923]/85 sm:text-sm">
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#172E23] text-[11px] font-semibold text-[#DCEB97]">
                1
              </span>
              <span>Submit your membership application.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#172E23] text-[11px] font-semibold text-[#DCEB97]">
                2
              </span>
              <span>Admin reviews your submitted details and checks for duplicates.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#172E23] text-[11px] font-semibold text-[#DCEB97]">
                3
              </span>
              <span>Complete the required orientation.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#172E23] text-[11px] font-semibold text-[#DCEB97]">
                4
              </span>
              <span>Receive your official Membership ID after approval.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#172E23] text-[11px] font-semibold text-[#DCEB97]">
                5
              </span>
              <span>Verify your registered email through OTP to access the Digital ID.</span>
            </li>
          </ol>
          <p className="mt-3 text-[11px] leading-relaxed text-[#738269]">
            Submitting an application does not guarantee approval; official Membership IDs
            are issued only upon administrative approval.
          </p>
        </section>

        <div className="pt-1">
          <button
            type="button"
            onClick={() => goToStep(1)}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#172E23] px-6 text-sm font-semibold text-[#DCEB97] shadow-sm transition-colors hover:bg-[#172E23]/90"
          >
            <span>Get Started</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <p className="mt-3 text-center text-xs leading-relaxed text-[#738269]">
            You can review the{" "}
            <Link
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#18382B] underline"
            >
              Terms of Use
            </Link>{" "}
            and{" "}
            <Link
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#18382B] underline"
            >
              Privacy Policy
            </Link>{" "}
            before starting. Acceptance is requested at the final step.
          </p>
        </div>
      </div>
    );
  }

  const activeStepMeta = STEPS[step - 1]!;
  const progressPercent = (step / STEPS.length) * 100;

  return (
    <div ref={wizardTopRef} className="scroll-mt-20">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-2xl border border-[#172E23]/15 bg-white p-5 sm:p-7"
      >
        {/* Onboarding Progress Stepper */}
        <div className="border-b border-[#172E23]/12 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-full bg-[#172E23] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#DCEB97]">
              Step {step} of 5
            </span>
            <span className="text-xs font-medium text-[#738269]">
              {activeStepMeta.shortLabel}
            </span>
          </div>

          {/* Mobile compact progress bar */}
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F5F4EE] sm:hidden">
            <div
              className="h-full rounded-full bg-[#172E23] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Desktop horizontal stepper */}
          <ol
            aria-label="Registration steps"
            className="mt-4 hidden grid-cols-5 gap-2 sm:grid"
          >
            {STEPS.map((s) => {
              const isCompleted = s.step < step;
              const isCurrent = s.step === step;
              return (
                <li key={s.step} className="min-w-0">
                  <button
                    type="button"
                    disabled={!isCompleted}
                    onClick={() => isCompleted && goToStep(s.step)}
                    className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                      isCurrent
                        ? "border-[#172E23] bg-[#172E23] text-white"
                        : isCompleted
                          ? "border-[#172E23]/20 bg-[#F5F4EE] text-[#172E23] hover:bg-[#DCEB97]/45"
                          : "border-[#172E23]/10 bg-white text-[#828D6C] opacity-75"
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        isCurrent
                          ? "bg-[#DCEB97] text-[#172E23]"
                          : isCompleted
                            ? "bg-[#172E23] text-[#DCEB97]"
                            : "bg-[#F5F4EE] text-[#828D6C]"
                      }`}
                    >
                      {isCompleted ? <Check className="h-3 w-3" aria-hidden="true" /> : s.step}
                    </span>
                    <span className="truncate text-xs font-semibold">{s.shortLabel}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          <h2 className="mt-5 text-xl font-semibold text-[#172E23] sm:text-2xl">
            {activeStepMeta.title}
          </h2>
          <p className="mt-1 text-sm text-[#202520]/75">{activeStepMeta.subtitle}</p>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-700/30 bg-red-50 p-4 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        <input
          type="text"
          name="website"
          value={form.website}
          onChange={(e) => setForm({ ...form, website: e.target.value })}
          tabIndex={-1}
          autoComplete="off"
          className="hidden"
          aria-hidden="true"
        />

        {/* STEP 1: PERSONAL INFORMATION */}
        <div className={step === 1 ? "mt-6 block space-y-5" : "hidden"}>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="firstName" className="block text-sm font-medium text-[#18382B]">
                First Name <span className="text-red-700">*</span>
              </label>
              <input
                id="firstName"
                type="text"
                required
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                placeholder="e.g., Maria Clara"
                className={`mt-1.5 ${UI.input}`}
              />
            </div>

            <div>
              <label htmlFor="middleName" className="block text-sm font-medium text-[#18382B]">
                Middle Name
              </label>
              <input
                id="middleName"
                type="text"
                value={form.middleName}
                onChange={(e) => setForm({ ...form, middleName: e.target.value })}
                placeholder="Optional"
                className={`mt-1.5 ${UI.input}`}
              />
            </div>

            <div>
              <label htmlFor="lastName" className="block text-sm font-medium text-[#18382B]">
                Last Name <span className="text-red-700">*</span>
              </label>
              <input
                id="lastName"
                type="text"
                required
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                placeholder="e.g., Santos"
                className={`mt-1.5 ${UI.input}`}
              />
            </div>

            <div>
              <label htmlFor="birthDate" className="block text-sm font-medium text-[#18382B]">
                Date of Birth <span className="text-red-700">*</span>
              </label>
              <input
                id="birthDate"
                type="date"
                required
                value={form.birthDate}
                onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                className={`mt-1.5 ${UI.input}`}
              />
              {isOutOfAgeRange && (
                <p className="mt-1.5 text-xs font-medium text-red-700">
                  4-H Club membership is open to Filipino youth aged 12 to 30 years old.
                </p>
              )}
              {isMinor && (
                <p className="mt-1.5 text-xs font-medium text-[#163B2B]">
                  Applicant is aged {computedAge} (minor). Parental or guardian consent is
                  required below.
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="sexAssignedAtBirth"
                className="block text-sm font-medium text-[#18382B]"
              >
                Sex Assigned at Birth
              </label>
              <CustomSelect
                id="sexAssignedAtBirth"
                aria-label="Sex Assigned at Birth"
                value={form.sexAssignedAtBirth}
                onValueChange={(val) => setForm({ ...form, sexAssignedAtBirth: val })}
                options={[
                  { value: "", label: "Optional — Select an option" },
                  ...SEX_ASSIGNED_AT_BIRTH_OPTIONS.map((opt) => ({
                    value: opt,
                    label: opt,
                  })),
                ]}
                className="mt-1.5 w-full sm:w-80"
              />
            </div>
          </div>

          {isMinor && (
            <div className="rounded-2xl border border-[#172E23]/20 bg-[#F5F4EE] p-5">
              <h3 className="text-base font-semibold text-[#18382B]">
                Parental / Guardian Consent (Required for Ages 12&ndash;17)
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#202520]/75">
                Personal information of minor applicants is protected under applicable
                Philippine Data Privacy rules and is never publicly displayed.
              </p>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="guardianName"
                    className="block text-sm font-medium text-[#18382B]"
                  >
                    Parent / Guardian Full Name <span className="text-red-700">*</span>
                  </label>
                  <input
                    id="guardianName"
                    type="text"
                    required={isMinor}
                    value={form.guardianName}
                    onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                    placeholder="Full name of parent or legal guardian"
                    className={`mt-1.5 ${UI.input}`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="guardianContact"
                    className="block text-sm font-medium text-[#18382B]"
                  >
                    Parent / Guardian Contact Number
                  </label>
                  <input
                    id="guardianContact"
                    type="tel"
                    value={form.guardianContact}
                    onChange={(e) => setForm({ ...form, guardianContact: e.target.value })}
                    placeholder="Optional"
                    className={`mt-1.5 ${UI.input}`}
                  />
                </div>
              </div>
              <label className="mt-4 flex items-start gap-3 text-sm text-[#202520]">
                <input
                  id="guardianConsent"
                  type="checkbox"
                  required={isMinor}
                  checked={form.guardianConsent}
                  onChange={(e) =>
                    setForm({ ...form, guardianConsent: e.target.checked })
                  }
                  className="mt-1 h-4 w-4 accent-[#172E23]"
                />
                <span>
                  I confirm that my parent or legal guardian has reviewed and consented to
                  my application and participation in 4-H Club Calapan City Federation
                  activities. <span className="text-red-700">*</span>
                </span>
              </label>
            </div>
          )}
        </div>

        {/* STEP 2: CONTACT & ADDRESS */}
        <div className={step === 2 ? "mt-6 block space-y-5" : "hidden"}>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-[#18382B]">
                Email Address <span className="text-red-700">*</span>
              </label>
              <input
                id="email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                className={`mt-1.5 ${UI.input}`}
              />
            </div>

            <div>
              <label htmlFor="contactNumber" className="block text-sm font-medium text-[#18382B]">
                Contact Number <span className="text-red-700">*</span>
              </label>
              <input
                id="contactNumber"
                type="tel"
                required
                value={form.contactNumber}
                onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
                placeholder="+63 9XX XXX XXXX"
                className={`mt-1.5 ${UI.input}`}
              />
            </div>
          </div>

          <PsgcAddressSelector
            idPrefix="reg"
            defaultToCalapan
            value={{
              province: form.province,
              municipality: form.municipality,
              barangay: form.barangay,
              provinceCode: form.provinceCode,
              cityCode: form.cityCode,
              barangayCode: form.barangayCode,
              addressDetails: form.addressDetails,
              manualAddressFallback: form.manualAddressFallback,
            }}
            onChange={(next) =>
              setForm((prev) => ({
                ...prev,
                province: next.province,
                municipality: next.municipality,
                barangay: next.barangay,
                provinceCode: next.provinceCode || "",
                cityCode: next.cityCode || "",
                barangayCode: next.barangayCode || "",
                addressDetails: next.addressDetails || "",
                manualAddressFallback: Boolean(next.manualAddressFallback),
              }))
            }
          />
        </div>

        {/* STEP 3: 4-H MEMBERSHIP */}
        <div className={step === 3 ? "mt-6 block space-y-5" : "hidden"}>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="chapterId" className="block text-sm font-medium text-[#18382B]">
                Preferred Chapter
              </label>
              <CustomSelect
                id="chapterId"
                aria-label="Preferred Chapter"
                searchable
                value={form.chapterId}
                onValueChange={(val) => setForm({ ...form, chapterId: val })}
                options={[
                  { value: "", label: "Independent / Not yet assigned" },
                  ...chapters.map((ch) => ({
                    value: String(ch.id),
                    label: `${ch.name} (${ch.municipality}, ${ch.province})`,
                  })),
                ]}
                className="mt-1.5 w-full"
              />
            </div>

            <div>
              <label
                htmlFor="chapterAffiliationText"
                className="block text-sm font-medium text-[#18382B]"
              >
                Other / School Club Name
              </label>
              <input
                id="chapterAffiliationText"
                type="text"
                value={form.chapterAffiliationText}
                onChange={(e) => setForm({ ...form, chapterAffiliationText: e.target.value })}
                placeholder="Optional"
                className={`mt-1.5 ${UI.input}`}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="interestArea" className="block text-sm font-medium text-[#18382B]">
                Primary Interest Area <span className="text-red-700">*</span>
              </label>
              <CustomSelect
                id="interestArea"
                aria-label="Primary Interest Area"
                required
                value={form.interestArea}
                onValueChange={(val) => setForm({ ...form, interestArea: val })}
                options={INTEREST_AREAS.map((area) => ({ value: area, label: area }))}
                className="mt-1.5 w-full"
              />
            </div>
          </div>

          {/* 4-H / DA Programs or Benefits Received */}
          <div className="rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/55 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#18382B]">
                4-H / DA Programs or Benefits Received
              </h3>
              <span className="text-[11px] font-medium text-[#738269]">Optional</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#202520]/75">
              List any programs, assistance, training, or benefits you have received from
              4-H Club or the Department of Agriculture (DA). Leave blank if none.
            </p>

            <div className="mt-3 space-y-2.5">
              {form.programsReceived.map((entry, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    id={`program-entry-${idx}`}
                    type="text"
                    maxLength={MAX_PROGRAM_ENTRY_LENGTH}
                    value={entry}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        programsReceived: prev.programsReceived.map((item, i) =>
                          i === idx ? nextVal : item
                        ),
                      }));
                    }}
                    placeholder={`Program or benefit ${idx + 1} (e.g., Seed Distribution, Youth Agri Training)`}
                    aria-label={`Program or benefit ${idx + 1}`}
                    className={`min-w-0 flex-1 ${UI.input}`}
                  />
                  {(form.programsReceived.length > 1 || entry.trim().length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setForm((prev) => {
                          if (prev.programsReceived.length <= 1) {
                            return { ...prev, programsReceived: [""] };
                          }
                          return {
                            ...prev,
                            programsReceived: prev.programsReceived.filter(
                              (_, i) => i !== idx
                            ),
                          };
                        });
                      }}
                      aria-label={`Remove program ${idx + 1}`}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#172E23]/15 bg-white text-[#738269] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {form.programsReceived.length < MAX_PROGRAM_ENTRIES && (
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    programsReceived: [...prev.programsReceived, ""],
                  }))
                }
                className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#172E23]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#172E23] transition-colors hover:bg-[#DCEB97]/40"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Another Program
              </button>
            )}
          </div>

          {/* Agricultural Registry Status */}
          <div className="space-y-4 rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/55 p-4 sm:p-5">
            <div>
              <h3 className="text-sm font-semibold text-[#18382B]">
                Agricultural Registry Status
              </h3>
              <p className="mt-0.5 text-xs text-[#738269]">
                Indicate your current registration status. No registry numbers or
                documents are needed.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[#172E23]/12 bg-white p-3.5">
                <p className="text-sm font-medium text-[#18382B]">
                  1. RSBSA Registered? <span className="text-red-700">*</span>
                </p>
                <p className="mt-0.5 text-[11px] text-[#738269]">
                  Registry System for Basic Sectors in Agriculture
                </p>
                <div
                  role="radiogroup"
                  aria-label="RSBSA Registered"
                  className="mt-2.5 grid grid-cols-2 gap-2"
                >
                  <button
                    id="rsbsaRegistered-yes"
                    type="button"
                    role="radio"
                    aria-checked={form.rsbsaRegistered === true}
                    onClick={() =>
                      setForm((prev) => ({ ...prev, rsbsaRegistered: true }))
                    }
                    className={`h-9 rounded-full border text-xs font-semibold transition-colors ${
                      form.rsbsaRegistered === true
                        ? "border-[#172E23] bg-[#172E23] text-[#DCEB97]"
                        : "border-[#172E23]/20 bg-[#F5F4EE]/60 text-[#172E23] hover:bg-[#F5F4EE]"
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    id="rsbsaRegistered-no"
                    type="button"
                    role="radio"
                    aria-checked={form.rsbsaRegistered === false}
                    onClick={() =>
                      setForm((prev) => ({ ...prev, rsbsaRegistered: false }))
                    }
                    className={`h-9 rounded-full border text-xs font-semibold transition-colors ${
                      form.rsbsaRegistered === false
                        ? "border-[#172E23] bg-[#172E23] text-[#DCEB97]"
                        : "border-[#172E23]/20 bg-[#F5F4EE]/60 text-[#172E23] hover:bg-[#F5F4EE]"
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#172E23]/12 bg-white p-3.5">
                <p className="text-sm font-medium text-[#18382B]">
                  2. NCFRS Registered? <span className="text-red-700">*</span>
                </p>
                <p className="mt-0.5 text-[11px] text-[#738269]">
                  National Coconut Farmers Registry System
                </p>
                <div
                  role="radiogroup"
                  aria-label="NCFRS Registered"
                  className="mt-2.5 grid grid-cols-2 gap-2"
                >
                  <button
                    id="ncfrsRegistered-yes"
                    type="button"
                    role="radio"
                    aria-checked={form.ncfrsRegistered === true}
                    onClick={() =>
                      setForm((prev) => ({ ...prev, ncfrsRegistered: true }))
                    }
                    className={`h-9 rounded-full border text-xs font-semibold transition-colors ${
                      form.ncfrsRegistered === true
                        ? "border-[#172E23] bg-[#172E23] text-[#DCEB97]"
                        : "border-[#172E23]/20 bg-[#F5F4EE]/60 text-[#172E23] hover:bg-[#F5F4EE]"
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    id="ncfrsRegistered-no"
                    type="button"
                    role="radio"
                    aria-checked={form.ncfrsRegistered === false}
                    onClick={() =>
                      setForm((prev) => ({ ...prev, ncfrsRegistered: false }))
                    }
                    className={`h-9 rounded-full border text-xs font-semibold transition-colors ${
                      form.ncfrsRegistered === false
                        ? "border-[#172E23] bg-[#172E23] text-[#DCEB97]"
                        : "border-[#172E23]/20 bg-[#F5F4EE]/60 text-[#172E23] hover:bg-[#F5F4EE]"
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* STEP 4: EMERGENCY CONTACT & ID PHOTO */}
        <div className={step === 4 ? "mt-6 block space-y-6" : "hidden"}>
          <div>
            <h3 className="text-sm font-semibold text-[#18382B]">
              Emergency Contact <span className="text-xs font-normal text-[#738269]">(Required for Official ID)</span>
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="emergencyContactName"
                  className="block text-sm font-medium text-[#18382B]"
                >
                  Emergency Contact Full Name <span className="text-red-700">*</span>
                </label>
                <input
                  id="emergencyContactName"
                  type="text"
                  required
                  value={form.emergencyContactName}
                  onChange={(e) =>
                    setForm({ ...form, emergencyContactName: e.target.value })
                  }
                  placeholder="Full name of emergency contact"
                  className={`mt-1.5 ${UI.input}`}
                />
              </div>

              <div>
                <label
                  htmlFor="emergencyContactNumber"
                  className="block text-sm font-medium text-[#18382B]"
                >
                  Emergency Contact Number <span className="text-red-700">*</span>
                </label>
                <input
                  id="emergencyContactNumber"
                  type="tel"
                  required
                  value={form.emergencyContactNumber}
                  onChange={(e) =>
                    setForm({ ...form, emergencyContactNumber: e.target.value })
                  }
                  placeholder="+63 9XX XXX XXXX"
                  className={`mt-1.5 ${UI.input}`}
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="emergencyContactAddress"
                  className="block text-sm font-medium text-[#18382B]"
                >
                  Emergency Contact Address <span className="text-red-700">*</span>
                </label>
                <input
                  id="emergencyContactAddress"
                  type="text"
                  required
                  value={form.emergencyContactAddress}
                  onChange={(e) =>
                    setForm({ ...form, emergencyContactAddress: e.target.value })
                  }
                  placeholder="House No., Street, Barangay, City/Municipality"
                  className={`mt-1.5 ${UI.input}`}
                />
              </div>
            </div>
          </div>

          <div
            id="step4-photo-upload"
            tabIndex={-1}
            className="border-t border-[#172E23]/10 pt-5 focus:outline-none"
          >
            <h3 className="mb-3 text-sm font-semibold text-[#18382B]">
              ID Photo (Optional)
            </h3>
            <MemberIdPhotoUploader
              mode="deferred"
              photoAspectRatio={photoAspectRatio}
              placeholderUrl="/images/profile-placeholder.jpg"
              onPhotoReady={setPhotoFile}
              label="ID Photo (Optional)"
              helperText="Optional. You may upload a clear portrait photo now (JPEG, PNG, or WebP, max 5 MB) or upload one later after approval through Digital Membership ID retrieval. Uploaded photos remain private and require admin review."
            />
          </div>
        </div>

        {/* STEP 5: REVIEW & CONSENT */}
        <div className={step === 5 ? "mt-6 block space-y-6" : "hidden"}>
          {/* Read-only Summary Cards */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
                  Personal Information
                </h3>
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/15 bg-white px-3 py-1 text-xs font-semibold text-[#172E23] hover:bg-[#DCEB97]/40"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  Edit
                </button>
              </div>
              <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-[#738269]">Full Name</dt>
                  <dd className="font-medium text-[#172E23]">
                    {[form.firstName, form.middleName, form.lastName]
                      .filter(Boolean)
                      .join(" ")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#738269]">Date of Birth</dt>
                  <dd className="font-medium text-[#172E23]">
                    {form.birthDate || "—"}
                    {computedAge !== null ? ` (${computedAge} yrs)` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#738269]">Sex Assigned at Birth</dt>
                  <dd className="font-medium text-[#172E23]">
                    {form.sexAssignedAtBirth || "Not specified"}
                  </dd>
                </div>
                {isMinor && (
                  <div className="sm:col-span-3">
                    <dt className="text-xs text-[#738269]">Parent / Guardian</dt>
                    <dd className="font-medium text-[#172E23]">
                      {form.guardianName}
                      {form.guardianContact ? ` (${form.guardianContact})` : ""}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
                  Contact &amp; Address
                </h3>
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/15 bg-white px-3 py-1 text-xs font-semibold text-[#172E23] hover:bg-[#DCEB97]/40"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  Edit
                </button>
              </div>
              <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-[#738269]">Email Address</dt>
                  <dd className="font-medium text-[#172E23]">{form.email}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#738269]">Contact Number</dt>
                  <dd className="font-medium text-[#172E23]">{form.contactNumber}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-[#738269]">Residential Address</dt>
                  <dd className="font-medium text-[#172E23]">
                    {[
                      form.addressDetails,
                      form.barangay ? `Brgy. ${form.barangay}` : "",
                      form.municipality,
                      form.province,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
                  4-H Membership
                </h3>
                <button
                  type="button"
                  onClick={() => goToStep(3)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/15 bg-white px-3 py-1 text-xs font-semibold text-[#172E23] hover:bg-[#DCEB97]/40"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  Edit
                </button>
              </div>
              <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-[#738269]">Preferred Chapter</dt>
                  <dd className="font-medium text-[#172E23]">{selectedChapterLabel}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#738269]">Other / School Club</dt>
                  <dd className="font-medium text-[#172E23]">
                    {form.chapterAffiliationText || "None"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-[#738269]">Primary Interest Area</dt>
                  <dd className="font-medium text-[#172E23]">{form.interestArea}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-[#738269]">
                    Programs or Benefits Received
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#172E23]">
                    {normalizeProgramsReceived(form.programsReceived).length > 0 ? (
                      <ul className="list-disc space-y-0.5 pl-4 text-xs sm:text-sm">
                        {normalizeProgramsReceived(form.programsReceived).map(
                          (prog, i) => (
                            <li key={i}>{prog}</li>
                          )
                        )}
                      </ul>
                    ) : (
                      <span className="text-[#738269]">None provided</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#738269]">RSBSA Registration Status</dt>
                  <dd className="font-medium text-[#172E23]">
                    {form.rsbsaRegistered === true
                      ? "Yes"
                      : form.rsbsaRegistered === false
                        ? "No"
                        : "Not provided"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#738269]">NCFRS Registration Status</dt>
                  <dd className="font-medium text-[#172E23]">
                    {form.ncfrsRegistered === true
                      ? "Yes"
                      : form.ncfrsRegistered === false
                        ? "No"
                        : "Not provided"}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
                    Emergency Contact
                  </h3>
                  <button
                    type="button"
                    onClick={() => goToStep(4)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/15 bg-white px-3 py-1 text-xs font-semibold text-[#172E23] hover:bg-[#DCEB97]/40"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Edit
                  </button>
                </div>
                <p className="mt-2.5 text-sm text-[#172E23]">
                  {form.emergencyContactName || form.emergencyContactNumber
                    ? `${form.emergencyContactName || "Not provided"}${
                        form.emergencyContactNumber
                          ? ` · ${form.emergencyContactNumber}`
                          : ""
                      }`
                    : "Not provided"}
                </p>
                {form.emergencyContactAddress && (
                  <p className="mt-1 text-xs text-[#738269]">
                    {form.emergencyContactAddress}
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
                    ID Photo
                  </h3>
                  <button
                    type="button"
                    onClick={() => goToStep(4)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/15 bg-white px-3 py-1 text-xs font-semibold text-[#172E23] hover:bg-[#DCEB97]/40"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Edit
                  </button>
                </div>
                {photoPreviewUrl ? (
                  <div className="mt-2.5 flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoPreviewUrl}
                      alt="Uploaded ID photo preview"
                      style={{ aspectRatio: String(photoAspectRatio) }}
                      className="w-14 rounded-lg border border-[#172E23]/20 object-cover"
                    />
                    <span className="text-xs font-medium text-[#172E23]">
                      Photo ready for private admin review
                    </span>
                  </div>
                ) : (
                  <p className="mt-2.5 text-sm text-[#738269]">Not uploaded</p>
                )}
              </div>
            </div>
          </div>

          {/* Membership Terms & Privacy Notice Summary */}
          <div className="space-y-4 rounded-2xl border border-[#172E23]/15 bg-[#F5F4EE] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#172E23]/10 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#18382B]">
                  Membership Terms &amp; Privacy Notice
                </h3>
                <p className="mt-0.5 text-xs text-[#738269]">
                  Version {CURRENT_TERMS_VERSION}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActivePolicyModal("terms")}
                  className="inline-flex items-center rounded-full border border-[#172E23]/20 bg-white px-3 py-1 text-xs font-semibold text-[#18382B] transition-colors hover:bg-[#DCEB97]/40"
                >
                  View Terms of Use
                </button>
                <button
                  type="button"
                  onClick={() => setActivePolicyModal("privacy")}
                  className="inline-flex items-center rounded-full border border-[#172E23]/20 bg-white px-3 py-1 text-xs font-semibold text-[#18382B] transition-colors hover:bg-[#DCEB97]/40"
                >
                  View Privacy Policy
                </button>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#202520]/85">
              Membership is open to single Filipino youth aged 12&ndash;30 who agree to
              uphold 4-H responsibilities and attend orientation. Submitted data is used
              solely for membership review, ID issuance, and email OTP verification.
              Private contact details, birthdates, addresses, emergency contacts, and ID
              photos are never published publicly.
            </p>

            {/* Required Agreements */}
            <div className="space-y-3 border-t border-[#172E23]/10 pt-3">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#172E23]">
                Required Agreements
              </p>

              <div
                className={`rounded-xl border p-3.5 transition-colors ${
                  fieldError?.field === "eligibilityConfirmed"
                    ? "border-red-600/50 bg-red-50/70"
                    : "border-[#172E23]/12 bg-white"
                }`}
              >
                <label
                  htmlFor="eligibilityConfirmed"
                  className="flex cursor-pointer items-start gap-3 text-sm text-[#202520]"
                >
                  <input
                    id="eligibilityConfirmed"
                    type="checkbox"
                    required
                    aria-invalid={fieldError?.field === "eligibilityConfirmed"}
                    aria-describedby={
                      fieldError?.field === "eligibilityConfirmed"
                        ? "eligibilityConfirmed-error"
                        : undefined
                    }
                    checked={form.eligibilityConfirmed}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setForm((prev) => ({ ...prev, eligibilityConfirmed: checked }));
                      if (checked && fieldError?.field === "eligibilityConfirmed") {
                        setFieldError(null);
                        setError("");
                      }
                    }}
                    className="mt-1 h-4 w-4 shrink-0 accent-[#172E23]"
                  />
                  <span>
                    I confirm that I am a single Filipino youth aged 12&ndash;30, joining
                    voluntarily to participate in community-based agricultural projects,
                    meetings, events, programs, and the required orientation program.{" "}
                    <span className="text-red-700">*</span>
                  </span>
                </label>
                {fieldError?.field === "eligibilityConfirmed" && (
                  <p
                    id="eligibilityConfirmed-error"
                    role="alert"
                    className="mt-2 pl-7 text-xs font-medium text-red-700"
                  >
                    {fieldError.message}
                  </p>
                )}
              </div>

              <div
                className={`rounded-xl border p-3.5 transition-colors ${
                  fieldError?.field === "privacyConsent"
                    ? "border-red-600/50 bg-red-50/70"
                    : "border-[#172E23]/12 bg-white"
                }`}
              >
                <label
                  htmlFor="privacyConsent"
                  className="flex cursor-pointer items-start gap-3 text-sm text-[#202520]"
                >
                  <input
                    id="privacyConsent"
                    type="checkbox"
                    required
                    aria-invalid={fieldError?.field === "privacyConsent"}
                    aria-describedby={
                      fieldError?.field === "privacyConsent"
                        ? "privacyConsent-error"
                        : undefined
                    }
                    checked={form.privacyConsent}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setForm((prev) => ({ ...prev, privacyConsent: checked }));
                      if (checked && fieldError?.field === "privacyConsent") {
                        setFieldError(null);
                        setError("");
                      }
                    }}
                    className="mt-1 h-4 w-4 shrink-0 accent-[#172E23]"
                  />
                  <span>
                    I have read and agree to the{" "}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setActivePolicyModal("terms");
                      }}
                      className="font-semibold text-[#18382B] underline hover:text-[#172E23]"
                    >
                      Terms of Use
                    </button>{" "}
                    and acknowledge the{" "}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setActivePolicyModal("privacy");
                      }}
                      className="font-semibold text-[#18382B] underline hover:text-[#172E23]"
                    >
                      Privacy Policy
                    </button>{" "}
                    <span className="text-xs text-[#738269]">({CURRENT_TERMS_VERSION})</span>.{" "}
                    <span className="text-red-700">*</span>
                  </span>
                </label>
                {fieldError?.field === "privacyConsent" && (
                  <p
                    id="privacyConsent-error"
                    role="alert"
                    className="mt-2 pl-7 text-xs font-medium text-red-700"
                  >
                    {fieldError.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Optional Agreement — Public Directory Consent */}
          <div className="rounded-2xl border border-[#172E23]/15 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
              Optional Agreement &middot; Public Directory Consent
            </p>
            {isMinor ? (
              <p className="mt-2 text-xs leading-relaxed text-[#202520]/80">
                Applicants under 18 years old remain completely unlisted in the public 4-H
                Member Directory for privacy protection. Once you turn 18, you may opt in
                via Digital Membership ID email OTP verification.
              </p>
            ) : (
              <label
                htmlFor="publicDirectoryConsent"
                className="mt-2.5 flex cursor-pointer items-start gap-3 text-sm text-[#202520]"
              >
                <input
                  id="publicDirectoryConsent"
                  type="checkbox"
                  checked={form.publicDirectoryConsent}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForm((prev) => ({ ...prev, publicDirectoryConsent: checked }));
                  }}
                  className="mt-1 h-4 w-4 shrink-0 accent-[#172E23]"
                />
                <span>
                  {PUBLIC_DIRECTORY_CONSENT_TEXT}
                  <span className="mt-1 block text-xs text-[#738269]">
                    Optional &middot; Not required for membership approval. Your application
                    remains private until approved, and private contact details, addresses,
                    birthdates, and ID photos are never listed.
                  </span>
                </span>
              </label>
            )}
          </div>
        </div>

        {/* Wizard Navigation Footer */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#172E23]/12 pt-5">
          <div>
            <button
              type="button"
              disabled={submitting}
              onClick={handleBack}
              className={UI.btnSecondary}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {step === 1 ? "Back to Welcome" : "Back"}
            </button>
          </div>

          <div className="flex items-center gap-3">
            {step < 5 ? (
              <button
                key="wizard-continue-btn"
                type="button"
                onClick={handleContinue}
                className={UI.btnPrimary}
              >
                Continue
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                key="wizard-submit-btn"
                type="submit"
                disabled={submitting}
                className={UI.btnPrimary}
              >
                {submitting ? "Submitting Registration..." : "Submit Registration"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </form>

      <PolicyModal
        policy={activePolicyModal}
        onClose={() => setActivePolicyModal(null)}
        settings={resolvedPolicySettings}
      />
    </div>
  );
}
