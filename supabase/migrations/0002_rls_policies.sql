-- CodeSentinel Row Level Security Policies
-- Enforces strict tenant isolation, role-based access, and confidentiality
-- of hidden test cases, reference solutions, and recording metadata.

-- Helper functions
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM organization_memberships
    WHERE user_id = auth.uid() AND role = 'SUPER_ADMIN' AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_org_staff(org_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM organization_memberships
    WHERE user_id = auth.uid()
      AND organization_id = org_id
      AND role IN ('SUPER_ADMIN', 'EXAMINER')
      AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_assigned_proctor(target_exam_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM proctor_assignments pa
    JOIN organization_memberships om ON om.user_id = pa.proctor_id
    WHERE pa.exam_id = target_exam_id
      AND pa.proctor_id = auth.uid()
      AND om.role = 'PROCTOR'
      AND om.is_active = TRUE
  );
$$;

-- Enable RLS on all tables
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_accommodations ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE code_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE attempt_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE code_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE execution_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE execution_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE code_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE final_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE violation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_warnings ENABLE ROW LEVEL SECURITY;
ALTER TABLE proctor_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE proctor_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE recording_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE recording_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE recording_access_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE privacy_acknowledgements ENABLE ROW LEVEL SECURITY;
ALTER TABLE incident_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE background_jobs ENABLE ROW LEVEL SECURITY;

-- Profiles: users read own profile; org staff read org profiles
CREATE POLICY "profiles_select_own_or_staff" ON profiles
  FOR SELECT USING (
    id = auth.uid()
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM organization_memberships om1
      JOIN organization_memberships om2 ON om1.organization_id = om2.organization_id
      WHERE om1.user_id = auth.uid()
        AND om1.role IN ('SUPER_ADMIN', 'EXAMINER', 'PROCTOR')
        AND om2.user_id = profiles.id
    )
  );

CREATE POLICY "profiles_update_own" ON profiles
  FOR UPDATE USING (id = auth.uid());

-- Organizations
CREATE POLICY "orgs_select_member" ON organizations
  FOR SELECT USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM organization_memberships
      WHERE organization_id = organizations.id AND user_id = auth.uid()
    )
  );

-- Organization Memberships
CREATE POLICY "memberships_select" ON organization_memberships
  FOR SELECT USING (
    user_id = auth.uid() OR public.is_org_staff(organization_id) OR public.is_super_admin()
  );

-- Exams: org staff, assigned proctors, or enrolled students
CREATE POLICY "exams_select" ON exams
  FOR SELECT USING (
    public.is_org_staff(organization_id)
    OR public.is_assigned_proctor(id)
    OR EXISTS (
      SELECT 1 FROM exam_enrollments
      WHERE exam_id = exams.id AND student_id = auth.uid()
    )
  );

CREATE POLICY "exams_modify_staff" ON exams
  FOR ALL USING (public.is_org_staff(organization_id));

-- Exam Enrollments
CREATE POLICY "enrollments_select" ON exam_enrollments
  FOR SELECT USING (
    student_id = auth.uid()
    OR EXISTS (SELECT 1 FROM exams e WHERE e.id = exam_id AND public.is_org_staff(e.organization_id))
    OR public.is_assigned_proctor(exam_id)
  );

-- Test Cases: STRICTLY block hidden test cases from students!
CREATE POLICY "test_cases_staff_only_hidden" ON test_cases
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM question_versions qv
      JOIN questions q ON q.id = qv.question_id
      WHERE qv.id = test_cases.question_version_id
        AND public.is_org_staff(q.organization_id)
    )
    OR (
      test_cases.is_hidden = FALSE
      AND EXISTS (
        SELECT 1 FROM exam_questions eq
        JOIN exam_attempts ea ON ea.exam_id = eq.exam_id
        WHERE eq.question_version_id = test_cases.question_version_id
          AND ea.student_id = auth.uid()
          AND ea.status IN ('ACTIVE', 'SECURITY_WARNING', 'CONNECTION_INTERRUPTED')
      )
    )
  );

-- Exam Attempts: student owns their attempt; staff/proctor can view
CREATE POLICY "attempts_select" ON exam_attempts
  FOR SELECT USING (
    student_id = auth.uid()
    OR public.is_org_staff(organization_id)
    OR public.is_assigned_proctor(exam_id)
  );

-- Code Drafts: student owns their drafts while attempt is active
CREATE POLICY "drafts_student_rw" ON code_drafts
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM exam_attempts ea
      WHERE ea.id = code_drafts.attempt_id
        AND ea.student_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM exam_attempts ea
      WHERE ea.id = code_drafts.attempt_id
        AND (public.is_org_staff(ea.organization_id) OR public.is_assigned_proctor(ea.exam_id))
    )
  );

-- Code Submissions: student reads own; staff reads org
CREATE POLICY "submissions_select" ON code_submissions
  FOR SELECT USING (
    student_id = auth.uid()
    OR public.is_org_staff(organization_id)
    OR public.is_assigned_proctor(exam_id)
  );

-- Violation Events: student reads own; staff & assigned proctor read
CREATE POLICY "violations_select" ON violation_events
  FOR SELECT USING (
    student_id = auth.uid()
    OR public.is_org_staff(organization_id)
    OR public.is_assigned_proctor(exam_id)
  );

-- Recording Segments: NEVER accessible to students
CREATE POLICY "recordings_staff_and_proctor_only" ON recording_segments
  FOR SELECT USING (
    public.is_org_staff(organization_id)
    OR public.is_assigned_proctor(exam_id)
  );

-- Exam Results: students only see published results when exam visibility != HIDDEN
CREATE POLICY "results_select" ON exam_results
  FOR SELECT USING (
    public.is_org_staff(organization_id)
    OR (
      student_id = auth.uid()
      AND is_published = TRUE
      AND EXISTS (
        SELECT 1 FROM exams e
        WHERE e.id = exam_results.exam_id AND e.result_visibility <> 'HIDDEN'
      )
    )
  );

-- Audit Logs: Super Admin and Org Staff only
CREATE POLICY "audit_logs_staff_only" ON audit_logs
  FOR SELECT USING (
    public.is_super_admin()
    OR (organization_id IS NOT NULL AND public.is_org_staff(organization_id))
  );

-- Announcements: org staff, assigned proctors, or enrolled students
CREATE POLICY "announcements_select" ON announcements
  FOR SELECT USING (
    public.is_org_staff(organization_id)
    OR public.is_assigned_proctor(exam_id)
    OR (
      (target_student_id IS NULL OR target_student_id = auth.uid())
      AND EXISTS (
        SELECT 1 FROM exam_enrollments ee
        WHERE ee.exam_id = announcements.exam_id AND ee.student_id = auth.uid()
      )
    )
  );

-- Ensure Supabase API roles have schema and table grants (RLS still enforces row-level access)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
