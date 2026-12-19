import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { HODDashboard } from '../pages/dashboards/HODDashboard';
import { DepartmentLeaveRequestsPage } from '../pages/dashboards/hod/DepartmentLeaveRequestsPage';
import { PendingApprovalsPage } from '../pages/dashboards/hod/PendingApprovalsPage';
import { HodApplicationDetailsPage } from '../pages/dashboards/hod/HodApplicationDetailsPage';
import { ClassCoverVerificationPage } from '../pages/dashboards/hod/ClassCoverVerificationPage';
import { FacultyDirectoryPage } from '../pages/dashboards/hod/FacultyDirectoryPage';
import { DepartmentTimetablePage } from '../pages/dashboards/hod/DepartmentTimetablePage';
import { LeaveCalendarPage } from '../pages/dashboards/hod/LeaveCalendarPage';
import { DepartmentReportsPage } from '../pages/dashboards/hod/DepartmentReportsPage';
import { HodNotificationsPage } from '../pages/dashboards/hod/HodNotificationsPage';

export function HodPortalRoutes() {
  return (
    <Routes>
      <Route path="dashboard" element={<HODDashboard />} />
      <Route path="leave-requests" element={<DepartmentLeaveRequestsPage />} />
      <Route path="pending-approvals" element={<PendingApprovalsPage />} />
      <Route path="application/:appId" element={<HodApplicationDetailsPage />} />
      <Route path="cover-verification" element={<ClassCoverVerificationPage />} />
      <Route path="faculty-directory" element={<FacultyDirectoryPage />} />
      <Route path="timetable" element={<DepartmentTimetablePage />} />
      <Route path="leave-calendar" element={<LeaveCalendarPage />} />
      <Route path="reports" element={<DepartmentReportsPage />} />
      <Route path="notifications" element={<HodNotificationsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default HodPortalRoutes;
