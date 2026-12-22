# Database Schema Visualization (Supabase Style)

Source of truth: [schema.prisma](../backend/prisma/schema.prisma) — **PostgreSQL**, **13 application tables** (plus Prisma's internal `_prisma_migrations`).

---

## 1. Visual Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "user_id (CASCADE)"
    users ||--o{ otp_sessions : "user_id (CASCADE)"
    users ||--o{ reset_tokens : "user_id (CASCADE)"

    leave_applications ||--o{ affected_slots : "leave_application_id (CASCADE)"
    leave_applications ||--o{ cover_requests : "leave_application_id (CASCADE)"
    leave_applications ||--o{ cover_assignments : "leave_application_id (CASCADE)"
    leave_applications ||--o{ approval_history : "leave_application_id (CASCADE)"

    users ||..o| faculty_directory : "auth_account_id (logical)"
    faculty_directory ||..o{ timetables : "employee_id (logical)"
    faculty_directory ||..o{ leave_applications : "faculty_id (logical)"
    timetables ||..o{ affected_slots : "timetable_entry_id (logical)"
    affected_slots ||..o{ cover_requests : "class_slot_id (logical)"
    affected_slots ||..o{ cover_assignments : "class_slot_id (logical)"
    users ||..o{ notifications : "recipient_id (logical)"

    users {
        text id PK
        text employee_id UK
        text email UK
        text password_hash
        text name
        text designation
        text primary_role
        jsonb roles
        boolean is_teaching_hod
        text department "nullable"
        jsonb assigned_subjects
        jsonb assigned_sections
        boolean is_protected_primary
        text account_status
        timestamptz deleted_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    refresh_tokens {
        text id PK
        text user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz revoked_at "nullable"
        timestamptz created_at
    }

    otp_sessions {
        text id PK
        text user_id FK
        text identifier
        text session_token UK
        text otp_hash
        int attempts
        timestamptz expires_at
        timestamptz resend_available_at
        timestamptz consumed_at "nullable"
        timestamptz created_at
    }

    reset_tokens {
        text id PK
        text user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz consumed_at "nullable"
        timestamptz created_at
    }

    faculty_directory {
        text id PK
        text auth_account_id "nullable"
        text employee_id "nullable"
        text name
        text email "nullable"
        text department
        text role
        jsonb roles
        boolean is_teaching_hod
        text designation
        jsonb assigned_subjects
        jsonb assigned_sections
        jsonb expertise
        text account_status
        text employment_status
        boolean has_missing_employee_id
        timestamptz deleted_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    timetables {
        text id PK
        text employee_id
        text faculty_name
        text department
        text day
        int period "nullable"
        text start_time
        text end_time
        text subject
        text class_name
        text room "nullable"
        text year_of_study "nullable"
        text semester "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    leave_applications {
        text id PK
        text faculty_id
        text faculty_name
        text department
        text leave_date
        text leave_end_date "nullable"
        int duration_days
        text semester_id
        text semester_label "nullable"
        text timetable_semester "nullable"
        text leave_type
        text reason
        text supporting_doc_name "nullable"
        text supporting_doc_path "nullable"
        boolean salary_deduction_acknowledged
        jsonb cl_entitlement_snapshot "nullable"
        jsonb scl_entitlement_snapshot "nullable"
        text approval_status
        text approval_stage "nullable"
        boolean requires_independent_review
        text hod_decision "nullable"
        text hod_remarks
        text hod_action_by "nullable"
        timestamptz hod_action_at "nullable"
        text principal_decision "nullable"
        text principal_remarks
        text principal_action_by "nullable"
        timestamptz principal_action_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    affected_slots {
        text id PK
        text leave_application_id FK
        text timetable_entry_id "nullable"
        text date
        int period "nullable"
        text start_time
        text end_time
        text class_name
        text subject
        text room "nullable"
        text year_of_study "nullable"
        text semester "nullable"
    }

    cover_requests {
        text id PK
        text leave_application_id FK
        text class_slot_id
        text leave_date
        int period "nullable"
        text start_time
        text end_time
        text class_name
        text subject
        text department
        text requester_id
        text requester_name
        text substitute_id
        text substitute_name
        text status
        timestamptz created_at
        timestamptz responded_at "nullable"
    }

    cover_assignments {
        text id PK
        text leave_application_id FK
        text class_slot_id
        text leave_date
        int period "nullable"
        text start_time
        text end_time
        text class_name
        text subject
        text substitute_id
        text substitute_name
        timestamptz assigned_at
    }

    approval_history {
        text id PK
        text leave_application_id FK
        text action
        text actor
        text actor_role
        text remarks
        timestamptz timestamp
    }

    notifications {
        text id PK
        text recipient_id
        text type
        text title
        text message
        boolean read
        timestamptz timestamp
    }

    support_inquiries {
        text id PK
        text name
        text department
        text email
        text message
        timestamptz created_at
    }
```

> [!NOTE]
> Solid lines (`||--o{`) are **enforced PostgreSQL foreign keys** with `ON DELETE CASCADE`. Dotted lines (`||..o{`) are **logical references** enforced in the application layer (allowing soft-deletes, pending members without employee IDs, and historical snapshots to stay intact).

---

## 2. Individual Table Schemas

### Auth & Security Cluster

#### `users`
| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | — |
| 💎 UK | `employee_id` | `text` | NO | — |
| 💎 UK | `email` | `text` | NO | — |
| | `password_hash` | `text` | NO | — |
| | `name` | `text` | NO | — |
| | `designation` | `text` | NO | — |
| | `primary_role` | `text` | NO | — |
| | `roles` | `jsonb` | NO | — |
| | `is_teaching_hod` | `boolean` | NO | `false` |
| | `department` | `text` | YES | `NULL` |
| | `assigned_subjects` | `jsonb` | NO | — |
| | `assigned_sections` | `jsonb` | NO | — |
| | `is_protected_primary` | `boolean` | NO | `false` |
| | `account_status` | `text` | NO | `'Active'` |
| | `deleted_at` | `timestamptz` | YES | `NULL` |
| | `created_at` | `timestamptz` | NO | `now()` |
| | `updated_at` | `timestamptz` | NO | `@updatedAt` |

#### `refresh_tokens`
| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | `cuid()` |
| 🔗 FK | `user_id` → `users.id` (`CASCADE`) | `text` | NO | — |
| 💎 UK | `token_hash` | `text` | NO | — |
| | `expires_at` | `timestamptz` | NO | — |
| | `revoked_at` | `timestamptz` | YES | `NULL` |
| | `created_at` | `timestamptz` | NO | `now()` |

#### `otp_sessions`
| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | `cuid()` |
| 🔗 FK | `user_id` → `users.id` (`CASCADE`) | `text` | NO | — |
| | `identifier` | `text` | NO | — |
| 💎 UK | `session_token` | `text` | NO | — |
| | `otp_hash` | `text` | NO | — |
| | `attempts` | `int4` | NO | `0` |
| | `expires_at` | `timestamptz` | NO | — |
| | `resend_available_at` | `timestamptz` | NO | — |
| | `consumed_at` | `timestamptz` | YES | `NULL` |
| | `created_at` | `timestamptz` | NO | `now()` |

#### `reset_tokens`
| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | `cuid()` |
| 🔗 FK | `user_id` → `users.id` (`CASCADE`) | `text` | NO | — |
| 💎 UK | `token_hash` | `text` | NO | — |
| | `expires_at` | `timestamptz` | NO | — |
| | `consumed_at` | `timestamptz` | YES | `NULL` |
| | `created_at` | `timestamptz` | NO | `now()` |

---

### Directory & Timetable Cluster

#### `faculty_directory`
Indexes: `(department)`, `(employee_id)`.

| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | — |
| | `auth_account_id` | `text` | YES | `NULL` |
| 🔎 IDX | `employee_id` | `text` | YES | `NULL` |
| | `name` | `text` | NO | — |
| | `email` | `text` | YES | `NULL` |
| 🔎 IDX | `department` | `text` | NO | — |
| | `role` | `text` | NO | `'Faculty'` |
| | `roles` | `jsonb` | NO | — |
| | `is_teaching_hod` | `boolean` | NO | `false` |
| | `designation` | `text` | NO | — |
| | `assigned_subjects` | `jsonb` | NO | — |
| | `assigned_sections` | `jsonb` | NO | — |
| | `expertise` | `jsonb` | NO | — |
| | `account_status` | `text` | NO | `'Active'` |
| | `employment_status` | `text` | NO | `'Active'` |
| | `has_missing_employee_id` | `boolean` | NO | `false` |
| | `deleted_at` | `timestamptz` | YES | `NULL` |
| | `created_at` | `timestamptz` | NO | `now()` |
| | `updated_at` | `timestamptz` | NO | `@updatedAt` |

#### `timetables`
Indexes: `(department, day, semester)`, `(employee_id, day)`.

| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | — |
| 🔎 IDX | `employee_id` | `text` | NO | — |
| | `faculty_name` | `text` | NO | — |
| 🔎 IDX | `department` | `text` | NO | — |
| 🔎 IDX | `day` | `text` | NO | — |
| | `period` | `int4` | YES | `NULL` |
| | `start_time` | `text` | NO | — |
| | `end_time` | `text` | NO | — |
| | `subject` | `text` | NO | — |
| | `class_name` | `text` | NO | — |
| | `room` | `text` | YES | `NULL` |
| | `year_of_study` | `text` | YES | `NULL` |
| 🔎 IDX | `semester` | `text` | YES | `NULL` |
| | `created_at` | `timestamptz` | NO | `now()` |
| | `updated_at` | `timestamptz` | NO | `@updatedAt` |

---

### Leaves, Covers & Approvals Cluster

#### `leave_applications`
Indexes: `(faculty_id, semester_id)`, `(department, approval_status)`.

| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | — |
| 🔎 IDX | `faculty_id` | `text` | NO | — |
| | `faculty_name` | `text` | NO | — |
| 🔎 IDX | `department` | `text` | NO | — |
| | `leave_date` | `text` | NO | — |
| | `leave_end_date` | `text` | YES | `NULL` |
| | `duration_days` | `int4` | NO | `1` |
| 🔎 IDX | `semester_id` | `text` | NO | — |
| | `semester_label` | `text` | YES | `NULL` |
| | `timetable_semester` | `text` | YES | `NULL` |
| | `leave_type` | `text` | NO | — |
| | `reason` | `text` | NO | — |
| | `supporting_doc_name` | `text` | YES | `NULL` |
| | `supporting_doc_path` | `text` | YES | `NULL` |
| | `salary_deduction_acknowledged` | `boolean` | NO | `false` |
| | `cl_entitlement_snapshot` | `jsonb` | YES | `NULL` |
| | `scl_entitlement_snapshot` | `jsonb` | YES | `NULL` |
| 🔎 IDX | `approval_status` | `text` | NO | — |
| | `approval_stage` | `text` | YES | `NULL` |
| | `requires_independent_review` | `boolean` | NO | `false` |
| | `hod_decision` | `text` | YES | `NULL` |
| | `hod_remarks` | `text` | NO | `''` |
| | `hod_action_by` | `text` | YES | `NULL` |
| | `hod_action_at` | `timestamptz` | YES | `NULL` |
| | `principal_decision` | `text` | YES | `NULL` |
| | `principal_remarks` | `text` | NO | `''` |
| | `principal_action_by` | `text` | YES | `NULL` |
| | `principal_action_at` | `timestamptz` | YES | `NULL` |
| | `created_at` | `timestamptz` | NO | `now()` |
| | `updated_at` | `timestamptz` | NO | `@updatedAt` |

#### `affected_slots`
Indexes: `(leave_application_id)`.

| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | — |
| 🔗 FK | `leave_application_id` → `leave_applications.id` (`CASCADE`) | `text` | NO | — |
| | `timetable_entry_id` | `text` | YES | `NULL` |
| | `date` | `text` | NO | — |
| | `period` | `int4` | YES | `NULL` |
| | `start_time` | `text` | NO | — |
| | `end_time` | `text` | NO | — |
| | `class_name` | `text` | NO | — |
| | `subject` | `text` | NO | — |
| | `room` | `text` | YES | `NULL` |
| | `year_of_study` | `text` | YES | `NULL` |
| | `semester` | `text` | YES | `NULL` |

#### `cover_requests`
Indexes: `(substitute_id, status)`, `(leave_application_id)`.

| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | — |
| 🔗 FK | `leave_application_id` → `leave_applications.id` (`CASCADE`) | `text` | NO | — |
| | `class_slot_id` | `text` | NO | — |
| | `leave_date` | `text` | NO | — |
| | `period` | `int4` | YES | `NULL` |
| | `start_time` | `text` | NO | — |
| | `end_time` | `text` | NO | — |
| | `class_name` | `text` | NO | — |
| | `subject` | `text` | NO | — |
| | `department` | `text` | NO | — |
| | `requester_id` | `text` | NO | — |
| | `requester_name` | `text` | NO | — |
| 🔎 IDX | `substitute_id` | `text` | NO | — |
| | `substitute_name` | `text` | NO | — |
| 🔎 IDX | `status` | `text` | NO | `'Pending'` |
| | `created_at` | `timestamptz` | NO | `now()` |
| | `responded_at` | `timestamptz` | YES | `NULL` |

#### `cover_assignments`
Indexes: `(substitute_id, leave_date)`, `(leave_application_id)`.

| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | — |
| 🔗 FK | `leave_application_id` → `leave_applications.id` (`CASCADE`) | `text` | NO | — |
| | `class_slot_id` | `text` | NO | — |
| 🔎 IDX | `leave_date` | `text` | NO | — |
| | `period` | `int4` | YES | `NULL` |
| | `start_time` | `text` | NO | — |
| | `end_time` | `text` | NO | — |
| | `class_name` | `text` | NO | — |
| | `subject` | `text` | NO | — |
| 🔎 IDX | `substitute_id` | `text` | NO | — |
| | `substitute_name` | `text` | NO | — |
| | `assigned_at` | `timestamptz` | NO | `now()` |

#### `approval_history`
Indexes: `(leave_application_id)`.

| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | — |
| 🔗 FK | `leave_application_id` → `leave_applications.id` (`CASCADE`) | `text` | NO | — |
| | `action` | `text` | NO | — |
| | `actor` | `text` | NO | — |
| | `actor_role` | `text` | NO | — |
| | `remarks` | `text` | NO | `''` |
| | `timestamp` | `timestamptz` | NO | `now()` |

---

### Notifications & Support Cluster

#### `notifications`
Indexes: `(recipient_id, read)`.

| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | — |
| 🔎 IDX | `recipient_id` | `text` | NO | — |
| | `type` | `text` | NO | — |
| | `title` | `text` | NO | — |
| | `message` | `text` | NO | — |
| 🔎 IDX | `read` | `boolean` | NO | `false` |
| | `timestamp` | `timestamptz` | NO | `now()` |

#### `support_inquiries`
| Key | Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- | :--- |
| 🔑 PK | `id` | `text` | NO | `cuid()` |
| | `name` | `text` | NO | — |
| | `department` | `text` | NO | — |
| | `email` | `text` | NO | — |
| | `message` | `text` | NO | — |
| | `created_at` | `timestamptz` | NO | `now()` |
