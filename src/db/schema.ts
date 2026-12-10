import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  doublePrecision,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { IdTemplateConfig } from "@/lib/id-template";

export interface FarmOffering {
  name: string;
  category: string;
  seasonality?: string;
  notes?: string;
}

export const adminUsers = pgTable(
  "admin_users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull().unique(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull().default("staff"), // super_admin | admin | staff
    isActive: boolean("is_active").notNull().default(true),
    avatarImageKey: text("avatar_image_key"),
    avatarUpdatedAt: timestamp("avatar_updated_at", { withTimezone: true }),
    tokenVersion: integer("token_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("admin_users_email_idx").on(table.email)]
);

export const chapters = pgTable(
  "chapters",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    province: text("province").notNull(),
    municipality: text("municipality").notNull(),
    barangay: text("barangay"),
    description: text("description").notNull(),
    coordinatorName: text("coordinator_name"),
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    status: text("status").notNull().default("active"), // active | inactive
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("chapters_province_idx").on(table.province),
    index("chapters_status_idx").on(table.status),
  ]
);

export const members = pgTable(
  "members",
  {
    id: serial("id").primaryKey(),
    membershipNumber: text("membership_number").unique(),
    fullName: text("full_name").notNull(),
    firstName: text("first_name"),
    middleName: text("middle_name"),
    lastName: text("last_name"),
    email: text("email").notNull(),
    contactNumber: text("contact_number").notNull(),
    province: text("province").notNull(),
    municipality: text("municipality").notNull(),
    barangay: text("barangay").notNull(),
    chapterId: integer("chapter_id").references(() => chapters.id, {
      onDelete: "set null",
    }),
    chapterAffiliationText: text("chapter_affiliation_text"),
    birthDate: text("birth_date").notNull(),
    sexAssignedAtBirth: text("sex_assigned_at_birth"),
    interestArea: text("interest_area").notNull(),
    programsReceived: jsonb("programs_received").$type<string[]>().notNull().default([]),
    rsbsaRegistered: boolean("rsbsa_registered"),
    ncfrsRegistered: boolean("ncfrs_registered"),
    eligibilityConfirmed: boolean("eligibility_confirmed").notNull().default(false),
    guardianName: text("guardian_name"),
    guardianContact: text("guardian_contact"),
    guardianConsent: boolean("guardian_consent").notNull().default(false),
    emergencyContactName: text("emergency_contact_name"),
    emergencyContactNumber: text("emergency_contact_number"),
    emergencyContactAddress: text("emergency_contact_address"),
    orientationStatus: text("orientation_status").notNull().default("pending"), // pending | attended
    privacyConsent: boolean("privacy_consent").notNull().default(false),
    privacyConsentAt: timestamp("privacy_consent_at", { withTimezone: true }).notNull().defaultNow(),
    termsVersion: text("terms_version"),
    registrationStatus: text("registration_status").notNull().default("submitted"), // submitted | under_review | archived
    verificationStatus: text("verification_status").notNull().default("unverified"), // unverified | email_verified
    approvalStatus: text("approval_status").notNull().default("pending"), // pending | approved | declined
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvedByAdminId: integer("approved_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    isRevoked: boolean("is_revoked").notNull().default(false),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revocationReason: text("revocation_reason"),
    revokedByAdminId: integer("revoked_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    isArchived: boolean("is_archived").notNull().default(false),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    archiveReason: text("archive_reason"),
    archivedByAdminId: integer("archived_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    duplicateOfMemberId: integer("duplicate_of_member_id"),
    profileImageKey: text("profile_image_key"),
    pendingProfileImageKey: text("pending_profile_image_key"),
    photoReviewStatus: text("photo_review_status").notNull().default("none"), // none | pending | approved | rejected
    photoReviewNotes: text("photo_review_notes"),
    photoSubmittedAt: timestamp("photo_submitted_at", { withTimezone: true }),
    photoReviewedAt: timestamp("photo_reviewed_at", { withTimezone: true }),
    photoReviewedByAdminId: integer("photo_reviewed_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    photoPublicConsent: boolean("photo_public_consent").notNull().default(false),
    photoUpdatedAt: timestamp("photo_updated_at", { withTimezone: true }),
    publicDirectorySlug: text("public_directory_slug").unique(),
    publicDirectoryConsent: boolean("public_directory_consent").notNull().default(false),
    publicDirectoryConsentAt: timestamp("public_directory_consent_at", { withTimezone: true }),
    publicDirectoryWithdrawnAt: timestamp("public_directory_withdrawn_at", { withTimezone: true }),
    publicDirectorySuppressed: boolean("public_directory_suppressed").notNull().default(false),
    publicDirectoryUpdatedAt: timestamp("public_directory_updated_at", { withTimezone: true }),
    publicDirectoryConsentSource: text("public_directory_consent_source"),
    publicDirectoryConsentBasis: text("public_directory_consent_basis"),
    publicDirectoryRecordedByAdminId: integer("public_directory_recorded_by_admin_id").references(
      () => adminUsers.id,
      { onDelete: "set null" }
    ),
    otpCodeHash: text("otp_code_hash"),
    otpExpiresAt: timestamp("otp_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("members_membership_number_idx").on(table.membershipNumber),
    index("members_email_idx").on(table.email),
    index("members_province_idx").on(table.province),
    index("members_approval_status_idx").on(table.approvalStatus),
  ]
);

export const duplicateFlags = pgTable(
  "duplicate_flags",
  {
    id: serial("id").primaryKey(),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    matchedMemberId: integer("matched_member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    severity: text("severity").notNull().default("possible"), // possible | strong
    confidenceScore: integer("confidence_score").notNull().default(0),
    flagReason: text("flag_reason").notNull(),
    matchingFields: jsonb("matching_fields").$type<string[]>().notNull().default([]),
    reviewStatus: text("review_status").notNull().default("pending"), // pending | confirmed_unique | confirmed_duplicate | dismissed
    resolutionNotes: text("resolution_notes"),
    reviewedByAdminId: integer("reviewed_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("duplicate_flags_member_idx").on(table.memberId),
    index("duplicate_flags_status_idx").on(table.reviewStatus),
  ]
);

export const membershipRecords = pgTable(
  "membership_records",
  {
    id: serial("id").primaryKey(),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    recordType: text("record_type").notNull(), // registration | verification | approval | id_issuance | status_update
    notes: text("notes").notNull(),
    issuedByAdminId: integer("issued_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("membership_records_member_idx").on(table.memberId)]
);

export const chapterMembershipHistory = pgTable(
  "chapter_membership_history",
  {
    id: serial("id").primaryKey(),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    chapterId: integer("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    leftAt: timestamp("left_at", { withTimezone: true }),
    assignmentReason: text("assignment_reason").notNull(),
    leftReason: text("left_reason"),
    assignedByAdminId: integer("assigned_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    removedByAdminId: integer("removed_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("chapter_history_member_idx").on(table.memberId),
    index("chapter_history_chapter_idx").on(table.chapterId, table.leftAt),
  ]
);

export const events = pgTable(
  "events",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    description: text("description").notNull(),
    eventDate: timestamp("event_date", { withTimezone: true }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true }),
    location: text("location").notNull(),
    province: text("province").notNull(),
    category: text("category").notNull().default("training"), // training | assembly | field_day | community
    imageUrl: text("image_url"),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("events_published_date_idx").on(table.isPublished, table.eventDate),
  ]
);

export const articles = pgTable(
  "articles",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    excerpt: text("excerpt").notNull(),
    content: text("content").notNull(),
    category: text("category").notNull().default("story"), // story | announcement | field_note | initiative
    authorName: text("author_name").notNull(),
    imageUrl: text("image_url"),
    isFeatured: boolean("is_featured").notNull().default(false),
    isPublished: boolean("is_published").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("articles_published_idx").on(table.isPublished, table.publishedAt),
    index("articles_category_idx").on(table.category),
  ]
);

export const articleImages = pgTable(
  "article_images",
  {
    id: serial("id").primaryKey(),
    articleId: integer("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    imageKey: text("image_key").notNull(),
    caption: text("caption"),
    altText: text("alt_text"),
    displayOrder: integer("display_order").notNull().default(0),
    isCover: boolean("is_cover").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("article_images_article_idx").on(table.articleId, table.displayOrder),
    index("article_images_key_idx").on(table.imageKey),
  ]
);

export const eventImages = pgTable(
  "event_images",
  {
    id: serial("id").primaryKey(),
    eventId: integer("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    imageKey: text("image_key").notNull(),
    caption: text("caption"),
    altText: text("alt_text"),
    displayOrder: integer("display_order").notNull().default(0),
    isCover: boolean("is_cover").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("event_images_event_idx").on(table.eventId, table.displayOrder),
    index("event_images_key_idx").on(table.imageKey),
  ]
);

export const farms = pgTable(
  "farms",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    chapterId: integer("chapter_id").references(() => chapters.id, {
      onDelete: "set null",
    }),
    primaryMemberId: integer("primary_member_id").references(() => members.id, {
      onDelete: "set null",
    }),
    primaryRelationshipType: text("primary_relationship_type"),
    ownerDisplayName: text("owner_display_name").notNull(),
    description: text("description").notNull(),
    province: text("province").notNull(),
    municipality: text("municipality").notNull(),
    publicLocationLabel: text("public_location_label").notNull(),
    approximateLat: doublePrecision("approximate_lat"),
    approximateLng: doublePrecision("approximate_lng"),
    productCategories: jsonb("product_categories").$type<string[]>().notNull().default([]),
    offerings: jsonb("offerings").$type<FarmOffering[]>().notNull().default([]),
    imageUrl: text("image_url"),
    publicContact: text("public_contact"),
    locationConsent: boolean("location_consent").notNull().default(false),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("farms_published_province_idx").on(table.isPublished, table.province),
  ]
);

export const farmMemberLinks = pgTable(
  "farm_member_links",
  {
    id: serial("id").primaryKey(),
    farmId: integer("farm_id")
      .notNull()
      .references(() => farms.id, { onDelete: "cascade" }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    relationshipType: text("relationship_type").notNull().default("steward"), // owner | steward | member_affiliated
    isPrimary: boolean("is_primary").notNull().default(false),
    isVerified: boolean("is_verified").notNull().default(false),
    publicConsent: boolean("public_consent").notNull().default(false),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("farm_member_links_unique_idx").on(table.farmId, table.memberId),
    index("farm_member_links_member_idx").on(table.memberId),
  ]
);

export const farmImages = pgTable(
  "farm_images",
  {
    id: serial("id").primaryKey(),
    farmId: integer("farm_id")
      .notNull()
      .references(() => farms.id, { onDelete: "cascade" }),
    imageKey: text("image_key").notNull(),
    caption: text("caption"),
    displayOrder: integer("display_order").notNull().default(0),
    isCover: boolean("is_cover").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("farm_images_farm_idx").on(table.farmId, table.displayOrder)]
);

export const externalLinks = pgTable("external_links", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  url: text("url").notNull(),
  category: text("category").notNull().default("partner"), // partner | resource | government
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const websiteSettings = pgTable("website_settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const contactSubmissions = pgTable("contact_submissions", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  subject: text("subject").notNull(),
  message: text("message").notNull(),
  status: text("status").notNull().default("new"), // new | reviewed | archived
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    actorType: text("actor_type").notNull(), // admin | member | system
    actorId: text("actor_id"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    details: jsonb("details").$type<Record<string, unknown>>(),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("audit_logs_created_idx").on(table.createdAt)]
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(1),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

export const dailyMembershipCounters = pgTable("daily_membership_counters", {
  dateKey: text("date_key").primaryKey(),
  lastSeq: integer("last_seq").notNull().default(0),
});

export const organizationCharts = pgTable(
  "organization_charts",
  {
    id: serial("id").primaryKey(),
    scopeType: text("scope_type").notNull(), // federation | chapter
    chapterId: integer("chapter_id").references(() => chapters.id, {
      onDelete: "cascade",
    }),
    status: text("status").notNull().default("provisional"), // draft | provisional | published
    title: text("title").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("org_charts_scope_idx").on(table.scopeType, table.chapterId),
  ]
);

export const organizationPositions = pgTable(
  "organization_positions",
  {
    id: serial("id").primaryKey(),
    chartId: integer("chart_id")
      .notNull()
      .references(() => organizationCharts.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    parentPositionId: integer("parent_position_id"),
    displayOrder: integer("display_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("org_positions_chart_idx").on(table.chartId, table.displayOrder)]
);

export const organizationOfficerAssignments = pgTable(
  "organization_officer_assignments",
  {
    id: serial("id").primaryKey(),
    positionId: integer("position_id")
      .notNull()
      .references(() => organizationPositions.id, { onDelete: "cascade" }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    startDate: text("start_date").notNull(),
    endDate: text("end_date"),
    termLabel: text("term_label"),
    publicConsent: boolean("public_consent").notNull().default(false),
    status: text("status").notNull().default("active"), // active | ended | suspended
    notes: text("notes"),
    assignedByAdminId: integer("assigned_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    endedByAdminId: integer("ended_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("org_assignments_position_idx").on(table.positionId, table.status),
    index("org_assignments_member_idx").on(table.memberId, table.status),
  ]
);

export const membershipIdTemplates = pgTable(
  "membership_id_templates",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull().default("Official 4-H Membership ID"),
    status: text("status").notNull().default("draft"), // draft | active
    frontBackgroundKey: text("front_background_key"),
    backBackgroundKey: text("back_background_key"),
    config: jsonb("config").$type<IdTemplateConfig>().notNull(),
    updatedByAdminId: integer("updated_by_admin_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("membership_id_templates_status_idx").on(table.status)]
);

export const memberEmailNotifications = pgTable(
  "member_email_notifications",
  {
    id: serial("id").primaryKey(),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    notificationType: text("notification_type").notNull(), // membership_approval
    status: text("status").notNull().default("pending"), // pending | sending | accepted | failed (legacy: sent)
    providerMessageId: text("provider_message_id"),
    attemptCount: integer("attempt_count").notNull().default(1),
    failureCategory: text("failure_category"),
    lastAttemptedAt: timestamp("last_attempted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("member_email_notifications_member_type_idx").on(
      table.memberId,
      table.notificationType
    ),
    index("member_email_notifications_status_idx").on(
      table.status,
      table.lastAttemptedAt
    ),
  ]
);
