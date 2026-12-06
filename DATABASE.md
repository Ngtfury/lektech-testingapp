# Database Schema — CodeSentinel

Migrations are located in `supabase/migrations/`:
1. `0001_initial_schema.sql`: 35 normalized tables (`organizations`, `profiles`, `organization_memberships`, `student_groups`, `group_members`, `platform_settings`, `exams`, `exam_enrollments`, `exam_accommodations`, `questions`, `question_versions`, `test_cases`, `code_templates`, `exam_questions`, `exam_attempts`, `attempt_sessions`, `code_drafts`, `execution_jobs`, `execution_results`, `code_submissions`, `final_submissions`, `violation_events`, `security_warnings`, `proctor_assignments`, `proctor_sessions`, `recording_jobs`, `recording_segments`, `recording_access_logs`, `announcements`, `exam_results`, `privacy_acknowledgements`, `incident_reviews`, `audit_logs`, `integration_events`, `background_jobs`).
2. `0002_rls_policies.sql`: Row Level Security policies enforcing role and organization isolation.
3. `0003_functions_and_state_machine.sql`: Transactional PL/pgSQL functions `start_exam_attempt`, `finalize_exam_attempt`, and `acquire_background_jobs`.
4. `supabase/seed.sql`: Initial organization and platform settings seed.
