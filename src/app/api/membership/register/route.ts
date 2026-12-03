import { NextResponse } from "next/server";
import { membershipRegistrationSchema } from "@/lib/validation";
import { resolveAndValidatePsgcAddress } from "@/lib/psgc";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { recordAuditLog } from "@/lib/audit";
import { DailyMembershipLimitError } from "@/lib/membership-number";
import {
  ExactDuplicateError,
  registerMemberWithDuplicateCheck,
} from "@/lib/member-registration";
import {
  deletePrivateStorageObject,
  uploadMemberProfilePhoto,
} from "@/lib/supabase-storage";

async function parseRegistrationPayload(request: Request): Promise<{
  rawBody: Record<string, unknown>;
  photoFile: File | null;
}> {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const rawJson = formData.get("payload");
    const parsedJson =
      typeof rawJson === "string"
        ? (JSON.parse(rawJson) as Record<string, unknown>)
        : {};
    const photo = formData.get("photo");
    return {
      rawBody: parsedJson,
      photoFile: photo instanceof File && photo.size > 0 ? photo : null,
    };
  }

  const body = (await request.json()) as Record<string, unknown>;
  return { rawBody: body, photoFile: null };
}

export async function POST(request: Request) {
  let uploadedPhotoKey: string | null = null;

  try {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(`register:${ip}`, 8, 1000 * 60 * 15);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please wait 15 minutes and try again." },
        { status: 429 }
      );
    }

    const { rawBody, photoFile } = await parseRegistrationPayload(request);
    const parsed = membershipRegistrationSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please check your registration details." },
        { status: 400 }
      );
    }

    if (parsed.data.website) {
      return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
    }

    const addressCheck = await resolveAndValidatePsgcAddress(parsed.data);
    if (!addressCheck.ok) {
      return NextResponse.json({ error: addressCheck.error }, { status: 400 });
    }

    if (!photoFile) {
      return NextResponse.json(
        { error: "A valid ID photo is required to submit your membership application." },
        { status: 400 }
      );
    }

    if (photoFile) {
      try {
        const uploaded = await uploadMemberProfilePhoto(photoFile);
        uploadedPhotoKey = uploaded.key;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg === "FILE_TOO_LARGE") {
          return NextResponse.json(
            { error: "Profile photo exceeds the 5 MB limit." },
            { status: 400 }
          );
        }
        if (msg === "UNSUPPORTED_TYPE") {
          return NextResponse.json(
            { error: "Profile photo must be a valid JPEG, PNG, or WebP image." },
            { status: 400 }
          );
        }
        if (msg === "STORAGE_NOT_CONFIGURED") {
          return NextResponse.json(
            { error: "Photo storage is not configured on this server." },
            { status: 503 }
          );
        }
        return NextResponse.json(
          { error: "Failed to upload profile photo." },
          { status: 500 }
        );
      }
    }

    const { member, flagged } = await registerMemberWithDuplicateCheck({
      fullName: parsed.data.fullName,
      firstName: parsed.data.firstName ?? null,
      middleName: parsed.data.middleName ?? null,
      lastName: parsed.data.lastName ?? null,
      email: parsed.data.email,
      contactNumber: parsed.data.contactNumber,
      province: addressCheck.province,
      municipality: addressCheck.municipality,
      barangay: addressCheck.barangay,
      chapterId: parsed.data.chapterId ?? null,
      chapterAffiliationText: parsed.data.chapterAffiliationText,
      birthDate: parsed.data.birthDate,
      sexAssignedAtBirth: parsed.data.sexAssignedAtBirth ?? null,
      interestArea: parsed.data.interestArea,
      eligibilityConfirmed: parsed.data.eligibilityConfirmed,
      guardianName: parsed.data.guardianName ?? null,
      guardianContact: parsed.data.guardianContact ?? null,
      guardianConsent: parsed.data.guardianConsent ?? false,
      emergencyContactName: parsed.data.emergencyContactName ?? null,
      emergencyContactNumber: parsed.data.emergencyContactNumber ?? null,
      emergencyContactAddress: parsed.data.emergencyContactAddress ?? null,
      profileImageKey: uploadedPhotoKey,
      publicDirectoryConsent: parsed.data.publicDirectoryConsent ?? false,
      termsVersion: parsed.data.termsVersion ?? null,
    });

    const applicationRef = `APP-${String(member.id).padStart(6, "0")}`;

    await recordAuditLog({
      actorType: "member",
      actorId: applicationRef,
      action: flagged ? "membership.flagged_duplicate" : "membership.registered",
      entityType: "member",
      entityId: member.id,
      details: {
        province: member.province,
        municipality: member.municipality,
        flagged,
        hasPhoto: Boolean(uploadedPhotoKey),
      },
      ipAddress: ip,
    });

    return NextResponse.json(
      {
        applicationRef,
        membershipNumber: null,
        fullName: member.fullName,
        registrationStatus: member.registrationStatus,
        verificationStatus: member.verificationStatus,
        approvalStatus: member.approvalStatus,
        flaggedForReview: flagged,
      },
      { status: 201 }
    );
  } catch (err) {
    if (uploadedPhotoKey) {
      await deletePrivateStorageObject(uploadedPhotoKey);
    }
    if (err instanceof ExactDuplicateError) {
      return NextResponse.json(
        {
          error:
            "We could not complete a new registration with these details. If you have already registered, please use Digital ID lookup to verify your membership.",
        },
        { status: 409 }
      );
    }
    if (err instanceof DailyMembershipLimitError) {
      return NextResponse.json(
        {
          error:
            "Daily membership registration capacity has been reached. Please try again tomorrow.",
        },
        { status: 429 }
      );
    }
    console.error("Membership registration error:", err);
    return NextResponse.json(
      { error: "An unexpected error occurred during registration." },
      { status: 500 }
    );
  }
}
