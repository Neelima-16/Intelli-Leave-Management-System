export const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'About', href: '#about' },
  { label: 'Features', href: '#features' },
  { label: 'Workflow', href: '#workflow' },
  { label: 'Contact', href: '#contact' },
];

export const CAMPUS_DEPARTMENTS = [
  'CSE',
  'ECE',
  'EEE',
  'MECH',
  'CIVIL',
  'IT',
  'AI & ML',
  'DATA SCIENCE',
  'MBA',
  'MCA',
  'BASIC SCIENCES',
];

export const INSTITUTION_STATS = [
  {
    value: '10',
    label: 'Active Class Sections',
    sub: 'CSE III-Year (Sem V & VI)',
    icon: 'Building2',
  },
  {
    value: '3 Tiers',
    label: 'Approval Hierarchy',
    sub: 'Faculty · HOD · Principal',
    icon: 'ShieldCheck',
  },
  {
    value: '100%',
    label: 'Class Continuity',
    sub: 'Verified peer lecture cover',
    icon: 'Users',
  },
  {
    value: '5 Stages',
    label: 'Tracked Workflow',
    sub: 'End-to-end digital ledger',
    icon: 'ClipboardCheck',
  },
];

export const ABOUT_GOVERNANCE_CARDS = [
  {
    icon: 'CalendarCheck2',
    title: 'Zero Disrupted Lectures',
    detail: 'Mandatory peer class-cover verification prior to departmental endorsement.',
  },
  {
    icon: 'Building2',
    title: 'Departmental Accountability',
    detail: 'HOD review aligned with active semester timetables and lab allocations.',
  },
  {
    icon: 'ShieldCheck',
    title: 'Executive Sanctioning',
    detail: 'Consolidated principal review queue with full contextual remarks.',
  },
  {
    icon: 'FileText',
    title: 'Transparent Ledger',
    detail: 'Timestamped leave records replacing manual paper registers.',
  },
];

export const INSTITUTION_ROLES = [
  {
    role: 'Faculty Member',
    tier: 'Stage 1 · Applicant & substitute',
    responsibility:
      'Submits digital leave applications, specifies affected lecture hours, and coordinates peer class-cover confirmations.',
  },
  {
    role: 'Head of Department (HOD)',
    tier: 'Stage 2 · Departmental verification',
    responsibility:
      'Audits department staffing levels, verifies substitute readiness for classes/labs, and endorses requests forward.',
  },
  {
    role: 'Principal',
    tier: 'Stage 3 · Institutional sanction',
    responsibility:
      'Reviews HOD-approved leave requests across all MIC College departments and issues final formal approval.',
  },
];

