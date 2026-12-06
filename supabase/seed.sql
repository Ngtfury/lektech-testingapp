-- LekTech Internships Initial Organization & Platform Settings Seed
INSERT INTO organizations (id, name, slug, timezone, default_retention_days)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  'LekTech Internships',
  'lektech-internships',
  'Asia/Kolkata',
  30
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platform_settings (
  organization_id,
  platform_locked,
  default_timezone,
  default_duration_minutes,
  default_screen_switch_grace_seconds,
  default_retention_days
)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  FALSE,
  'Asia/Kolkata',
  60,
  10,
  30
)
ON CONFLICT DO NOTHING;
