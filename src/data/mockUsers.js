import { FACULTY_DIRECTORY } from './institutionalData.js';

// Frontend Demonstration Credentials Only — No Backend Authentication
// Do not use in production. Actual authentication and authorization belong on the server.

export const ROLES = {
  FACULTY: 'Faculty',
  HOD: 'HOD',
  PRINCIPAL: 'Principal',
};

export const ROLE_DASHBOARD_PATHS = {
  [ROLES.FACULTY]: '/faculty/dashboard',
  [ROLES.HOD]: '/hod/dashboard',
  [ROLES.PRINCIPAL]: '/principal/dashboard',
};

const cseHodRecord = FACULTY_DIRECTORY.find(
  (member) => member.employeeId === '1382'
);

export const PRIMARY_ROLE_ACCOUNTS = [
  {
    id: 'usr-hod-1382',
    employeeId: '1382',
    email: cseHodRecord?.email || 'prasad.1382@mictech.edu.in',
    password: 'CSE@1382',
    name: cseHodRecord?.name || 'Dr. D. Prasad',
    designation:
      cseHodRecord?.designation || 'Head of Department (CSE) & Faculty Member',
    role: ROLES.HOD,
    roles: [ROLES.HOD, ROLES.FACULTY],
    isTeachingHod: true,
    department: 'Computer Science and Engineering',
    assignedSubjects: cseHodRecord?.assignedSubjects || [
      'Design Thinking and Innovation (DTI)',
    ],
    assignedSections: cseHodRecord?.assignedSections || ['CSE III-C'],
    accountStatus: 'Active',
    isPrimaryDemo: true,
  },
  {
    id: 'usr-pri-001',
    employeeId: 'MIC-PRI-001',
    email: 'principal@mictech.edu.in',
    password: 'Principal@123',
    name: 'Dr. T. Vamsee Kiran',
    designation: 'Principal',
    role: ROLES.PRINCIPAL,
    roles: [ROLES.PRINCIPAL],
    isTeachingHod: false,
    department: null,
    assignedSubjects: ['Institutional Governance'],
    assignedSections: ['All Departments'],
    accountStatus: 'Active',
    isPrimaryDemo: true,
  },
];

// Generate one login account per unique CSE teaching faculty (excluding Dr. D. Prasad who already has dual HOD+Faculty entry above)
export const CSE_INDIVIDUAL_FACULTY_ACCOUNTS = FACULTY_DIRECTORY.filter(
  (member) =>
    member.department === 'Computer Science and Engineering' &&
    Boolean(member.employeeId) &&
    !member.hasMissingEmployeeId &&
    member.employeeId !== '1382'
).map((member) => ({
  id: `usr-cse-${member.employeeId}`,
  employeeId: member.employeeId,
  email: member.email,
  password: `CSE@${member.employeeId}`,
  name: member.name,
  designation: member.designation,
  role: ROLES.FACULTY,
  roles: [ROLES.FACULTY],
  isTeachingHod: false,
  department: member.department,
  assignedSubjects: member.assignedSubjects || [],
  assignedSections: member.assignedSections || [],
  accountStatus: member.accountStatus || 'Active',
  isPrimaryDemo: false,
}));

export const MOCK_USERS = [
  ...PRIMARY_ROLE_ACCOUNTS,
  ...CSE_INDIVIDUAL_FACULTY_ACCOUNTS,
];

// Backward-compatible alias for DemoCredentials quick cards
export const PRESERVED_ACCOUNTS = PRIMARY_ROLE_ACCOUNTS;
