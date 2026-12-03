-- Only owners and admins create projects. Members keep the old default
-- (project: create, read) until now, so strip `create` only from rows that
-- still match it exactly; roles customized by an admin are left alone.
UPDATE "workspace_role"
SET "permission" = jsonb_set("permission"::jsonb, '{project}', '["read"]'::jsonb)::text
WHERE "role" = 'member'
  AND "permission"::jsonb -> 'project' = '["create","read"]'::jsonb;
