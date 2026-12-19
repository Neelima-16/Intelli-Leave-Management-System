import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { FacultyDashboard } from '../pages/dashboards/FacultyDashboard';
import { ApplyLeavePage } from '../pages/dashboards/faculty/ApplyLeavePage';
import { MyLeaveRequestsPage } from '../pages/dashboards/faculty/MyLeaveRequestsPage';
import { ClassCoverPage } from '../pages/dashboards/faculty/ClassCoverPage';
import { FacultyTimetablePage } from '../pages/dashboards/faculty/FacultyTimetablePage';
import { IncomingCoverPage } from '../pages/dashboards/faculty/IncomingCoverPage';
import { NotificationsPage } from '../pages/dashboards/faculty/NotificationsPage';
import { LeaveHistoryPage } from '../pages/dashboards/faculty/LeaveHistoryPage';
import { ReportsPage } from '../pages/dashboards/faculty/ReportsPage';
import { AiAssistantPage } from '../pages/dashboards/faculty/AiAssistantPage';

export function FacultyPortalRoutes() {
  return (
    <Routes>
      <Route path="dashboard" element={<FacultyDashboard />} />
      <Route path="apply-leave" element={<ApplyLeavePage />} />
      <Route path="leave-requests" element={<MyLeaveRequestsPage />} />
      <Route path="class-cover" element={<ClassCoverPage />} />
      <Route path="timetable" element={<FacultyTimetablePage />} />
      <Route path="incoming-cover" element={<IncomingCoverPage />} />
      <Route path="notifications" element={<NotificationsPage />} />
      <Route path="history" element={<LeaveHistoryPage />} />
      <Route path="reports" element={<ReportsPage />} />
      <Route path="ai-assistant" element={<AiAssistantPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default FacultyPortalRoutes;
