import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CollapseTd } from '../../../components/common/CollapseTd';
import { Modal } from '../../../components/common/Modal';
import { DashboardShell } from '../../../components/dashboard/DashboardShell';
import { buildHodNavItems } from '../../../components/dashboard/hodNav';
import { ExcelTimetableImport } from '../../../components/timetable/ExcelTimetableImport';
import { useAuth } from '../../../context/AuthContext';
import { useLeaveManagement } from '../../../context/LeaveManagementContext';
import { inferYearAndSemester, WORKING_DAYS } from '../../../utils/timetableHelpers';
import { isPendingHodQueueStatus } from '../../../utils/leaveHelpers';

const EMPTY_FORM = {
  employeeId: '',
  facultyName: '',
  day: 'Monday',
  startTime: '10:00',
  endTime: '11:00',
  subject: '',
  className: '',
  room: '',
  yearOfStudy: '3rd Year',
  semester: '5th Semester',
};

export function DepartmentTimetablePage() {
  const { user } = useAuth();
  const {
    facultyDirectory,
    timetables,
    leaveApplications,
    notifications,
    addTimetableEntry,
    updateTimetableEntry,
    deleteTimetableEntry,
    importTimetableEntries,
  } = useLeaveManagement();

  const [activeTab, setActiveTab] = useState('manual');
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'weekly'
  const [searchQuery, setSearchQuery] = useState('');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [dayFilter, setDayFilter] = useState('ALL');
  const [semesterFilter, setSemesterFilter] = useState('ALL');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [tablePage, setTablePage] = useState(1);

  const TIMETABLE_PAGE_SIZE = 25;

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState(null);
  const [collapsingEntryIds, setCollapsingEntryIds] = useState(() => new Set());
  const [banner, setBanner] = useState({ type: '', text: '' });

  const deptFaculty = useMemo(
    () =>
      facultyDirectory.filter(
        (f) =>
          f.department === user?.department &&
          (f.role === 'Faculty' || f.isTeachingHod || f.roles?.includes('Faculty'))
      ),
    [facultyDirectory, user?.department]
  );

  const selectableFaculty = useMemo(
    () => deptFaculty.filter((f) => Boolean(f.employeeId) && !f.hasMissingEmployeeId),
    [deptFaculty]
  );

  const deptFacultyMap = useMemo(() => {
    const map = new Map();
    deptFaculty.forEach((f) => {
      if (f.employeeId) map.set(f.employeeId, f);
    });
    return map;
  }, [deptFaculty]);

  const deptTimetable = useMemo(
    () =>
      timetables
        .filter((entry) => {
          const fac = entry.employeeId ? deptFacultyMap.get(entry.employeeId) : null;
          return (entry.department || fac?.department) === user?.department;
        })
        .map((entry) => {
          const meta = inferYearAndSemester(entry.className, entry);
          return {
            ...entry,
            yearOfStudy: meta.yearOfStudy,
            semester: meta.semester,
            facultyName:
              (entry.employeeId ? deptFacultyMap.get(entry.employeeId)?.name : '') ||
              entry.facultyName ||
              entry.employeeId ||
              'Employee ID Pending',
          };
        }),
    [deptFacultyMap, timetables, user?.department]
  );

  const semesterOptions = useMemo(
    () => Array.from(new Set(deptTimetable.map((t) => t.semester).filter(Boolean))).sort(),
    [deptTimetable]
  );
  const sectionOptions = useMemo(
    () => Array.from(new Set(deptTimetable.map((t) => t.className))).sort(),
    [deptTimetable]
  );
  const subjectOptions = useMemo(
    () => Array.from(new Set(deptTimetable.map((t) => t.subject))).sort(),
    [deptTimetable]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deptTimetable
      .filter((entry) => {
        if (facultyFilter !== 'ALL' && entry.employeeId !== facultyFilter) return false;
        if (dayFilter !== 'ALL' && entry.day !== dayFilter) return false;
        if (semesterFilter !== 'ALL' && entry.semester !== semesterFilter) return false;
        if (sectionFilter !== 'ALL' && entry.className !== sectionFilter) return false;
        if (subjectFilter !== 'ALL' && entry.subject !== subjectFilter) return false;
        if (q) {
          const match =
            entry.facultyName.toLowerCase().includes(q) ||
            entry.employeeId.toLowerCase().includes(q) ||
            entry.subject.toLowerCase().includes(q) ||
            entry.className.toLowerCase().includes(q) ||
            entry.semester.toLowerCase().includes(q) ||
            entry.yearOfStudy.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          WORKING_DAYS.indexOf(a.day) - WORKING_DAYS.indexOf(b.day) ||
          a.startTime.localeCompare(b.startTime) ||
          a.className.localeCompare(b.className)
      );
  }, [
    dayFilter,
    deptTimetable,
    facultyFilter,
    searchQuery,
    sectionFilter,
    semesterFilter,
    subjectFilter,
  ]);

  useEffect(() => {
    setTablePage(1);
  }, [
    dayFilter,
    facultyFilter,
    searchQuery,
    sectionFilter,
    semesterFilter,
    subjectFilter,
    viewMode,
  ]);

  const totalTablePages = Math.max(1, Math.ceil(filteredEntries.length / TIMETABLE_PAGE_SIZE));
  const safeTablePage = Math.min(tablePage, totalTablePages);
  const paginatedEntries = useMemo(() => {
    const start = (safeTablePage - 1) * TIMETABLE_PAGE_SIZE;
    return filteredEntries.slice(start, start + TIMETABLE_PAGE_SIZE);
  }, [filteredEntries, safeTablePage]);

  const pendingApprovalsCount = leaveApplications.filter(
    (a) => a.department === user?.department && isPendingHodQueueStatus(a.approvalStatus)
  ).length;
  const unreadNotifications = notifications.filter(
    (n) => n.recipientId === user?.employeeId && !n.read
  ).length;
  const navItems = buildHodNavItems({ pendingApprovalsCount, unreadNotifications });

  const openAddForm = () => {
    const defaultFac = selectableFaculty[0];
    setEditingId(null);
    setFormData({
      ...EMPTY_FORM,
      employeeId: defaultFac?.employeeId || '',
      facultyName: defaultFac?.name || '',
    });
    setShowForm(true);
    setActiveTab('manual');
    setBanner({ type: '', text: '' });
  };

  const openEditForm = (entry) => {
    const meta = inferYearAndSemester(entry.className, entry);
    setEditingId(entry.id);
    setFormData({
      employeeId: entry.employeeId,
      facultyName: entry.facultyName,
      day: entry.day,
      startTime: entry.startTime,
      endTime: entry.endTime,
      subject: entry.subject,
      className: entry.className,
      room: entry.room || 'LH-101',
      yearOfStudy: meta.yearOfStudy,
      semester: meta.semester,
    });
    setShowForm(true);
    setActiveTab('manual');
    setBanner({ type: '', text: '' });
  };

  const handleFacultySelect = (employeeId) => {
    const fac = deptFacultyMap.get(employeeId);
    setFormData((prev) => ({
      ...prev,
      employeeId,
      facultyName: fac?.name || '',
    }));
  };

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    setBanner({ type: '', text: '' });

    const payload = {
      ...formData,
      department: user.department,
    };

    const res = editingId
      ? await updateTimetableEntry({ hodUser: user, entryId: editingId, updates: payload })
      : await addTimetableEntry({ hodUser: user, entry: payload });

    if (!res.ok) {
      setBanner({ type: 'error', text: res.message });
      return;
    }

    setShowForm(false);
    setEditingId(null);
    setBanner({
      type: 'success',
      text: editingId
        ? 'Timetable entry updated and synced with class-cover availability.'
        : 'New timetable entry added and synced with class-cover availability.',
    });
  };

  const confirmDelete = () => {
    if (!pendingDeleteEntry) return;
    const targetEntry = pendingDeleteEntry;
    setPendingDeleteEntry(null);

    const finalizeDelete = async () => {
      const res = await deleteTimetableEntry({
        hodUser: user,
        entryId: targetEntry.id,
      });
      if (!res.ok) {
        setBanner({ type: 'error', text: res.message });
      } else {
        setBanner({
          type: 'success',
          text: `Deleted timetable entry: ${targetEntry.facultyName} — ${targetEntry.className} ${targetEntry.subject} (${targetEntry.day}).`,
        });
      }
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      finalizeDelete();
      return;
    }

    setCollapsingEntryIds((prev) => new Set(prev).add(targetEntry.id));
    window.setTimeout(() => {
      finalizeDelete();
      setCollapsingEntryIds((prev) => {
        const next = new Set(prev);
        next.delete(targetEntry.id);
        return next;
      });
    }, 300);
  };

  return (
    <DashboardShell
      welcomeTitle="Department Timetable Management"
      welcomeSubtitle={`Manage ${user?.department} schedules manually or via Excel upload. Changes immediately update faculty leave & class-cover availability.`}
      navItems={navItems}
      primaryAction={{
        label: 'Add Timetable Entry',
        icon: <Plus size={16} aria-hidden="true" />,
        onClick: openAddForm,
      }}
    >
      {banner.text && (
        <div
          className={`dash-action-notice ${
            banner.type === 'error' ? 'dash-action-notice--error' : 'dash-action-notice--success'
          }`}
          role={banner.type === 'error' ? 'alert' : 'status'}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            className="dash-action-notice__close"
            onClick={() => setBanner({ type: '', text: '' })}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mode Switcher */}
      <section className="dash-quick-bar" aria-label="Timetable Management Mode">
        <div>
          <div className="dash-quick-bar__label">Timetable Controls</div>
          <div className="dash-quick-bar__sub">
            {deptTimetable.length} active entries in {user?.department}
          </div>
        </div>
        <div className="dash-quick-bar__buttons">
          <button
            type="button"
            className={`dash-action-btn dash-action-btn--sm ${
              activeTab === 'manual' ? 'dash-action-btn--navy' : 'dash-action-btn--outline'
            }`}
            onClick={() => setActiveTab('manual')}
          >
            <Clock size={14} aria-hidden="true" />
            Manual Schedule
          </button>
          <button
            type="button"
            className={`dash-action-btn dash-action-btn--sm ${
              activeTab === 'excel' ? 'dash-action-btn--teal' : 'dash-action-btn--outline'
            }`}
            onClick={() => setActiveTab('excel')}
          >
            <FileSpreadsheet size={14} aria-hidden="true" />
            Excel Timetable Upload
          </button>
        </div>
      </section>

      {activeTab === 'excel' && (
        <ExcelTimetableImport
          hodUser={user}
          facultyDirectory={facultyDirectory}
          existingTimetables={timetables}
          onConfirmImport={importTimetableEntries}
        />
      )}

      {activeTab === 'manual' && (
        <>
          {/* Add / Edit Entry Form */}
          {showForm && (
            <section className="dash-panel" aria-labelledby="tt-form-heading">
              <div className="dash-panel__header">
                <h2 id="tt-form-heading" className="dash-panel__title">
                  {editingId ? <Edit3 size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                  {editingId ? 'Edit Timetable Entry' : 'Add New Timetable Entry'}
                </h2>
                <button
                  type="button"
                  className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                  }}
                >
                  <X size={14} aria-hidden="true" />
                  Close
                </button>
              </div>

              <form
                className="dash-panel__body"
                onSubmit={handleSaveEntry}
                style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
              >
                <div className="faculty-form-grid">
                  <div className="faculty-field">
                    <label htmlFor="tt-form-empid" className="faculty-field__label">
                      Faculty ID *
                    </label>
                    <select
                      id="tt-form-empid"
                      className="faculty-field__select"
                      value={formData.employeeId}
                      onChange={(e) => handleFacultySelect(e.target.value)}
                      required
                    >
                      <option value="">-- Select Faculty ID --</option>
                      {selectableFaculty.map((f) => (
                        <option key={f.employeeId} value={f.employeeId}>
                          {f.employeeId} ({f.name})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="faculty-field">
                    <label htmlFor="tt-form-name" className="faculty-field__label">
                      Faculty Name (Auto-filled)
                    </label>
                    <input
                      id="tt-form-name"
                      type="text"
                      className="faculty-field__input"
                      value={formData.facultyName}
                      disabled
                    />
                  </div>

                  <div className="faculty-field">
                    <label htmlFor="tt-form-dept" className="faculty-field__label">
                      Department
                    </label>
                    <input
                      id="tt-form-dept"
                      type="text"
                      className="faculty-field__input"
                      value={user?.department || ''}
                      disabled
                    />
                  </div>
                </div>

                <div className="faculty-form-grid">
                  <div className="faculty-field">
                    <label htmlFor="tt-form-day" className="faculty-field__label">
                      Day *
                    </label>
                    <select
                      id="tt-form-day"
                      className="faculty-field__select"
                      value={formData.day}
                      onChange={(e) => setFormData((p) => ({ ...p, day: e.target.value }))}
                      required
                    >
                      {WORKING_DAYS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="faculty-field">
                    <label htmlFor="tt-form-start" className="faculty-field__label">
                      Start Time *
                    </label>
                    <input
                      id="tt-form-start"
                      type="time"
                      className="faculty-field__input"
                      value={formData.startTime}
                      onChange={(e) => setFormData((p) => ({ ...p, startTime: e.target.value }))}
                      required
                    />
                  </div>

                  <div className="faculty-field">
                    <label htmlFor="tt-form-end" className="faculty-field__label">
                      End Time *
                    </label>
                    <input
                      id="tt-form-end"
                      type="time"
                      className="faculty-field__input"
                      value={formData.endTime}
                      onChange={(e) => setFormData((p) => ({ ...p, endTime: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div className="faculty-form-grid">
                  <div className="faculty-field">
                    <label htmlFor="tt-form-subject" className="faculty-field__label">
                      Subject *
                    </label>
                    <input
                      id="tt-form-subject"
                      type="text"
                      className="faculty-field__input"
                      placeholder="e.g., Operating Systems (OS)"
                      value={formData.subject}
                      onChange={(e) => setFormData((p) => ({ ...p, subject: e.target.value }))}
                      required
                    />
                  </div>

                  <div className="faculty-field">
                    <label htmlFor="tt-form-section" className="faculty-field__label">
                      Section *
                    </label>
                    <input
                      id="tt-form-section"
                      type="text"
                      className="faculty-field__input"
                      placeholder="e.g., CSE III-A or CSE III/VI-A"
                      value={formData.className}
                      onChange={(e) => {
                        const nextClass = e.target.value;
                        const hasExplicitCue =
                          /(?:IV\s*\/\s*(?:VII|VIII)|III\s*\/\s*VI|II\s*\/\s*(?:III|IV)|I\s*\/\s*II|III\s*-[A-F])/i.test(
                            nextClass
                          );
                        setFormData((p) => {
                          if (!editingId || hasExplicitCue) {
                            const inferred = inferYearAndSemester(nextClass);
                            return {
                              ...p,
                              className: nextClass,
                              yearOfStudy: inferred.yearOfStudy,
                              semester: inferred.semester,
                            };
                          }
                          return { ...p, className: nextClass };
                        });
                      }}
                      required
                    />
                  </div>

                  <div className="faculty-field">
                    <label htmlFor="tt-form-room" className="faculty-field__label">
                      Room Number *
                    </label>
                    <input
                      id="tt-form-room"
                      type="text"
                      className="faculty-field__input"
                      placeholder="e.g., CSE-A or OS Lab"
                      value={formData.room}
                      onChange={(e) => setFormData((p) => ({ ...p, room: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div className="faculty-form-grid faculty-form-grid--2">
                  <div className="faculty-field">
                    <label htmlFor="tt-form-year" className="faculty-field__label">
                      Year of Study *
                    </label>
                    <select
                      id="tt-form-year"
                      className="faculty-field__select"
                      value={formData.yearOfStudy}
                      onChange={(e) =>
                        setFormData((p) => ({ ...p, yearOfStudy: e.target.value }))
                      }
                      required
                    >
                      <option value="1st Year">1st Year</option>
                      <option value="2nd Year">2nd Year</option>
                      <option value="3rd Year">3rd Year</option>
                      <option value="4th Year">4th Year</option>
                    </select>
                  </div>

                  <div className="faculty-field">
                    <label htmlFor="tt-form-semester" className="faculty-field__label">
                      Semester *
                    </label>
                    <select
                      id="tt-form-semester"
                      className="faculty-field__select"
                      value={formData.semester}
                      onChange={(e) =>
                        setFormData((p) => ({ ...p, semester: e.target.value }))
                      }
                      required
                    >
                      <option value="1st Semester">1st Semester</option>
                      <option value="2nd Semester">2nd Semester</option>
                      <option value="3rd Semester">3rd Semester</option>
                      <option value="4th Semester">4th Semester</option>
                      <option value="5th Semester">5th Semester</option>
                      <option value="6th Semester">6th Semester</option>
                      <option value="7th Semester">7th Semester</option>
                      <option value="8th Semester">8th Semester</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-1)' }}>
                  <button
                    type="button"
                    className="dash-action-btn dash-action-btn--outline"
                    onClick={() => {
                      setShowForm(false);
                      setEditingId(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="dash-action-btn dash-action-btn--teal">
                    {editingId ? 'Save Changes' : 'Add Entry'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Search & Filters */}
          <section className="dash-panel" aria-label="Timetable Search and Filters">
            <div className="dash-panel__header dash-panel__header--light">
              <h2 className="dash-panel__title">
                <Search size={16} aria-hidden="true" />
                Search &amp; Filter Department Schedule
              </h2>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`dash-action-btn dash-action-btn--sm ${
                    viewMode === 'table' ? 'dash-action-btn--navy' : 'dash-action-btn--outline'
                  }`}
                  onClick={() => setViewMode('table')}
                >
                  Table View
                </button>
                <button
                  type="button"
                  className={`dash-action-btn dash-action-btn--sm ${
                    viewMode === 'weekly' ? 'dash-action-btn--navy' : 'dash-action-btn--outline'
                  }`}
                  onClick={() => setViewMode('weekly')}
                >
                  <Calendar size={13} aria-hidden="true" />
                  Weekly View
                </button>
              </div>
            </div>

            <div className="dash-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <div className="faculty-form-grid">
                <div className="faculty-field">
                  <label htmlFor="tt-search" className="faculty-field__label">
                    Search Faculty Name or ID
                  </label>
                  <input
                    id="tt-search"
                    type="text"
                    className="faculty-field__input"
                    placeholder="e.g., Sai Sirisha or 2159"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>

                <div className="faculty-field">
                  <label htmlFor="tt-semester" className="faculty-field__label">
                    Semester
                  </label>
                  <select
                    id="tt-semester"
                    className="faculty-field__select"
                    value={semesterFilter}
                    onChange={(e) => setSemesterFilter(e.target.value)}
                  >
                    <option value="ALL">All Semesters</option>
                    {semesterOptions.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="faculty-field">
                  <label htmlFor="tt-faculty" className="faculty-field__label">
                    Faculty
                  </label>
                  <select
                    id="tt-faculty"
                    className="faculty-field__select"
                    value={facultyFilter}
                    onChange={(e) => setFacultyFilter(e.target.value)}
                  >
                    <option value="ALL">All CSE Faculty</option>
                    {selectableFaculty.map((f) => (
                      <option key={f.employeeId} value={f.employeeId}>
                        {f.name} ({f.employeeId})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="faculty-form-grid">
                <div className="faculty-field">
                  <label htmlFor="tt-day" className="faculty-field__label">
                    Day
                  </label>
                  <select
                    id="tt-day"
                    className="faculty-field__select"
                    value={dayFilter}
                    onChange={(e) => setDayFilter(e.target.value)}
                  >
                    <option value="ALL">All Days</option>
                    {WORKING_DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="faculty-field">
                  <label htmlFor="tt-section" className="faculty-field__label">
                    Section
                  </label>
                  <select
                    id="tt-section"
                    className="faculty-field__select"
                    value={sectionFilter}
                    onChange={(e) => setSectionFilter(e.target.value)}
                  >
                    <option value="ALL">All Sections</option>
                    {sectionOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="faculty-field">
                  <label htmlFor="tt-subject" className="faculty-field__label">
                    Subject
                  </label>
                  <select
                    id="tt-subject"
                    className="faculty-field__select"
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                  >
                    <option value="ALL">All Subjects</option>
                    {subjectOptions.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </section>

          {/* Table or Weekly Schedule View */}
          {viewMode === 'table' ? (
            <section className="dash-panel" aria-labelledby="dept-timetable-heading">
              <div className="dash-panel__header">
                <h2 id="dept-timetable-heading" className="dash-panel__title">
                  <Clock size={16} aria-hidden="true" />
                  Department Timetable ({filteredEntries.length} entries)
                </h2>
                <span className="dash-panel__sub">Synced with Class Cover engine</span>
              </div>

              {filteredEntries.length === 0 ? (
                <div className="faculty-empty">
                  No timetable entries match your selected filters.
                </div>
              ) : (
                <>
                  <div className="dash-table-wrap">
                  <table className="dash-table">
                    <thead>
                      <tr>
                        <th scope="col">Faculty ID</th>
                        <th scope="col">Faculty</th>
                        <th scope="col">Day</th>
                        <th scope="col">Time</th>
                        <th scope="col">Year / Sem</th>
                        <th scope="col">Section</th>
                        <th scope="col">Subject</th>
                        <th scope="col">Room</th>
                        <th scope="col">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedEntries.map((entry) => (
                        <tr
                          key={entry.id}
                          className={
                            collapsingEntryIds.has(entry.id) ? 'ui-row-collapsing' : undefined
                          }
                        >
                          <CollapseTd className="dash-table__strong">
                            {entry.employeeId || 'Pending ID'}
                          </CollapseTd>
                          <CollapseTd>{entry.facultyName}</CollapseTd>
                          <CollapseTd>{entry.day}</CollapseTd>
                          <CollapseTd>
                            {entry.startTime}–{entry.endTime}
                          </CollapseTd>
                          <CollapseTd>
                            {entry.yearOfStudy} · {entry.semester}
                          </CollapseTd>
                          <CollapseTd>{entry.className}</CollapseTd>
                          <CollapseTd>{entry.subject}</CollapseTd>
                          <CollapseTd>{entry.room || 'LH-101'}</CollapseTd>
                          <CollapseTd>
                            <div style={{ display: 'flex', gap: 'var(--space-1)', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="dash-action-btn dash-action-btn--amber dash-action-btn--sm"
                                onClick={() => openEditForm(entry)}
                                aria-label={`Edit ${entry.className} ${entry.subject} (${entry.day})`}
                              >
                                <Edit3 size={13} aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                className="dash-action-btn dash-action-btn--danger dash-action-btn--sm"
                                onClick={() => setPendingDeleteEntry(entry)}
                                aria-label={`Delete ${entry.className} ${entry.subject} (${entry.day})`}
                              >
                                <Trash2 size={13} aria-hidden="true" />
                                Delete
                              </button>
                            </div>
                          </CollapseTd>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {totalTablePages > 1 && (
                  <div className="dash-table-pagination" aria-label="Timetable pagination">
                    <span>
                      Showing {(safeTablePage - 1) * TIMETABLE_PAGE_SIZE + 1}–
                      {Math.min(safeTablePage * TIMETABLE_PAGE_SIZE, filteredEntries.length)} of{' '}
                      {filteredEntries.length} entries
                    </span>
                    <div className="dash-table-pagination__controls">
                      <button
                        type="button"
                        className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                        disabled={safeTablePage <= 1}
                        onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </button>
                      <span className="dash-table-pagination__page">
                        Page {safeTablePage} of {totalTablePages}
                      </span>
                      <button
                        type="button"
                        className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
                        disabled={safeTablePage >= totalTablePages}
                        onClick={() => setTablePage((p) => Math.min(totalTablePages, p + 1))}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
                </>
              )}
            </section>
          ) : (
            <div className="dash-two-col">
              {WORKING_DAYS.map((day) => {
                const dayEntries = filteredEntries.filter((e) => e.day === day);
                return (
                  <section key={day} className="dash-panel" aria-label={`${day} schedule`}>
                    <div className="dash-panel__header dash-panel__header--light">
                      <h2 className="dash-panel__title">{day}</h2>
                      <span className="dash-panel__sub">{dayEntries.length} class(es)</span>
                    </div>
                    {dayEntries.length === 0 ? (
                      <div className="faculty-empty">No classes matching filters on {day}.</div>
                    ) : (
                      <ul className="dash-list">
                        {dayEntries.map((entry) => (
                          <li key={entry.id} className="dash-list__item">
                            <div>
                              <div className="dash-list__title">
                                {entry.startTime}–{entry.endTime} · {entry.className} —{' '}
                                {entry.subject}
                              </div>
                              <div className="dash-list__meta">
                                {entry.facultyName} · {entry.yearOfStudy} · {entry.semester} · Room:{' '}
                                {entry.room || 'LH-101'}
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 'var(--space-1)', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="dash-action-btn dash-action-btn--amber dash-action-btn--sm"
                                onClick={() => openEditForm(entry)}
                              >
                                <Edit3 size={13} aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                className="dash-action-btn dash-action-btn--danger dash-action-btn--sm"
                                onClick={() => setPendingDeleteEntry(entry)}
                                aria-label={`Delete ${entry.className} ${entry.subject}`}
                              >
                                <Trash2 size={13} aria-hidden="true" />
                                Delete
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      <Modal
        isOpen={Boolean(pendingDeleteEntry)}
        onClose={() => setPendingDeleteEntry(null)}
        icon={<Trash2 size={18} />}
        tone="danger"
        size="sm"
        title="Confirm Timetable Deletion"
        subtitle={
          pendingDeleteEntry
            ? `${pendingDeleteEntry.className} · ${pendingDeleteEntry.subject}`
            : ''
        }
        footer={
          <>
            <button
              type="button"
              className="dash-action-btn dash-action-btn--outline dash-action-btn--sm"
              onClick={() => setPendingDeleteEntry(null)}
              data-autofocus="true"
              autoFocus
            >
              Cancel
            </button>
            <button
              type="button"
              className="dash-action-btn dash-action-btn--danger dash-action-btn--sm"
              onClick={confirmDelete}
              data-testid="confirm-delete-timetable-btn"
            >
              <Trash2 size={13} aria-hidden="true" />
              Confirm Delete
            </button>
          </>
        }
      >
        {pendingDeleteEntry && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            <div className="dash-action-notice dash-action-notice--error">
              <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 'var(--space-1)' }}>
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 0 }} aria-hidden="true" />
                <span>
                  This removes the scheduled class slot from the department timetable and future
                  Class Cover conflict checks.
                </span>
              </span>
            </div>

            <div
              style={{
                padding: 'var(--space-2)',
                borderRadius: 'var(--radius-sm)', cornerShape: 'var(--corner-curve)',
                border: '1px solid var(--dash-border)',
                backgroundColor: 'var(--dash-surface-alt)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-1)',
                fontSize: '0.84rem',
              }}
            >
              <div>
                <strong>Faculty:</strong> {pendingDeleteEntry.facultyName}
              </div>
              <div>
                <strong>Day &amp; Time:</strong> {pendingDeleteEntry.day},{' '}
                {pendingDeleteEntry.startTime}–{pendingDeleteEntry.endTime}
              </div>
              <div>
                <strong>Class &amp; Subject:</strong> {pendingDeleteEntry.className} —{' '}
                {pendingDeleteEntry.subject}
              </div>
              <div>
                <strong>Room:</strong> {pendingDeleteEntry.room || 'LH-101'}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </DashboardShell>
  );
}
