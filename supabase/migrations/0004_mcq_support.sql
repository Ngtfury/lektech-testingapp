-- Add MCQ question support alongside Coding questions
ALTER TABLE question_versions
  ADD COLUMN IF NOT EXISTS question_type TEXT NOT NULL DEFAULT 'CODING' CHECK (question_type IN ('CODING', 'MCQ')),
  ADD COLUMN IF NOT EXISTS mcq_options JSONB NOT NULL DEFAULT '[]'::JSONB,
  ADD COLUMN IF NOT EXISTS correct_option_index INTEGER;

ALTER TABLE code_drafts
  ADD COLUMN IF NOT EXISTS selected_option_index INTEGER;

ALTER TABLE final_submissions
  ADD COLUMN IF NOT EXISTS selected_option_index INTEGER;
