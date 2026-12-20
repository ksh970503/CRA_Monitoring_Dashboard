import { LayoutDashboard, BookOpen, GraduationCap, FolderKanban, AlertCircle, Mail } from 'lucide-react';

export const NAV_ITEMS = [
  { path: '/', label: '홈 대시보드', shortLabel: '홈', icon: LayoutDashboard },
  { path: '/worklog', label: '업무일지', shortLabel: '일지', icon: BookOpen },
  { path: '/trainings', label: 'RMP 교육', shortLabel: '교육', icon: GraduationCap },
  { path: '/studies', label: '과제별 현황', shortLabel: '과제', icon: FolderKanban },
  { path: '/issues', label: 'Issue 관리', shortLabel: '이슈', icon: AlertCircle },
  { path: '/templates', label: '메일 양식', shortLabel: '메일', icon: Mail },
];
