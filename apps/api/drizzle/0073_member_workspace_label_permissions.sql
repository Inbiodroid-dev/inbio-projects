-- Custom SQL migration file, put your code below! --
-- Existing member roles are editable. Remove only workspace label management
-- actions; preserve every other action and leave all other roles untouched.
UPDATE "workspace_role"
SET "permission" = jsonb_set(
  "permission"::jsonb,
  '{label}',
  COALESCE(
    (SELECT jsonb_agg(action ORDER BY ordinal)
     FROM jsonb_array_elements("permission"::jsonb -> 'label') WITH ORDINALITY AS actions(action, ordinal)
     WHERE action NOT IN ('"create"'::jsonb, '"update"'::jsonb, '"delete"'::jsonb)),
    '[]'::jsonb
  )
)::text
WHERE "role" = 'member'
  AND jsonb_typeof("permission"::jsonb -> 'label') = 'array';
