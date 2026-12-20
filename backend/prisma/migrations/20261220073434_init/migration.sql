-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "primary_role" TEXT NOT NULL,
    "roles" JSONB NOT NULL,
    "is_teaching_hod" BOOLEAN NOT NULL DEFAULT false,
    "department" TEXT,
    "assigned_subjects" JSONB NOT NULL,
    "assigned_sections" JSONB NOT NULL,
    "is_protected_primary" BOOLEAN NOT NULL DEFAULT false,
    "account_status" TEXT NOT NULL DEFAULT 'Active',
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "session_token" TEXT NOT NULL,
    "otp_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "resend_available_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reset_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faculty_directory" (
    "id" TEXT NOT NULL,
    "auth_account_id" TEXT,
    "employee_id" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "department" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'Faculty',
    "roles" JSONB NOT NULL,
    "is_teaching_hod" BOOLEAN NOT NULL DEFAULT false,
    "designation" TEXT NOT NULL,
    "assigned_subjects" JSONB NOT NULL,
    "assigned_sections" JSONB NOT NULL,
    "expertise" JSONB NOT NULL,
    "account_status" TEXT NOT NULL DEFAULT 'Active',
    "employment_status" TEXT NOT NULL DEFAULT 'Active',
    "has_missing_employee_id" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "faculty_directory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "timetables" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "faculty_name" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "period" INTEGER,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "class_name" TEXT NOT NULL,
    "room" TEXT,
    "year_of_study" TEXT,
    "semester" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "timetables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_applications" (
    "id" TEXT NOT NULL,
    "faculty_id" TEXT NOT NULL,
    "faculty_name" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "leave_date" TEXT NOT NULL,
    "leave_end_date" TEXT,
    "duration_days" INTEGER NOT NULL DEFAULT 1,
    "semester_id" TEXT NOT NULL,
    "semester_label" TEXT,
    "timetable_semester" TEXT,
    "leave_type" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "supporting_doc_name" TEXT,
    "supporting_doc_path" TEXT,
    "salary_deduction_acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "cl_entitlement_snapshot" JSONB,
    "scl_entitlement_snapshot" JSONB,
    "approval_status" TEXT NOT NULL,
    "approval_stage" TEXT,
    "requires_independent_review" BOOLEAN NOT NULL DEFAULT false,
    "hod_decision" TEXT,
    "hod_remarks" TEXT NOT NULL DEFAULT '',
    "hod_action_by" TEXT,
    "hod_action_at" TIMESTAMP(3),
    "principal_decision" TEXT,
    "principal_remarks" TEXT NOT NULL DEFAULT '',
    "principal_action_by" TEXT,
    "principal_action_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "affected_slots" (
    "id" TEXT NOT NULL,
    "leave_application_id" TEXT NOT NULL,
    "timetable_entry_id" TEXT,
    "date" TEXT NOT NULL,
    "period" INTEGER,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "class_name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "room" TEXT,
    "year_of_study" TEXT,
    "semester" TEXT,

    CONSTRAINT "affected_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cover_requests" (
    "id" TEXT NOT NULL,
    "leave_application_id" TEXT NOT NULL,
    "class_slot_id" TEXT NOT NULL,
    "leave_date" TEXT NOT NULL,
    "period" INTEGER,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "class_name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "requester_id" TEXT NOT NULL,
    "requester_name" TEXT NOT NULL,
    "substitute_id" TEXT NOT NULL,
    "substitute_name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),

    CONSTRAINT "cover_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cover_assignments" (
    "id" TEXT NOT NULL,
    "leave_application_id" TEXT NOT NULL,
    "class_slot_id" TEXT NOT NULL,
    "leave_date" TEXT NOT NULL,
    "period" INTEGER,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "class_name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "substitute_id" TEXT NOT NULL,
    "substitute_name" TEXT NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cover_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_history" (
    "id" TEXT NOT NULL,
    "leave_application_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "actor_role" TEXT NOT NULL,
    "remarks" TEXT NOT NULL DEFAULT '',
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "recipient_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_inquiries" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_inquiries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_employee_id_key" ON "users"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "otp_sessions_session_token_key" ON "otp_sessions"("session_token");

-- CreateIndex
CREATE UNIQUE INDEX "reset_tokens_token_hash_key" ON "reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "faculty_directory_department_idx" ON "faculty_directory"("department");

-- CreateIndex
CREATE INDEX "faculty_directory_employee_id_idx" ON "faculty_directory"("employee_id");

-- CreateIndex
CREATE INDEX "timetables_department_day_semester_idx" ON "timetables"("department", "day", "semester");

-- CreateIndex
CREATE INDEX "timetables_employee_id_day_idx" ON "timetables"("employee_id", "day");

-- CreateIndex
CREATE INDEX "leave_applications_faculty_id_semester_id_idx" ON "leave_applications"("faculty_id", "semester_id");

-- CreateIndex
CREATE INDEX "leave_applications_department_approval_status_idx" ON "leave_applications"("department", "approval_status");

-- CreateIndex
CREATE INDEX "affected_slots_leave_application_id_idx" ON "affected_slots"("leave_application_id");

-- CreateIndex
CREATE INDEX "cover_requests_substitute_id_status_idx" ON "cover_requests"("substitute_id", "status");

-- CreateIndex
CREATE INDEX "cover_requests_leave_application_id_idx" ON "cover_requests"("leave_application_id");

-- CreateIndex
CREATE INDEX "cover_assignments_substitute_id_leave_date_idx" ON "cover_assignments"("substitute_id", "leave_date");

-- CreateIndex
CREATE INDEX "cover_assignments_leave_application_id_idx" ON "cover_assignments"("leave_application_id");

-- CreateIndex
CREATE INDEX "approval_history_leave_application_id_idx" ON "approval_history"("leave_application_id");

-- CreateIndex
CREATE INDEX "notifications_recipient_id_read_idx" ON "notifications"("recipient_id", "read");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "otp_sessions" ADD CONSTRAINT "otp_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reset_tokens" ADD CONSTRAINT "reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "affected_slots" ADD CONSTRAINT "affected_slots_leave_application_id_fkey" FOREIGN KEY ("leave_application_id") REFERENCES "leave_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cover_requests" ADD CONSTRAINT "cover_requests_leave_application_id_fkey" FOREIGN KEY ("leave_application_id") REFERENCES "leave_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cover_assignments" ADD CONSTRAINT "cover_assignments_leave_application_id_fkey" FOREIGN KEY ("leave_application_id") REFERENCES "leave_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_history" ADD CONSTRAINT "approval_history_leave_application_id_fkey" FOREIGN KEY ("leave_application_id") REFERENCES "leave_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
