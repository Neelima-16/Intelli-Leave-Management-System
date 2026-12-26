-- Deduplicate any pre-existing cover assignments per (leave_application_id, class_slot_id),
-- keeping the earliest row (by assigned_at, id).
DELETE FROM "cover_assignments" a
USING "cover_assignments" b
WHERE a."leave_application_id" = b."leave_application_id"
  AND a."class_slot_id" = b."class_slot_id"
  AND (a."assigned_at" > b."assigned_at"
       OR (a."assigned_at" = b."assigned_at" AND a."id" > b."id"));

-- Enforce uniqueness so concurrent cover acceptances cannot create duplicate assignments.
CREATE UNIQUE INDEX "cover_assignments_leave_application_id_class_slot_id_key"
  ON "cover_assignments"("leave_application_id", "class_slot_id");
