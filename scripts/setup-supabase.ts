import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";
import { PRODUCTION_QUESTIONS } from "../src/lib/data/production-questions";

const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function ensureAuthUser(params: {
  email: string;
  password: string;
  fullName: string;
  role: "SUPER_ADMIN" | "STUDENT";
  orgId: string;
  regNo: string | null;
}): Promise<string | null> {
  const { data: listData } = await supabase.auth.admin.listUsers({ perPage: 200 });
  const existing = listData?.users?.find(
    (u) => u.email?.toLowerCase() === params.email.toLowerCase()
  );

  let userId = existing?.id ?? null;
  if (!userId) {
    const { data: created, error } = await supabase.auth.admin.createUser({
      email: params.email,
      password: params.password,
      email_confirm: true,
    });
    if (error || !created.user) {
      console.error(`Failed to create ${params.email}:`, error?.message);
      return null;
    }
    userId = created.user.id;
  }

  await supabase.from("profiles").upsert({
    id: userId,
    email: params.email,
    full_name: params.fullName,
    registration_number: params.regNo,
    department: "Computer Science",
    semester: "2026 Batch",
    is_active: true,
  });

  await supabase.from("organization_memberships").upsert(
    {
      organization_id: params.orgId,
      user_id: userId,
      role: params.role,
      is_active: true,
    },
    { onConflict: "organization_id,user_id" }
  );

  console.log(`   Synced ${params.role}: ${params.email}${params.regNo ? ` (${params.regNo})` : ""}`);
  return userId;
}

async function main() {
  console.log("1. Checking Supabase Storage 'recordings' bucket...");
  const { data: buckets } = await supabase.storage.listBuckets();
  if (buckets && !buckets.some((b) => b.name === "recordings")) {
    await supabase.storage.createBucket("recordings", {
      public: false,
      fileSizeLimit: 52428800,
    });
    console.log("   Created private 'recordings' bucket.");
  } else {
    console.log("   Private 'recordings' bucket ready.");
  }

  console.log("2. Checking organization & MCQ schema...");
  const orgId = "11111111-1111-4111-8111-111111111111";
  const { error: orgErr } = await supabase.from("organizations").upsert(
    {
      id: orgId,
      name: "LekTech Internships",
      slug: "lektech-internships",
      timezone: "Asia/Kolkata",
      default_retention_days: 30,
    },
    { onConflict: "slug" }
  );
  if (orgErr) {
    console.error("   Schema error:", orgErr.message);
    console.error("   Run supabase/setup-all.sql in Supabase SQL Editor first.");
    process.exit(1);
  }

  const { error: mcqColErr } = await supabase
    .from("question_versions")
    .select("question_type")
    .limit(1);
  if (mcqColErr) {
    console.error("   MCQ columns missing on question_versions:", mcqColErr.message);
    console.error("   Run supabase/migrations/0004_mcq_support.sql in Supabase SQL Editor and re-run.");
    process.exit(1);
  }

  console.log("3. Seeding single Super Admin and Student...");
  const adminId = await ensureAuthUser({
    email: "admin@lektech.edu",
    password: "Admin@2026!",
    fullName: "LekTech Super Admin",
    role: "SUPER_ADMIN",
    orgId,
    regNo: null,
  });

  const studentId = await ensureAuthUser({
    email: "student1@lektech.edu",
    password: "Student@2026!",
    fullName: "Aarav Sharma",
    role: "STUDENT",
    orgId,
    regNo: "LT2026001",
  });

  if (!adminId) {
    console.error("Could not create/locate Super Admin.");
    process.exit(1);
  }

  console.log("4. Seeding 10 Programming MCQs & 3 Very Hard Coding Questions...");
  for (const q of PRODUCTION_QUESTIONS) {
    await supabase.from("questions").upsert({
      id: q.id,
      organization_id: orgId,
      slug: q.slug,
      current_version_id: q.versionId,
      created_by: adminId,
    });

    await supabase.from("question_versions").upsert({
      id: q.versionId,
      question_id: q.id,
      version_number: 1,
      question_type: q.questionType,
      title: q.title,
      description: q.description,
      difficulty: q.difficulty,
      topic_tags: q.topicTags,
      input_format: q.inputFormat,
      output_format: q.outputFormat,
      constraints: q.constraints,
      examples: q.examples,
      mcq_options: q.mcqOptions ?? [],
      correct_option_index: q.correctOptionIndex ?? null,
      max_marks: q.maxMarks,
      time_limit_ms: q.timeLimitMs,
      memory_limit_kb: q.memoryLimitKb,
      comparison_mode: "NORMALIZED_WHITESPACE",
      supported_languages: ["c", "cpp", "python3", "java", "javascript"],
      created_by: adminId,
    });

    // Starter code templates
    for (const [lang, starter] of Object.entries(q.starterTemplates)) {
      await supabase.from("code_templates").upsert(
        {
          question_version_id: q.versionId,
          language: lang,
          starter_code: starter,
        },
        { onConflict: "question_version_id,language" }
      );
    }

    // Test cases for coding questions
    if (q.testCases.length > 0) {
      await supabase.from("test_cases").delete().eq("question_version_id", q.versionId);
      await supabase.from("test_cases").insert(
        q.testCases.map((tc, idx) => ({
          question_version_id: q.versionId,
          input: tc.input,
          expected_output: tc.expectedOutput,
          is_hidden: tc.isHidden,
          weight: tc.weight,
          order_index: idx,
        }))
      );
    }
  }

  console.log("5. Seeding 30-minute LekTech Internships Assessment...");
  const examId = "22222222-2222-4222-8222-222222222222";
  const now = Date.now();
  const totalMarks = PRODUCTION_QUESTIONS.reduce((s, q) => s + q.maxMarks, 0);

  await supabase.from("exams").upsert({
    id: examId,
    organization_id: orgId,
    title: "LekTech Internships: Technical & Coding Assessment",
    description:
      "30-minute proctored assessment featuring 10 core programming MCQs and 3 competitive-level algorithmic coding problems.",
    instructions:
      "1. Duration: 30 minutes per student.\n2. Keep your webcam active and stay in fullscreen mode. If your camera is disabled or blocked, the assessment will pause and prompt you.\n3. Screen-switch violations trigger a 10-second countdown before automatic submission.\n4. Hidden test cases are evaluated on Submit Solution.",
    status: "OPEN",
    timing_mode: "INDIVIDUAL_DURATION",
    grading_policy: "HIGHEST_SCORE",
    result_visibility: "FULL_BREAKDOWN",
    starts_at: new Date(now - 60 * 60 * 1000).toISOString(),
    ends_at: new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString(),
    duration_minutes: 30,
    late_entry_minutes: 43200,
    max_marks: totalMarks,
    allowed_languages: ["c", "cpp", "python3", "java", "javascript"],
    proctoring_required: true,
    camera_required: true,
    fullscreen_required: true,
    disable_external_paste: true,
    screen_switch_grace_seconds: 10,
    retention_days: 30,
    entry_locked: false,
    created_by: adminId,
  });

  await supabase.from("exam_questions").delete().eq("exam_id", examId);
  await supabase.from("exam_questions").insert(
    PRODUCTION_QUESTIONS.map((q, idx) => ({
      exam_id: examId,
      question_id: q.id,
      question_version_id: q.versionId,
      order_index: idx,
    }))
  );

  if (studentId) {
    await supabase.from("exam_enrollments").upsert(
      { exam_id: examId, student_id: studentId, enrolled_by: adminId },
      { onConflict: "exam_id,student_id" }
    );
  }

  console.log("Done! Supabase production database is seeded.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
