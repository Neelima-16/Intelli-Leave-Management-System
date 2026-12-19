import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PrincipalDashboard } from '../pages/dashboards/PrincipalDashboard';
import { PrincipalPendingApprovalsPage } from '../pages/dashboards/principal/PrincipalPendingApprovalsPage';
import { PrincipalApplicationDetailsPage } from '../pages/dashboards/principal/PrincipalApplicationDetailsPage';
import { PrincipalAllApplicationsPage } from '../pages/dashboards/principal/PrincipalAllApplicationsPage';
import { PrincipalDepartmentOverviewPage } from '../pages/dashboards/principal/PrincipalDepartmentOverviewPage';
import { PrincipalFacultyDirectoryPage } from '../pages/dashboards/principal/PrincipalFacultyDirectoryPage';
import { PrincipalTimetablePage } from '../pages/dashboards/principal/PrincipalTimetablePage';
import { PrincipalLeaveCalendarPage } from '../pages/dashboards/principal/PrincipalLeaveCalendarPage';
import { PrincipalApprovalHistoryPage } from '../pages/dashboards/principal/PrincipalApprovalHistoryPage';
import { PrincipalReportsPage } from '../pages/dashboards/principal/PrincipalReportsPage';
import { PrincipalNotificationsPage } from '../pages/dashboards/principal/PrincipalNotificationsPage';

export function PrincipalPortalRoutes() {
  return (
    <Routes>
      <Route path="dashboard" element={<PrincipalDashboard />} />
      <Route path="pending-approvals" element={<PrincipalPendingApprovalsPage />} />
      <Route path="application/:appId" element={<PrincipalApplicationDetailsPage />} />
      <Route path="all-applications" element={<PrincipalAllApplicationsPage />} />
      <Route path="department-overview" element={<PrincipalDepartmentOverviewPage />} />
      <Route path="faculty-directory" element={<PrincipalFacultyDirectoryPage />} />
      <Route path="timetable" element={<PrincipalTimetablePage />} />
      <Route path="leave-calendar" element={<PrincipalLeaveCalendarPage />} />
      <Route path="approval-history" element={<PrincipalApprovalHistoryPage />} />
      <Route path="reports" element={<PrincipalReportsPage />} />
      <Route path="notifications" element={<PrincipalNotificationsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default PrincipalPortalRoutes;
