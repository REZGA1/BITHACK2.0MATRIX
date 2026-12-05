import {
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Settings2,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { TranslationKey } from '@/i18n/translations';
import type { AppUser } from '@/lib/types';

export type NavLinkItem = {
  to: string;
  labelKey: TranslationKey;
  descriptionKey: TranslationKey;
};

export type NavColumn = {
  titleKey: TranslationKey;
  items: NavLinkItem[];
};

export type NavGroup = {
  id: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
  columns: NavColumn[];
};

function item(to: string, labelKey: TranslationKey, descriptionKey: TranslationKey): NavLinkItem {
  return { to, labelKey, descriptionKey: descriptionKey };
}

function single(
  id: string,
  labelKey: TranslationKey,
  icon: LucideIcon,
  to: string,
  descriptionKey: TranslationKey,
): NavGroup {
  return {
    id,
    labelKey,
    icon,
    columns: [{ titleKey: labelKey, items: [item(to, labelKey, descriptionKey)] }],
  };
}

// Existing routes only. Each top-level group becomes one mega-menu section;
// groups with a single route are rendered as a direct link.
export function navigationFor(user: AppUser): NavGroup[] {
  if (user.role === 'STUDENT') {
    return [
      single(
        'overview',
        'navGroup.overview',
        LayoutDashboard,
        'tableau-de-bord',
        'navDesc.dashboard',
      ),
      {
        id: 'academics',
        labelKey: 'navGroup.academics',
        icon: GraduationCap,
        columns: [
          {
            titleKey: 'navColumn.schedule',
            items: [
              item('emploi-du-temps', 'nav.timetable', 'navDesc.timetable'),
              item('examens', 'nav.exams', 'navDesc.exams'),
            ],
          },
          {
            titleKey: 'navColumn.results',
            items: [
              item('notes', 'nav.grades', 'navDesc.grades'),
              item('dettes', 'nav.debts', 'navDesc.debts'),
              item('supports', 'nav.materials', 'navDesc.materials'),
            ],
          },
        ],
      },
      {
        id: 'attendance',
        labelKey: 'navGroup.attendance',
        icon: ClipboardCheck,
        columns: [
          {
            titleKey: 'navColumn.followUp',
            items: [
              item('presences', 'nav.myAbsences', 'navDesc.myAbsences'),
              item('pointage', 'nav.qrScan', 'navDesc.qrScan'),
              item('justificatifs', 'nav.myJustifications', 'navDesc.myJustifications'),
            ],
          },
        ],
      },
      {
        id: 'account',
        labelKey: 'navGroup.account',
        icon: UserRound,
        columns: [
          {
            titleKey: 'navColumn.account',
            items: [
              item('notifications', 'nav.notifications', 'navDesc.notifications'),
              item('profil', 'nav.profile', 'navDesc.profile'),
            ],
          },
        ],
      },
    ];
  }

  if (user.role === 'TEACHER') {
    return [
      single('teaching', 'navGroup.teaching', BookOpen, 'enseignement', 'navDesc.teaching'),
      {
        id: 'schedule',
        labelKey: 'navGroup.schedule',
        icon: CalendarDays,
        columns: [
          {
            titleKey: 'navColumn.schedule',
            items: [
              item('emploi-du-temps', 'nav.myTimetable', 'navDesc.myTimetable'),
              item('surveillances', 'nav.teacherExams', 'navDesc.teacherExams'),
            ],
          },
        ],
      },
      {
        id: 'classes',
        labelKey: 'navGroup.classes',
        icon: ClipboardCheck,
        columns: [
          {
            titleKey: 'navColumn.followUp',
            items: [
              item('presences', 'nav.attendance', 'navDesc.attendance'),
              item('mes-absences-enseignant', 'nav.teacherAbsences', 'navDesc.teacherAbsences'),
            ],
          },
        ],
      },
      single('resources', 'navGroup.resources', BookOpen, 'supports', 'navDesc.myMaterials'),
      {
        id: 'account',
        labelKey: 'navGroup.account',
        icon: UserRound,
        columns: [
          {
            titleKey: 'navColumn.account',
            items: [
              item('notifications', 'nav.notifications', 'navDesc.notifications'),
              item('profil', 'nav.profile', 'navDesc.profile'),
            ],
          },
        ],
      },
    ];
  }

  if (user.role === 'CHEF_DE_DEPARTEMENT') {
    return [
      single('steering', 'navGroup.steering', BarChart3, 'pilotage', 'navDesc.dashboardAdmin'),
      single('teaching', 'nav.voeux', BookOpen, 'voeux', 'navDesc.voeux'),
      {
        id: 'planning',
        labelKey: 'navGroup.schedule',
        icon: CalendarDays,
        columns: [
          {
            titleKey: 'navColumn.schedule',
            items: [
              item('emploi-du-temps', 'nav.timetable', 'navDesc.timetable'),
              item('examens-admin', 'nav.examAdmin', 'navDesc.examAdmin'),
            ],
          },
        ],
      },
      {
        id: 'monitoring',
        labelKey: 'navGroup.monitoring',
        icon: ClipboardCheck,
        columns: [
          {
            titleKey: 'navColumn.followUp',
            items: [
              item('presences', 'nav.attendanceAdmin', 'navDesc.attendanceAdmin'),
              item('justificatifs', 'nav.justifications', 'navDesc.justifications'),
            ],
          },
          {
            titleKey: 'navColumn.results',
            items: [item('notes', 'nav.grades', 'navDesc.grades')],
          },
        ],
      },
      {
        id: 'management',
        labelKey: 'navGroup.resources',
        icon: Settings2,
        columns: [
          {
            titleKey: 'navColumn.management',
            items: [
              item('editions', 'nav.editions', 'navDesc.editions'),
              item('supports', 'nav.materialsAdmin', 'navDesc.materialsAdmin'),
              item('administration', 'nav.admin', 'navDesc.admin'),
            ],
          },
        ],
      },
      {
        id: 'account',
        labelKey: 'navGroup.account',
        icon: UserRound,
        columns: [
          {
            titleKey: 'navColumn.account',
            items: [
              item('notifications', 'nav.notifications', 'navDesc.notifications'),
              item('profil', 'nav.profile', 'navDesc.profile'),
            ],
          },
        ],
      },
    ];
  }

  if (user.role === 'DOYEN') {
    return [
      single('steering', 'navGroup.steering', BarChart3, 'pilotage', 'navDesc.dashboardAdmin'),
      {
        id: 'planning',
        labelKey: 'navGroup.schedule',
        icon: CalendarDays,
        columns: [
          {
            titleKey: 'navColumn.schedule',
            items: [
              item('emploi-du-temps', 'nav.timetable', 'navDesc.timetable'),
              item('examens-admin', 'nav.examAdmin', 'navDesc.examAdmin'),
            ],
          },
        ],
      },
      {
        id: 'monitoring',
        labelKey: 'navGroup.monitoring',
        icon: ClipboardCheck,
        columns: [
          {
            titleKey: 'navColumn.followUp',
            items: [
              item('presences', 'nav.attendanceAdmin', 'navDesc.attendanceAdmin'),
              item('notes', 'nav.grades', 'navDesc.grades'),
            ],
          },
        ],
      },
      {
        id: 'management',
        labelKey: 'navGroup.resources',
        icon: Settings2,
        columns: [
          {
            titleKey: 'navColumn.management',
            items: [
              item('editions', 'nav.editions', 'navDesc.editions'),
              item('supports', 'nav.materialsAdmin', 'navDesc.materialsAdmin'),
              item('administration', 'nav.admin', 'navDesc.admin'),
            ],
          },
        ],
      },
      {
        id: 'account',
        labelKey: 'navGroup.account',
        icon: UserRound,
        columns: [
          {
            titleKey: 'navColumn.account',
            items: [
              item('notifications', 'nav.notifications', 'navDesc.notifications'),
              item('profil', 'nav.profile', 'navDesc.profile'),
            ],
          },
        ],
      },
    ];
  }

  if (user.role === 'RECTORAT') {
    return [
      single('steering', 'navGroup.steering', BarChart3, 'pilotage', 'navDesc.dashboardAdmin'),
      single('calendar', 'navGroup.calendar', CalendarDays, 'calendrier', 'navDesc.calendar'),
      single(
        'timetable',
        'navGroup.schedule',
        CalendarDays,
        'emploi-du-temps',
        'navDesc.timetable',
      ),
      single('editions', 'nav.editions', FileText, 'editions', 'navDesc.editions'),
      {
        id: 'account',
        labelKey: 'navGroup.account',
        icon: UserRound,
        columns: [
          {
            titleKey: 'navColumn.account',
            items: [
              item('notifications', 'nav.notifications', 'navDesc.notifications'),
              item('profil', 'nav.profile', 'navDesc.profile'),
            ],
          },
        ],
      },
    ];
  }

  // A3 — Personnel ATS: logistics read-only views.
  return [
    {
      id: 'operations',
      labelKey: 'navGroup.operations',
      icon: CalendarDays,
      columns: [
        {
          titleKey: 'navColumn.schedule',
          items: [
            item('emploi-du-temps', 'nav.timetable', 'navDesc.timetable'),
            item('planning-emd', 'nav.emdPlanning', 'navDesc.emdPlanning'),
          ],
        },
      ],
    },
    single('rooms', 'navGroup.rooms', Building2, 'salles', 'navDesc.rooms'),
    single('calendar', 'navGroup.calendar', CalendarDays, 'calendrier', 'navDesc.calendar'),
    {
      id: 'account',
      labelKey: 'navGroup.account',
      icon: UserRound,
      columns: [
        {
          titleKey: 'navColumn.account',
          items: [
            item('notifications', 'nav.notifications', 'navDesc.notifications'),
            item('profil', 'nav.profile', 'navDesc.profile'),
          ],
        },
      ],
    },
  ];
}

export function groupHasRoute(group: NavGroup, pathname: string, base: string): boolean {
  return group.columns.some((column) =>
    column.items.some((entry) => pathname.startsWith(`${base}/${entry.to}`)),
  );
}

export function allGroupItems(group: NavGroup): NavLinkItem[] {
  return group.columns.flatMap((column) => column.items);
}
