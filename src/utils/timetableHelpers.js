import { isApprovedStatus } from './leaveHelpers.js';

export const WORKING_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const REQUIRED_EXCEL_COLUMNS = [
  'Department',
  'Faculty ID',
  'Faculty Name',
  'Day',
  'Start Time',
  'End Time',
  'Subject',
  'Section',
  'Room',
];

export function timesOverlap(startA, endA, startB, endB) {
  return startA < endB && startB < endA;
}

export function normalizeDay(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  const map = {
    mon: 'Monday',
    monday: 'Monday',
    tue: 'Tuesday',
    tues: 'Tuesday',
    tuesday: 'Tuesday',
    wed: 'Wednesday',
    wednesday: 'Wednesday',
    thu: 'Thursday',
    thur: 'Thursday',
    thurs: 'Thursday',
    thursday: 'Thursday',
    fri: 'Friday',
    friday: 'Friday',
    sat: 'Saturday',
    saturday: 'Saturday',
  };
  return map[clean] || '';
}

export function normalizeTime(raw) {
  if (raw === null || raw === undefined || raw === '') return '';

  // Handle Excel fractional day serial numbers (e.g. 0.375 -> 09:00)
  if (typeof raw === 'number' && !Number.isNaN(raw)) {
    const totalMinutes = Math.round((raw % 1) * 24 * 60);
    const hrs = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }

  const str = String(raw).trim();
  // 24-hour HH:MM or H:MM
  const match24 = str.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const h = Number(match24[1]);
    const m = Number(match24[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    return '';
  }

  // 12-hour H:MM AM/PM
  const match12 = str.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    let h = Number(match12[1]);
    const m = Number(match12[2]);
    const meridiem = match12[3].toUpperCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) return '';
    if (meridiem === 'PM' && h !== 12) h += 12;
    if (meridiem === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  return '';
}

export function inferPeriod(startTime) {
  const [h, m = 0] = String(startTime || '09:00').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 1;
  const totalMinutes = h * 60 + m;
  if (totalMinutes < 10 * 60) return 1;
  if (totalMinutes < 11 * 60) return 2;
  if (totalMinutes < 12 * 60) return 3;
  if (totalMinutes < 13 * 60) return 4;
  if (totalMinutes < 14 * 60 + 30) return 5;
  if (totalMinutes < 15 * 60 + 20) return 6;
  if (totalMinutes < 16 * 60 + 10) return 7;
  return 8;
}

export function validateTimetableEntry(
  rawEntry,
  { department, facultyDirectory, existingTimetables, excludeId = null }
) {
  const errors = [];
  const employeeId = String(rawEntry.employeeId || '').trim();
  const entryDept = String(rawEntry.department || '').trim();
  const day = normalizeDay(rawEntry.day);
  const startTime = normalizeTime(rawEntry.startTime);
  const endTime = normalizeTime(rawEntry.endTime);
  const subject = String(rawEntry.subject || '').trim();
  const className = String(rawEntry.className || '').trim();
  const room = String(rawEntry.room || '').trim();

  if (!employeeId) errors.push('Faculty ID is required.');
  if (!entryDept) errors.push('Department is required.');
  if (!day) errors.push('Day must be Monday–Saturday.');
  if (!startTime) errors.push('Valid Start Time (HH:MM) is required.');
  if (!endTime) errors.push('Valid End Time (HH:MM) is required.');
  if (!subject) errors.push('Subject is required.');
  if (!className) errors.push('Section is required.');
  if (!room) errors.push('Room number is required.');

  if (startTime && endTime && endTime <= startTime) {
    errors.push('End Time must be later than Start Time.');
  }

  const faculty = facultyDirectory.find(
    (f) => (f.employeeId || '').toLowerCase() === employeeId.toLowerCase()
  );

  if (employeeId && !faculty) {
    errors.push(`Faculty ID "${employeeId}" does not exist in directory.`);
  } else if (faculty) {
    if (faculty.department !== department) {
      errors.push(`${faculty.name} belongs to ${faculty.department}, not ${department}.`);
    }
    if (entryDept && entryDept.toLowerCase() !== department.toLowerCase()) {
      errors.push(`Department "${entryDept}" does not match ${department}.`);
    }
  }

  const { yearOfStudy, semester } = inferYearAndSemester(className, rawEntry);

  let isDuplicate = false;
  if (errors.length === 0 && faculty && day && startTime && endTime) {
    const peers = existingTimetables.filter(
      (item) =>
        item.id !== excludeId &&
        (!semester || inferYearAndSemester(item.className, item).semester === semester)
    );
    const incomingIsRemedial = /\(remedial\)/i.test(subject);
    const incomingSubjectKey = normalizeSubjectKey(subject);

    const exactDuplicate = peers.find(
      (item) =>
        item.employeeId === faculty.employeeId &&
        item.day === day &&
        item.startTime === startTime &&
        item.endTime === endTime &&
        item.className.toLowerCase() === className.toLowerCase() &&
        item.subject.toLowerCase() === subject.toLowerCase()
    );

    if (exactDuplicate) {
      isDuplicate = true;
      errors.push(`Duplicate entry already exists for ${faculty.name} on ${day} (${startTime}–${endTime}).`);
    } else {
      const overlap = peers.find((item) => {
        if (item.employeeId !== faculty.employeeId || item.day !== day) return false;
        if (!timesOverlap(startTime, endTime, item.startTime, item.endTime)) return false;

        // Combined Period 8 Remedial sessions share the same teacher/time/subject across multiple sections
        const peerIsRemedial = /\(remedial\)/i.test(item.subject || '');
        const sameCombinedRemedial =
          incomingIsRemedial &&
          peerIsRemedial &&
          Boolean(incomingSubjectKey) &&
          incomingSubjectKey === normalizeSubjectKey(item.subject) &&
          startTime === item.startTime &&
          endTime === item.endTime &&
          item.className.toLowerCase() !== className.toLowerCase();

        return !sameCombinedRemedial;
      });
      if (overlap) {
        errors.push(
          `Time overlap for ${faculty.name} on ${day}: conflicts with ${overlap.className} ${overlap.subject} (${overlap.startTime}–${overlap.endTime}).`
        );
      }
    }
  }

  const normalizedEntry =
    errors.length === 0 && faculty
      ? {
          employeeId: faculty.employeeId,
          facultyName: faculty.name,
          department: faculty.department,
          day,
          period: rawEntry.period ? Number(rawEntry.period) : inferPeriod(startTime),
          startTime,
          endTime,
          subject,
          className,
          room,
          yearOfStudy,
          semester,
        }
      : null;

  return {
    isValid: errors.length === 0,
    isDuplicate,
    errors,
    normalizedEntry,
    facultyName: faculty?.name || String(rawEntry.facultyName || ''),
  };
}

export async function downloadSampleTimetableTemplate(departmentName = 'Computer Science and Engineering') {
  const XLSX = await import('xlsx');
  const sampleRows = [
    {
      Department: departmentName,
      'Faculty ID': '2159',
      'Faculty Name': 'Ms. Ch. Sai Sirisha',
      Day: 'Monday',
      'Start Time': '14:30',
      'End Time': '15:20',
      Subject: 'Operating Systems (OS)',
      Section: 'CSE III-C',
      Room: 'LH-203',
    },
    {
      Department: departmentName,
      'Faculty ID': '2018',
      'Faculty Name': 'Mr. Y. Siva Prasad',
      Day: 'Tuesday',
      'Start Time': '13:40',
      'End Time': '14:30',
      Subject: 'Database Management Systems (DBMS)',
      Section: 'CSE III-D',
      Room: 'CSE-Lab-2',
    },
    {
      Department: departmentName,
      'Faculty ID': '2071',
      'Faculty Name': 'Ms. Ch. Ravali',
      Day: 'Wednesday',
      'Start Time': '10:00',
      'End Time': '11:00',
      Subject: 'Software Engineering (SE)',
      Section: 'CSE III-A',
      Room: 'LH-206',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
    header: REQUIRED_EXCEL_COLUMNS,
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Timetable');
  XLSX.writeFile(workbook, 'MIC_Timetable_Template.xlsx');
}

export async function parseTimetableExcelFile(
  file,
  { department, facultyDirectory, existingTimetables, replaceExisting = false }
) {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    return {
      missingColumns: REQUIRED_EXCEL_COLUMNS,
      totalFound: 0,
      validRows: [],
      invalidRows: [],
      duplicateRows: [],
      previewRows: [],
    };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const headerMatrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  const rawHeaders = (headerMatrix[0] || []).map((h) => String(h).trim());

  const headerLookup = new Map();
  rawHeaders.forEach((h) => headerLookup.set(h.toLowerCase(), h));

  const missingColumns = REQUIRED_EXCEL_COLUMNS.filter(
    (col) => !headerLookup.has(col.toLowerCase())
  );

  if (missingColumns.length > 0) {
    return {
      missingColumns,
      totalFound: 0,
      validRows: [],
      invalidRows: [],
      duplicateRows: [],
      previewRows: [],
    };
  }

  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  const getCell = (row, colName) => {
    const actualKey = headerLookup.get(colName.toLowerCase());
    return actualKey ? row[actualKey] : '';
  };

  const baselineTimetables = replaceExisting
    ? existingTimetables.filter((t) => {
        const fac = facultyDirectory.find((f) => f.employeeId === t.employeeId);
        return (t.department || fac?.department) !== department;
      })
    : [...existingTimetables];

  const stagedValidEntries = [];
  const validRows = [];
  const invalidRows = [];
  const duplicateRows = [];
  const previewRows = [];

  rows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2;
    const candidate = {
      department: getCell(rawRow, 'Department'),
      employeeId: getCell(rawRow, 'Faculty ID'),
      facultyName: getCell(rawRow, 'Faculty Name'),
      day: getCell(rawRow, 'Day'),
      startTime: getCell(rawRow, 'Start Time'),
      endTime: getCell(rawRow, 'End Time'),
      subject: getCell(rawRow, 'Subject'),
      className: getCell(rawRow, 'Section'),
      room: getCell(rawRow, 'Room'),
      semester: getCell(rawRow, 'Semester'),
    };

    const result = validateTimetableEntry(candidate, {
      department,
      facultyDirectory,
      existingTimetables: [...baselineTimetables, ...stagedValidEntries],
    });

    const previewItem = {
      rowNumber,
      department: String(candidate.department || ''),
      employeeId: String(candidate.employeeId || ''),
      facultyName: result.facultyName || String(candidate.facultyName || ''),
      day: normalizeDay(candidate.day) || String(candidate.day || ''),
      startTime: normalizeTime(candidate.startTime) || String(candidate.startTime || ''),
      endTime: normalizeTime(candidate.endTime) || String(candidate.endTime || ''),
      subject: String(candidate.subject || ''),
      className: String(candidate.className || ''),
      room: String(candidate.room || ''),
      isValid: result.isValid,
      isDuplicate: result.isDuplicate,
      errors: result.errors,
      normalizedEntry: result.normalizedEntry,
    };

    previewRows.push(previewItem);

    if (result.isValid && result.normalizedEntry) {
      const stagedItem = {
        ...result.normalizedEntry,
        id: `TT-${Date.now()}-${rowNumber}`,
      };
      stagedValidEntries.push(stagedItem);
      validRows.push(stagedItem);
    } else if (result.isDuplicate) {
      duplicateRows.push(previewItem);
    } else {
      invalidRows.push(previewItem);
    }
  });

  return {
    missingColumns: [],
    totalFound: rows.length,
    validRows,
    invalidRows,
    duplicateRows,
    previewRows,
  };
}

export const RECOMMENDATION_PRIORITIES = {
  1: {
    level: 1,
    shortLabel: 'Priority 1 – Same Section',
    tone: 'approved',
  },
  2: {
    level: 2,
    shortLabel: 'Priority 2 – Same Subject',
    tone: 'info',
  },
  3: {
    level: 3,
    shortLabel: 'Priority 3 – Other Available CSE Faculty',
    tone: 'pending',
  },
};

export function inferYearAndSemester(className = '', rawEntry = {}) {
  const explicitYear = String(rawEntry?.yearOfStudy || '').trim();
  const explicitSem = String(rawEntry?.semester || '').trim();
  if (explicitYear && explicitSem) {
    return { yearOfStudy: explicitYear, semester: explicitSem };
  }

  const normalizedClass = String(className || '').trim().toUpperCase();
  if (
    /III\s*\/\s*VI\b/.test(normalizedClass) ||
    /SEM[\s-]*VI\b/.test(normalizedClass) ||
    /6TH\s*SEM/.test(normalizedClass) ||
    /VI\s*SEM/.test(normalizedClass)
  ) {
    return {
      yearOfStudy: explicitYear || '3rd Year',
      semester: explicitSem || '6th Semester',
    };
  }
  if (/IV\s*\/\s*VIII\b/.test(normalizedClass)) {
    return { yearOfStudy: explicitYear || '4th Year', semester: explicitSem || '8th Semester' };
  }
  if (/IV\s*\/\s*VII\b/.test(normalizedClass)) {
    return { yearOfStudy: explicitYear || '4th Year', semester: explicitSem || '7th Semester' };
  }
  if (/II\s*\/\s*IV\b/.test(normalizedClass)) {
    return { yearOfStudy: explicitYear || '2nd Year', semester: explicitSem || '4th Semester' };
  }
  if (/II\s*\/\s*III\b/.test(normalizedClass)) {
    return { yearOfStudy: explicitYear || '2nd Year', semester: explicitSem || '3rd Semester' };
  }
  if (/I\s*\/\s*II\b/.test(normalizedClass)) {
    return { yearOfStudy: explicitYear || '1st Year', semester: explicitSem || '2nd Semester' };
  }

  return {
    yearOfStudy: explicitYear || '3rd Year',
    semester: explicitSem || '5th Semester',
  };
}

export function normalizeSubjectKey(rawSubject) {
  const s = String(rawSubject || '')
    .replace(/\(\*T\)/gi, '')
    .replace(/\(Remedial\)/gi, '')
    .trim()
    .toLowerCase();

  if (!s) return '';
  if (s.includes('mefa') || s.includes('managerial economics')) return 'MEFA';
  if (
    s.includes('p&s') ||
    s.includes('probability & statistics') ||
    s.includes('probability and statistics')
  ) {
    return 'P&S';
  }
  if (s.includes('operating systems') || s === 'os' || s.startsWith('os ')) return 'OS';
  if (s.includes('dbms') || s.includes('database management systems')) return 'DBMS';
  if (s.includes('software project management') || /\bspm\b/.test(s)) return 'SPM';
  if (s.includes('software engineering') || s === 'se' || s.startsWith('se ')) return 'SE';
  if (s.includes('full stack development') || s.includes('fsd')) return 'FSD-I';
  if (s.includes('design thinking') || s.includes('dti')) return 'DTI';
  if (s.includes('compiler design') || /\bcd\b/.test(s)) return 'CD';
  if (s.includes('cloud computing') || /\bcc\b/.test(s)) return 'CC';
  if (s.includes('cryptography') || /\bcns\b/.test(s)) return 'CNS';
  if (s.includes('machine learning') || /\bml\b/.test(s)) return 'ML';
  if (s.includes('principles of communications') || /\bpoc\b/.test(s)) return 'POC';
  if (s.includes('soft skills') || /\bss\b/.test(s)) return 'SS';
  if (
    s.includes('tpw-ipr') ||
    s.includes('tpw & ipr') ||
    /\btpw\b/.test(s) ||
    /\bipr\b/.test(s) ||
    s.includes('technical paper')
  ) {
    return 'TPW-IPR';
  }
  if (/pt[\s\u2013\u2014-]*qr\b/.test(s) || s.includes('quantitative')) return 'PT-QR';
  if (/pt[\s\u2013\u2014-]*cs\b/.test(s) || s.includes('communication skills')) return 'PT-CS';
  if (
    /pt[\s\u2013\u2014-]*c\b/.test(s) ||
    s.includes('placement training – coding') ||
    s.includes('placement training - coding')
  ) {
    return 'PT-C';
  }
  return s.toUpperCase();
}

export function buildSubstituteRecommendations({
  requesterId,
  requesterDept,
  leaveDate,
  dayName,
  slot,
  facultyDirectory = [],
  timetables = [],
  coverAssignments = [],
  leaveApplications = [],
}) {
  const seenIds = new Set();
  const eligiblePeers = [];

  facultyDirectory.forEach((person) => {
    const isTeachingCapable =
      person.role === 'Faculty' ||
      person.isTeachingHod ||
      (Array.isArray(person.roles) && person.roles.includes('Faculty'));
    const status = person.accountStatus || person.employmentStatus || 'Active';

    if (
      person.department === requesterDept &&
      Boolean(person.employeeId) &&
      !person.hasMissingEmployeeId &&
      status === 'Active' &&
      isTeachingCapable &&
      person.employeeId !== requesterId &&
      !seenIds.has(person.employeeId)
    ) {
      seenIds.add(person.employeeId);
      eligiblePeers.push(person);
    }
  });

  const targetSemester =
    slot?.className || slot?.semester
      ? inferYearAndSemester(slot?.className, slot).semester
      : null;
  const semesterTimetables = targetSemester
    ? timetables.filter((t) => inferYearAndSemester(t.className, t).semester === targetSemester)
    : timetables;

  const targetSubjectKey = normalizeSubjectKey(slot?.subject);
  const available = [];
  const unavailable = [];

  eligiblePeers.forEach((colleague) => {
    const timetableConflict = semesterTimetables.find(
      (t) =>
        t.employeeId === colleague.employeeId &&
        t.day === dayName &&
        timesOverlap(t.startTime, t.endTime, slot.startTime, slot.endTime)
    );

    if (timetableConflict) {
      unavailable.push({
        ...colleague,
        availabilityStatus: 'Busy (Scheduled Class)',
        reason: `Teaching ${timetableConflict.className} (${timetableConflict.subject}) from ${timetableConflict.startTime}–${timetableConflict.endTime}`,
      });
      return;
    }

    const coverConflict = coverAssignments.find(
      (ca) =>
        ca.substituteId === colleague.employeeId &&
        ca.leaveDate === leaveDate &&
        ((slot.id && ca.classSlotId === slot.id) ||
          timesOverlap(ca.startTime, ca.endTime, slot.startTime, slot.endTime))
    );

    if (coverConflict) {
      unavailable.push({
        ...colleague,
        availabilityStatus: 'Busy (Accepted Cover)',
        reason: `Already accepted cover for ${coverConflict.className} (${coverConflict.subject}, ${coverConflict.startTime}–${coverConflict.endTime})`,
      });
      return;
    }

    const onApprovedLeave = leaveApplications.find((app) => {
      if (app.facultyId !== colleague.employeeId || !isApprovedStatus(app.approvalStatus)) {
        return false;
      }
      const start = app.leaveDate;
      const end = app.leaveEndDate || app.leaveDate;
      return Boolean(start && leaveDate >= start && leaveDate <= end);
    });

    if (onApprovedLeave) {
      unavailable.push({
        ...colleague,
        availabilityStatus: 'Unavailable (Approved Leave)',
        reason: `On approved leave on ${leaveDate} (${onApprovedLeave.id})`,
      });
      return;
    }

    // Classify Priority 1 (Same Section, Different Subject), Priority 2 (Same Subject, Different Section), or Priority 3
    const colleagueSlots = semesterTimetables.filter(
      (t) => t.employeeId === colleague.employeeId
    );
    const liveSections = colleagueSlots.map((t) => t.className).filter(Boolean);
    const derivedSections = Array.from(
      new Set([...liveSections, ...(colleague.assignedSections || [])].filter(Boolean))
    );
    const liveSubjects = colleagueSlots.map((t) => t.subject).filter(Boolean);
    const derivedSubjects = Array.from(
      new Set([...(colleague.assignedSubjects || []), ...liveSubjects].filter(Boolean))
    );

    const sameSectionDifferentSubjectEntries = colleagueSlots.filter(
      (t) =>
        t.className === slot.className &&
        normalizeSubjectKey(t.subject) !== targetSubjectKey
    );

    const sameSubjectOtherSectionEntries = colleagueSlots.filter(
      (t) =>
        t.className !== slot.className &&
        normalizeSubjectKey(t.subject) === targetSubjectKey
    );

    let priorityLevel = 3;
    let recommendationReason = `Active CSE faculty member free during ${slot.startTime}–${slot.endTime} with no timetable, cover, or leave conflicts.`;

    if (sameSectionDifferentSubjectEntries.length > 0) {
      const subjectNames = Array.from(
        new Set(
          sameSectionDifferentSubjectEntries.map((t) =>
            String(t.subject || '')
              .replace(/\(\*T\)/gi, '')
              .replace(/\(Remedial\)/gi, '')
              .trim()
          )
        )
      );
      priorityLevel = 1;
      recommendationReason = `Teaches ${subjectNames.join(', ')} in ${slot.className} and is completely free during ${slot.startTime}–${slot.endTime}.`;
    } else if (
      sameSectionDifferentSubjectEntries.length === 0 &&
      (colleague.assignedSections || []).includes(slot.className) &&
      !(colleague.assignedSubjects || []).some(
        (s) => normalizeSubjectKey(s) === targetSubjectKey
      )
    ) {
      priorityLevel = 1;
      recommendationReason = `Assigned to ${slot.className} (${derivedSubjects.join(', ')}) and free during ${slot.startTime}–${slot.endTime}.`;
    } else if (sameSubjectOtherSectionEntries.length > 0) {
      const otherSections = Array.from(
        new Set(sameSubjectOtherSectionEntries.map((t) => t.className))
      );
      priorityLevel = 2;
      recommendationReason = `Teaches ${slot.subject} in ${otherSections.join(', ')} and is free during ${slot.startTime}–${slot.endTime}.`;
    } else if (
      (colleague.assignedSubjects || []).some(
        (s) => normalizeSubjectKey(s) === targetSubjectKey
      )
    ) {
      const otherSecs = derivedSections.filter((sec) => sec !== slot.className);
      priorityLevel = 2;
      recommendationReason = `Teaches ${slot.subject} (${otherSecs.length > 0 ? otherSecs.join(', ') : 'CSE'}) and is free during ${slot.startTime}–${slot.endTime}.`;
    }

    const priorityMeta = RECOMMENDATION_PRIORITIES[priorityLevel];

    available.push({
      ...colleague,
      expertise: derivedSubjects,
      assignedSubjects: derivedSubjects,
      assignedSections: derivedSections,
      availabilityStatus: 'Available (Free Slot)',
      priorityLevel,
      priorityLabel: priorityMeta.shortLabel,
      priorityTone: priorityMeta.tone,
      recommendationReason,
    });
  });

  available.sort(
    (a, b) => a.priorityLevel - b.priorityLevel || a.name.localeCompare(b.name)
  );

  const tierCounts = {
    1: available.filter((c) => c.priorityLevel === 1).length,
    2: available.filter((c) => c.priorityLevel === 2).length,
    3: available.filter((c) => c.priorityLevel === 3).length,
  };

  const primaryTier =
    tierCounts[1] > 0 ? 1 : tierCounts[2] > 0 ? 2 : tierCounts[3] > 0 ? 3 : null;

  return {
    available,
    unavailable,
    tierCounts,
    primaryTier,
  };
}
