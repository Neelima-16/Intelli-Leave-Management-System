import {
  Bell,
  Building2,
  Calendar,
  ClipboardCheck,
  Clock,
  FileBarChart2,
  FileText,
  History,
  LayoutDashboard,
  Users,
} from 'lucide-react';

export function buildPrincipalNavItems({
  pendingFinalCount = 0,
  unreadNotifications = 0,
} = {}) {
  return [
    { label: 'Dashboard', to: '/principal/dashboard', icon: LayoutDashboard },
    {
      label: 'Pending Final Approvals',
      to: '/principal/pending-approvals',
      icon: ClipboardCheck,
      badge: pendingFinalCount > 0 ? pendingFinalCount : null,
    },
    { label: 'All Leave Applications', to: '/principal/all-applications', icon: FileText },
    { label: 'Department Overview', to: '/principal/department-overview', icon: Building2 },
    { label: 'Faculty Directory', to: '/principal/faculty-directory', icon: Users },
    { label: 'Institutional Timetable', to: '/principal/timetable', icon: Clock },
    {
      label: 'Institutional Leave Calendar',
      to: '/principal/leave-calendar',
      icon: Calendar,
    },
    { label: 'Approval History', to: '/principal/approval-history', icon: History },
    { label: 'Institutional Reports', to: '/principal/reports', icon: FileBarChart2 },
    {
      label: 'Notifications',
      to: '/principal/notifications',
      icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : null,
    },
  ];
}