export const FEATURES_LIST = [
  {
    id: 'digital-leave',
    code: '01',
    title: 'Digital Leave Applications',
    tag: 'Faculty Portal',
    actor: 'Faculty Member',
    summary:
      'Structured online leave submission supporting Casual Leave, Special Casual Leave, and Leave with Salary Deduction with automatic class-cover mapping.',
    checkpoints: [
      'Select leave category, single-day or multi-day dates, and semester CL balance impact',
      'Attach academic reason and affected timetable periods',
      'Eliminate physical leave slips and manual register delays',
    ],
    icon: 'FileText',
  },
  {
    id: 'class-cover',
    code: '02',
    title: 'Automated Class Cover Coordination',
    tag: 'Academic Continuity',
    actor: 'Faculty & Substitute Peers',
    summary:
      'Facilitates seamless lecture substitution by linking affected timetable slots with consenting departmental colleagues before approval.',
    checkpoints: [
      'Map each scheduled lecture or lab session to a substitute faculty member',
      'Ensure peer confirmation before the application reaches the HOD',
      'Protect student instructional hours across every semester',
    ],
    icon: 'Users',
  },
  {
    id: 'department-management',
    code: '03',
    title: 'Department-wise Management',
    tag: 'Structured Hierarchy',
    actor: 'Academic Departments',
    summary:
      'Organizes faculty rosters, leave balances, and scheduled classes cleanly across individual MIC College academic departments.',
    checkpoints: [
      'Live portal demo covers CSE III-A to CSE III-F (Sem V) and CSE III/VI-A to CSE III/VI-D (Sem VI); designed to scale across ECE, EEE, MECH, CIVIL, MBA & MCA',
      'Clear visibility of concurrent faculty absences within a department',
      'Clean separation of departmental workflows and records',
    ],
    icon: 'Building2',
  },
  {
    id: 'hod-approval',
    code: '04',
    title: 'HOD Approval Workflow',
    tag: 'Department Review',
    actor: 'Head of Department',
    summary:
      'Empowers Heads of Department to inspect workload impact, confirm substitute coverage, and record departmental remarks.',
    checkpoints: [
      'Review pending departmental requests with verified class-cover status',
      'Record remarks, approve, or request timetable adjustments',
      'Route endorsed applications automatically to the Principal office',
    ],
    icon: 'ClipboardCheck',
  },
  {
    id: 'principal-approval',
    code: '05',
    title: 'Principal Final Approval',
    tag: 'Executive Sign-off',
    actor: 'Principal',
    summary:
      'Delivers consolidated HOD-verified requests to the Principal for transparent, single-click institutional authorization.',
    checkpoints: [
      'Cross-department overview of endorsed faculty leave applications',
      'Verify HOD clearance and class-cover completeness at a glance',
      'Issue final institutional sanction with official timestamp',
    ],
    icon: 'ShieldCheck',
  },
  {
    id: 'history-reports',
    code: '06',
    title: 'Leave History and Reports',
    tag: 'Audit & Analytics',
    actor: 'All Authorized Roles',
    summary:
      'Maintains searchable historical logs, approval timestamps, and department-level leave summaries for administrative review.',
    checkpoints: [
      'Track live status transitions across all 5 workflow stages',
      'Maintain complete semester-wise faculty leave ledgers',
      'Support institutional audits and academic administration reviews',
    ],
    icon: 'BarChart3',
  },
];

export const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Faculty applies for leave',
    actor: 'Faculty Member',
    description:
      'Submits leave dates, leave category, reason, and affected lecture hours through the digital application form.',
    icon: 'Send',
  },
  {
    step: '02',
    title: 'Class-cover arrangement',
    actor: 'Peer Coordination',
    description:
      'Designated substitute faculty members review and confirm coverage for scheduled lectures and lab sessions.',
    icon: 'CalendarCheck2',
  },
  {
    step: '03',
    title: 'HOD reviews and approves',
    actor: 'Head of Department',
    description:
      'Department Head verifies academic continuity, checks departmental staffing, and approves or forwards the request.',
    icon: 'UserCheck',
  },
  {
    step: '04',
    title: 'Principal gives final approval',
    actor: 'Principal Office',
    description:
      'Principal evaluates the HOD-endorsed application and issues final institutional sanction.',
    icon: 'Award',
  },
  {
    step: '05',
    title: 'Leave status updated',
    actor: 'System Ledger',
    description:
      'Final status is reflected immediately in the faculty leave ledger and departmental attendance records.',
    icon: 'CheckCircle2',
  },
];

export const DEMO_CONTACT_INFO = {
  officeTitle: 'Institutional Portal Helpdesk',
  institution: 'DVR & Dr. HS MIC College of Technology (Autonomous) · Academic Project Preview',
  email: 'support@intellileave-demo.edu',
  phone: '+91 (000) 245-8100',
  hours: 'Mon – Sat · 9:00 AM – 5:00 PM IST',
  address: 'Kanchikacherla, NTR District, Andhra Pradesh',
};

export const DEVELOPERS_LIST = [
  {
    id: 'kakulapati-neelima',
    name: 'Kakulapati Neelima',
    role: 'Team Lead',
    emblemTone: 'cobalt',
    links: {
      portfolio: 'https://the-neelima-portfolio.vercel.app/',
      github: 'https://github.com/Neelima-16',
      linkedin: 'https://www.linkedin.com/in/kakulapati-neelima',
    },
  },
];
