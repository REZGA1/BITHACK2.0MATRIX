ALTER TABLE teaching_need
  DROP CONSTRAINT IF EXISTS teaching_need_campaign_id_teaching_campaign_id_fk;

INSERT INTO preference_campaign (
  id, department_id, semester, title,
  starts_at, closes_at, status,
  created_by_id, created_at, updated_at
)
SELECT
  id, department_id, semester, label,
  opens_at, closes_at, status,
  created_by_id, created_at, updated_at
FROM teaching_campaign
WHERE id IN ('demo-campaign-info-s1', 'demo-campaign-math-s1')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE teaching_need
  RENAME COLUMN expected_count TO quantity;

ALTER TABLE teaching_need
  ADD COLUMN department_id text,
  ADD COLUMN specialization text,
  ADD COLUMN level text,
  ADD COLUMN section text,
  ADD COLUMN notes text,
  ADD COLUMN created_at timestamptz DEFAULT now(),
  ADD COLUMN updated_at timestamptz DEFAULT now();

UPDATE teaching_need tn
SET
  department_id = tc.department_id,
  specialization = 'À préciser',
  level = 'À préciser',
  section = 'À préciser'
FROM teaching_campaign tc
WHERE tc.id = tn.campaign_id;

ALTER TABLE teaching_need
  ALTER COLUMN department_id SET NOT NULL,
  ALTER COLUMN specialization SET NOT NULL,
  ALTER COLUMN level SET NOT NULL,
  ALTER COLUMN section SET NOT NULL,
  ALTER COLUMN created_at SET NOT NULL,
  ALTER COLUMN updated_at SET NOT NULL;

ALTER TABLE teaching_need
  ADD CONSTRAINT teaching_need_campaign_id_preference_campaign_id_fk
    FOREIGN KEY (campaign_id) REFERENCES preference_campaign(id) ON DELETE CASCADE,
  ADD CONSTRAINT teaching_need_department_id_department_id_fk
    FOREIGN KEY (department_id) REFERENCES department(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS teaching_need_department_idx
  ON teaching_need(department_id);
