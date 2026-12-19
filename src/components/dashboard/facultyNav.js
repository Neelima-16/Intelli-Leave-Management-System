import {
  Bell,
  Bot,
  Calendar,
  CalendarCheck2,
  FileBarChart2,
  FilePlus2,
  FileText,
  History,
  Inbox,
  LayoutDashboard,
} from 'lucide-react';

export function buildFacultyNavItems({ pendingIncomingCount = 0, unreadNotifications = 0 } = {}) {
  return [
    { label: 'Dashboard', to: '/faculty/dashboard', icon: LayoutDashboard },
    { label: 'Apply for Leave', to: '/faculty/apply-leave', icon: FilePlus2 },
    { label: 'My Leave Requests', to: '/faculty/leave-requests', icon: FileText },
    { label: 'Class Cover Management', to: '/faculty/class-cover', icon: CalendarCheck2 },
    { label: 'My Timetable', to: '/faculty/timetable', icon: Calendar },
    {
      label: 'Incoming Cover Requests',
      to: '/faculty/incoming-cover',
      icon: Inbox,
      badge: pendingIncomingCount > 0 ? pendingIncomingCount : null,
    },
    {
      label: 'Notifications',
      to: '/faculty/notifications',
      icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : null,
    },
    { label: 'Leave History', to: '/faculty/history', icon: History },
    { label: 'Reports', to: '/faculty/reports', icon: FileBarChart2 },
    { label: 'AI Assistant', to: '/faculty/ai-assistant', icon: Bot },
  ];
}
