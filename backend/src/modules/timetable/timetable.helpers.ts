export const WORKING_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export interface TimetableLike {
  id?: string;
  employeeId?: string | null;
  facultyName?: string | null;
  department?: string | null;
  day?: string | null;
  period?: number | string | null;
  startTime?: string | number | null;
  endTime?: string | number | null;
  subject?: string | null;
  className?: string | null;
  room?: string | null;
  yearOfStudy?: string | null;
  semester?: string | null;
}

export interface DirectoryLike {
  employeeId: string | null;
  name: string;
  department: string;
  hasMissingEmployeeId?: boolean;
  accountStatus?: string;
}

export interface NormalizedTimetableEntry {
  employeeId: string;
  facultyName: string;
  department: string;
  day: string;
  period: number;
  startTime: string;
  endTime: string;
  subject: string;
  className: string;
  room: string;
  yearOfStudy: string;
  semester: string;
}

export function timesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  return startA < endB && startB < endA;
}

export function normalizeDay(raw: unknown): string {
  const clean = String(raw ?? '').trim().toLowerCase();
  const map: Record<string, string> = {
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

export function normalizeTime(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';

  if (typeof raw === 'number' && !Number.isNaN(raw)) {
    const totalMinutes = Math.round((raw % 1) * 24 * 60);
    const hrs = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }

  const str = String(raw).trim();
  const match24 = str.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const h = Number(match24[1]);
    const m = Number(match24[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    return '';
  }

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

export function inferPeriod(startTime: string): number {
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

export function inferYearAndSemester(
  className = '',
  rawEntry: Pick<TimetableLike, 'yearOfStudy' | 'semester'> = {}
): { yearOfStudy: string; semester: string } {
  const explicitYear = String(rawEntry.yearOfStudy ?? '').trim();
  const explicitSem = String(rawEntry.semester ?? '').trim();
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
    return { yearOfStudy: explicitYear || '3rd Year', semester: explicitSem || '6th Semester' };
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

  return { yearOfStudy: explicitYear || '3rd Year', semester: explicitSem || '5th Semester' };
}

export function normalizeSubjectKey(rawSubject: string): string {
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
  return s.toUpperCase();
}

export function validateTimetableEntry(
  rawEntry: TimetableLike,
  opts: {
    department: string;
    facultyDirectory: DirectoryLike[];
    existingTimetables: Array<{
      id?: string;
      employeeId: string;
      day: string;
      startTime: string;
      endTime: string;
      className: string;
      subject: string;
      yearOfStudy?: string | null;
      semester?: string | null;
    }>;
    excludeId?: string | null;
  }
): {
  isValid: boolean;
  isDuplicate: boolean;
  isConflict: boolean;
  errors: string[];
  normalizedEntry: NormalizedTimetableEntry | null;
} {
  const errors: string[] = [];
  const employeeId = String(rawEntry.employeeId ?? '').trim();
  const entryDept = String(rawEntry.department ?? '').trim();
  const day = normalizeDay(rawEntry.day);
  const startTime = normalizeTime(rawEntry.startTime);
  const endTime = normalizeTime(rawEntry.endTime);
  const subject = String(rawEntry.subject ?? '').trim();
  const className = String(rawEntry.className ?? '').trim();
  const room = String(rawEntry.room ?? '').trim();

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

  const faculty = opts.facultyDirectory.find(
    (f) =>
      (f.employeeId || '').toLowerCase() === employeeId.toLowerCase() &&
      !f.hasMissingEmployeeId &&
      f.accountStatus !== 'Inactive'
  );

  if (employeeId && !faculty) {
    errors.push(`Faculty ID "${employeeId}" does not exist or is pending activation.`);
  } else if (faculty) {
    if (faculty.department !== opts.department) {
      errors.push(`${faculty.name} belongs to ${faculty.department}, not ${opts.department}.`);
    }
    if (entryDept && entryDept.toLowerCase() !== opts.department.toLowerCase()) {
      errors.push(`Department "${entryDept}" does not match ${opts.department}.`);
    }
  }

  const { yearOfStudy, semester } = inferYearAndSemester(className, rawEntry);

  let isDuplicate = false;
  let isConflict = false;

  if (errors.length === 0 && faculty && day && startTime && endTime) {
    const peers = opts.existingTimetables.filter(
      (item) =>
        item.id !== opts.excludeId &&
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
      isConflict = true;
      errors.push(
        `Duplicate entry already exists for ${faculty.name} on ${day} (${startTime}–${endTime}).`
      );
    } else {
      const overlap = peers.find((item) => {
        if (item.employeeId !== faculty.employeeId || item.day !== day) return false;
        if (!timesOverlap(startTime, endTime, item.startTime, item.endTime)) return false;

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
        isConflict = true;
        errors.push(
          `Time overlap for ${faculty.name} on ${day}: conflicts with ${overlap.className} ${overlap.subject} (${overlap.startTime}–${overlap.endTime}).`
        );
      }
    }
  }

  return {
    isValid: errors.length === 0,
    isDuplicate,
    isConflict,
    errors,
    normalizedEntry:
      errors.length === 0 && faculty && faculty.employeeId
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
        : null,
  };
}
