import {
  Bell,
  Calendar,
  CalendarCheck2,
  ClipboardCheck,
  Clock,
  FileBarChart2,
  FileText,
  LayoutDashboard,
  Users,
} from 'lucide-react';

export function buildHodNavItems({ pendingApprovalsCount = 0, unreadNotifications = 0 } = {}) {
  return [
    { label: 'Dashboard', to: '/hod/dashboard', icon: LayoutDashboard },
    { label: 'Department Leave Requests', to: '/hod/leave-requests', icon: FileText },
    {
      label: 'Pending Approvals',
      to: '/hod/pending-approvals',
      icon: ClipboardCheck,
      badge: pendingApprovalsCount > 0 ? pendingApprovalsCount : null,
    },
    { label: 'Class Cover Verification', to: '/hod/cover-verification', icon: CalendarCheck2 },
    { label: 'Faculty Directory', to: '/hod/faculty-directory', icon: Users },
    { label: 'Department Timetable', to: '/hod/timetable', icon: Clock },
    { label: 'Leave Calendar', to: '/hod/leave-calendar', icon: Calendar },
    { label: 'Department Reports', to: '/hod/reports', icon: FileBarChart2 },
    {
      label: 'Notifications',
      to: '/hod/notifications',
      icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : null,
    },
  ];
}
