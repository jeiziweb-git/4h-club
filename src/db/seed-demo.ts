import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "./index";
import {
  approveMemberInTransaction,
  registerMemberWithDuplicateCheck,
} from "../lib/member-registration";

const SEED_TAG = "demo_seed_4h_v1";

function assertSafeDevelopmentDatabase() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo data when NODE_ENV=production.");
  }
  if (process.env.DATABASE_URL && process.env.ALLOW_DEMO_SEED !== "true") {
    throw new Error(
      "DATABASE_URL is set. Set ALLOW_DEMO_SEED=true only if you are sure this is an isolated development database."
    );
  }
}

async function ensureRegistryTable() {
  const db = await getDb();
  // Use underlying client execute via raw SQL helper if available, or Drizzle sql
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS demo_seed_registry (
      seed_tag TEXT NOT NULL,
      entity_table TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (seed_tag, entity_table, entity_id)
    )
  `);
}

async function trackSeeded(entityTable: string, entityId: number) {
  const db = await getDb();
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`
    INSERT INTO demo_seed_registry (seed_tag, entity_table, entity_id)
    VALUES (${SEED_TAG}, ${entityTable}, ${entityId})
    ON CONFLICT DO NOTHING
  `);
}

async function getTrackedIds(entityTable: string): Promise<number[]> {
  const db = await getDb();
  const { sql } = await import("drizzle-orm");
  const res = await db.execute(sql`
    SELECT entity_id FROM demo_seed_registry
    WHERE seed_tag = ${SEED_TAG} AND entity_table = ${entityTable}
  `);
  const rows = (res as unknown as { rows?: Array<{ entity_id: number }> }).rows ?? [];
  return rows.map((r) => Number(r.entity_id));
}

async function runSeed() {
  assertSafeDevelopmentDatabase();
  const db = await getDb();
  await ensureRegistryTable();

  const existingChapters = await getTrackedIds("chapters");
  if (existingChapters.length > 0) {
    console.log(`[${SEED_TAG}] Demo data already seeded (${existingChapters.length} chapters tracked). Skipping duplicate inserts.`);
    return;
  }

  const admin = await db.query.adminUsers.findFirst();
  if (!admin) {
    throw new Error("No admin user found to attribute demo approval.");
  }

  // 1. Seed 3 Demo Chapters
  const chapterSeeds = [
    {
      slug: "demo-4h-naga-chapter",
      name: "Demo 4H Naga Chapter",
      province: "Camarines Sur",
      municipality: "Naga City",
      barangay: "Concepcion Pequena",
      description:
        "[Demo Record] Sample municipal youth agricultural chapter in Naga City for UI preview and directory testing.",
      coordinatorName: "Demo Coordinator (Naga)",
      latitude: 13.6218,
      longitude: 123.1948,
      status: "active",
    },
    {
      slug: "demo-4h-pili-chapter",
      name: "Demo 4H Pili Chapter",
      province: "Camarines Sur",
      municipality: "Pili",
      barangay: "San Jose",
      description:
        "[Demo Record] Sample provincial youth agricultural chapter in Pili for UI preview and directory testing.",
      coordinatorName: "Demo Coordinator (Pili)",
      latitude: 13.5567,
      longitude: 123.2747,
      status: "active",
    },
    {
      slug: "demo-4h-iriga-chapter",
      name: "Demo 4H Iriga Chapter",
      province: "Camarines Sur",
      municipality: "Iriga City",
      barangay: "San Roque",
      description:
        "[Demo Record] Sample community youth agricultural chapter in Iriga City for UI preview and directory testing.",
      coordinatorName: "Demo Coordinator (Iriga)",
      latitude: 13.4322,
      longitude: 123.4114,
      status: "active",
    },
  ];

  const insertedChapters: Array<typeof schema.chapters.$inferSelect> = [];
  for (const ch of chapterSeeds) {
    const existing = await db.query.chapters.findFirst({
      where: (c) => eq(c.slug, ch.slug),
    });
    if (existing) {
      insertedChapters.push(existing);
    } else {
      const [created] = await db.insert(schema.chapters).values(ch).returning();
      insertedChapters.push(created);
      await trackSeeded("chapters", created.id);
    }
  }

  // 2. Seed 3 Demo Farms
  const farmSeeds = [
    {
      slug: "demo-greenfields-vegetable-farm",
      name: "Demo Greenfields Vegetable Farm",
      chapterId: insertedChapters[0].id,
      ownerDisplayName: "Demo Farm Steward (Naga)",
      description:
        "[Demo Record] Sample demonstration vegetable plot showcasing leafy greens and solanaceous crops.",
      province: "Camarines Sur",
      municipality: "Naga City",
      publicLocationLabel: "Naga City, Camarines Sur (Approximate)",
      approximateLat: 13.628,
      approximateLng: 123.201,
      productCategories: ["Vegetables"],
      offerings: [
        { name: "Pechay", category: "Vegetables", seasonality: "Year-round" },
        { name: "Eggplant", category: "Vegetables", seasonality: "Dry & Wet" },
        { name: "Tomato", category: "Vegetables", seasonality: "Cool Dry" },
      ],
      imageUrl: "/images/activities/community-vegetable-distribution.webp",
      locationConsent: true,
      isPublished: true,
    },
    {
      slug: "demo-sunrise-agricultural-farm",
      name: "Demo Sunrise Agricultural Farm",
      chapterId: insertedChapters[1].id,
      ownerDisplayName: "Demo Farm Steward (Pili)",
      description:
        "[Demo Record] Sample crop production demonstration farm focusing on staple grains and nursery seedlings.",
      province: "Camarines Sur",
      municipality: "Pili",
      publicLocationLabel: "Pili, Camarines Sur (Approximate)",
      approximateLat: 13.562,
      approximateLng: 123.281,
      productCategories: ["Crop Production"],
      offerings: [
        { name: "Rice", category: "Crop Production", seasonality: "Seasonal" },
        { name: "Corn", category: "Crop Production", seasonality: "Seasonal" },
        { name: "Seedlings", category: "Crop Production", seasonality: "Year-round" },
      ],
      imageUrl: "/images/hero-terraces.jpg",
      locationConsent: true,
      isPublished: true,
    },
    {
      slug: "demo-harvest-community-farm",
      name: "Demo Harvest Community Farm",
      chapterId: insertedChapters[2].id,
      ownerDisplayName: "Demo Farm Steward (Iriga)",
      description:
        "[Demo Record] Sample mixed farming site hosting community agricultural learning activities.",
      province: "Camarines Sur",
      municipality: "Iriga City",
      publicLocationLabel: "Iriga City, Camarines Sur (Approximate)",
      approximateLat: 13.438,
      approximateLng: 123.418,
      productCategories: ["Mixed Farming"],
      offerings: [
        { name: "Vegetables", category: "Mixed Farming", seasonality: "Year-round" },
        { name: "Fruit crops", category: "Mixed Farming", seasonality: "Seasonal" },
        {
          name: "Agricultural learning activities",
          category: "Mixed Farming",
          seasonality: "Scheduled",
        },
      ],
      imageUrl: "/images/activities/community-vegetable-garden-plot.webp",
      locationConsent: true,
      isPublished: true,
    },
  ];

  for (const farm of farmSeeds) {
    const existing = await db.query.farms.findFirst({
      where: (f) => eq(f.slug, farm.slug),
    });
    if (!existing) {
      const [created] = await db.insert(schema.farms).values(farm).returning();
      await trackSeeded("farms", created.id);
    }
  }

  // 3. Seed 3 Demo Events (Upcoming & Past)
  const eventSeeds = [
    {
      slug: "demo-4h-youth-agricultural-leadership-workshop",
      title: "4H Youth Agricultural Leadership Workshop",
      summary:
        "[Demo Event] A sample youth leadership workshop focused on agricultural development and community participation.",
      description:
        "[Demo Event — For UI Preview Only]\n\nA sample youth leadership workshop focused on agricultural development, chapter coordination, and community participation.",
      eventDate: new Date("2026-12-12T09:00:00+08:00"),
      location: "Naga City",
      province: "Camarines Sur",
      category: "training",
      isPublished: true,
    },
    {
      slug: "demo-sustainable-farming-and-seedling-workshop",
      title: "Sustainable Farming and Seedling Workshop",
      summary:
        "[Demo Event] A sample hands-on learning activity about sustainable farming practices and seedling preparation.",
      description:
        "[Demo Event — For UI Preview Only]\n\nA sample hands-on learning activity covering soil organic matter, nursery trays, and seedling care.",
      eventDate: new Date("2026-12-19T09:00:00+08:00"),
      location: "Pili",
      province: "Camarines Sur",
      category: "training",
      isPublished: true,
    },
    {
      slug: "demo-community-farm-volunteer-day",
      title: "Community Farm Volunteer Day",
      summary:
        "[Demo Event] A fictional community farming activity for demonstrating the past events archive.",
      description:
        "[Demo Event — For UI Preview Only]\n\nA fictional community farming activity created to demonstrate past-event filtering and archive views.",
      eventDate: new Date("2026-11-15T08:00:00+08:00"),
      location: "Camarines Sur",
      province: "Camarines Sur",
      category: "community",
      isPublished: true,
    },
  ];

  for (const ev of eventSeeds) {
    const existing = await db.query.events.findFirst({
      where: (e) => eq(e.slug, ev.slug),
    });
    if (!existing) {
      const [created] = await db.insert(schema.events).values(ev).returning();
      await trackSeeded("events", created.id);
    }
  }

  // 4. Seed 3 Demo News & Articles
  const articleSeeds = [
    {
      slug: "demo-growing-future-leaders-through-agriculture",
      title: "Growing Future Leaders Through Agriculture",
      excerpt:
        "A short demonstration article about agricultural education, youth participation, and community leadership.",
      content:
        "Across rural municipalities, young agricultural learners are combining practical field cultivation with cooperative chapter leadership.\n\nThis demonstration article illustrates how featured stories appear on the 4-H homepage and news archive.",
      category: "story",
      authorName: "4H Demo Editorial Team",
      imageUrl: "/images/about-stewardship.jpg",
      isFeatured: true,
      isPublished: true,
      publishedAt: new Date("2026-11-24T09:00:00+08:00"),
    },
    {
      slug: "demo-upcoming-community-agricultural-workshops",
      title: "Upcoming Community Agricultural Workshops",
      excerpt:
        "An informational demo announcement discussing opportunities for hands-on agricultural learning.",
      content:
        "Local chapters regularly organize seasonal workshops on soil preparation, seed saving, and sustainable crop care.\n\nThis demonstration announcement is provided for layout and filtering preview.",
      category: "announcement",
      authorName: "4H Demo Editorial Team",
      imageUrl: "/images/activities/community-vegetable-garden-plot.webp",
      isFeatured: false,
      isPublished: true,
      publishedAt: new Date("2026-11-20T09:00:00+08:00"),
    },
    {
      slug: "demo-learning-sustainable-farming-through-practice",
      title: "Learning Sustainable Farming Through Practice",
      excerpt:
        "A demonstration field note discussing crop cultivation, soil preparation, and practical learning.",
      content:
        "Field-based learning allows youth participants to observe soil moisture, compost maturity, and crop resilience firsthand.\n\nThis demonstration field note is provided for editorial archive testing.",
      category: "field_note",
      authorName: "4H Demo Editorial Team",
      imageUrl: "/images/activities/community-vegetable-distribution.webp",
      isFeatured: false,
      isPublished: true,
      publishedAt: new Date("2026-11-16T09:00:00+08:00"),
    },
  ];

  for (const art of articleSeeds) {
    const existing = await db.query.articles.findFirst({
      where: (a) => eq(a.slug, art.slug),
    });
    if (!existing) {
      const [created] = await db.insert(schema.articles).values(art).returning();
      await trackSeeded("articles", created.id);
    }
  }

  // 5. Seed 3 External Resources
  const resourceSeeds = [
    {
      title: "Department of Agriculture",
      url: "https://www.da.gov.ph/",
      category: "Government Agencies",
      description:
        "Official Philippine Department of Agriculture portal for agricultural programs and public advisories.",
      sortOrder: 1,
      isActive: true,
    },
    {
      title: "Agricultural Training Institute",
      url: "https://ati.da.gov.ph/",
      category: "Agricultural Training",
      description:
        "National extension and training resources for farmers, youth learners, and agricultural educators.",
      sortOrder: 2,
      isActive: true,
    },
    {
      title: "DOST-PCAARRD",
      url: "https://www.pcaarrd.dost.gov.ph/",
      category: "Research & Innovation",
      description:
        "Philippine Council for Agriculture, Aquatic and Natural Resources Research and Development.",
      sortOrder: 3,
      isActive: true,
    },
  ];

  for (const resItem of resourceSeeds) {
    const existing = await db.query.externalLinks.findFirst({
      where: (l) => eq(l.url, resItem.url),
    });
    if (!existing) {
      const [created] = await db
        .insert(schema.externalLinks)
        .values(resItem)
        .returning();
      await trackSeeded("external_links", created.id);
    }
  }

  // 6. Seed 3 Demo Members (Approved, Pending, Flagged Duplicate)
  const existingJuan = await db.query.members.findFirst({
    where: (m) => eq(m.email, "juan.demo@example.com"),
  });
  if (!existingJuan) {
    const { member: m1 } = await registerMemberWithDuplicateCheck({
      fullName: "Juan Dela Cruz",
      email: "juan.demo@example.com",
      contactNumber: "09170001001",
      birthDate: "2003-04-12",
      province: "Camarines Sur",
      municipality: "Naga City",
      barangay: "Concepcion Pequena",
      chapterId: insertedChapters[0].id,
      interestArea: "Sustainable Crop Production",
      approvalStatus: "approved",
      createdByAdminId: admin.id,
      createdByAdminName: admin.name,
      adminNotes: SEED_TAG,
    });
    // Ensure approved via workflow if not already
    if (m1.approvalStatus !== "approved") {
      await db.transaction((tx) =>
        approveMemberInTransaction(tx, m1.id, admin.id, admin.name)
      );
    }
    await trackSeeded("members", m1.id);
    console.log(`[${SEED_TAG}] Member 1 (Approved): ${m1.fullName} -> ${m1.membershipNumber}`);
  }

  const existingMaria = await db.query.members.findFirst({
    where: (m) => eq(m.email, "maria.demo@example.com"),
  });
  if (!existingMaria) {
    const { member: m2 } = await registerMemberWithDuplicateCheck({
      fullName: "Maria Santos",
      email: "maria.demo@example.com",
      contactNumber: "09170001002",
      birthDate: "2004-08-20",
      province: "Camarines Sur",
      municipality: "Pili",
      barangay: "San Jose",
      chapterId: insertedChapters[1].id,
      interestArea: "Agroforestry & Soil Stewardship",
      approvalStatus: "pending",
    });
    await trackSeeded("members", m2.id);
    console.log(`[${SEED_TAG}] Member 2 (Pending): ${m2.fullName} -> ${m2.membershipNumber ?? "Not Assigned"}`);
  }

  const existingJuanDup = await db.query.members.findFirst({
    where: (m) => eq(m.email, "juand.demo@example.com"),
  });
  if (!existingJuanDup) {
    const { member: m3, flagged } = await registerMemberWithDuplicateCheck({
      fullName: "Juan D. Cruz",
      email: "juand.demo@example.com",
      contactNumber: "09170001099",
      birthDate: "2003-04-12",
      province: "Camarines Sur",
      municipality: "Naga City",
      barangay: "Concepcion Pequena",
      chapterId: insertedChapters[0].id,
      interestArea: "Sustainable Crop Production",
      approvalStatus: "pending",
    });
    await trackSeeded("members", m3.id);
    console.log(`[${SEED_TAG}] Member 3 (Flagged=${flagged}): ${m3.fullName} -> ${m3.membershipNumber ?? "Not Assigned"}`);
  }

  console.log(`[${SEED_TAG}] Development demo seed completed.`);
}

async function runCleanup() {
  assertSafeDevelopmentDatabase();
  const db = await getDb();
  await ensureRegistryTable();

  const memberIds = await getTrackedIds("members");
  if (memberIds.length > 0) {
    await db.delete(schema.members).where(inArray(schema.members.id, memberIds));
  }

  const farmIds = await getTrackedIds("farms");
  if (farmIds.length > 0) {
    await db.delete(schema.farms).where(inArray(schema.farms.id, farmIds));
  }

  const eventIds = await getTrackedIds("events");
  if (eventIds.length > 0) {
    await db.delete(schema.events).where(inArray(schema.events.id, eventIds));
  }

  const articleIds = await getTrackedIds("articles");
  if (articleIds.length > 0) {
    await db.delete(schema.articles).where(inArray(schema.articles.id, articleIds));
  }

  const linkIds = await getTrackedIds("external_links");
  if (linkIds.length > 0) {
    await db
      .delete(schema.externalLinks)
      .where(inArray(schema.externalLinks.id, linkIds));
  }

  const chapterIds = await getTrackedIds("chapters");
  if (chapterIds.length > 0) {
    await db.delete(schema.chapters).where(inArray(schema.chapters.id, chapterIds));
  }

  const { sql } = await import("drizzle-orm");
  await db.execute(sql`
    DELETE FROM demo_seed_registry WHERE seed_tag = ${SEED_TAG}
  `);

  console.log(
    `[${SEED_TAG}] Cleanup complete. Removed ${memberIds.length} members, ${farmIds.length} farms, ${eventIds.length} events, ${articleIds.length} articles, ${linkIds.length} resources, ${chapterIds.length} chapters. Membership ID sequences preserved.`
  );
}

const isClean = process.argv.includes("--clean");
(isClean ? runCleanup() : runSeed())
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
