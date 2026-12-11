import { AttendanceStatus } from '../../types';

export interface MemberAttendanceDraft {
  memberId: string;
  memberName: string;
  className: string;
  position: string;
  status: AttendanceStatus;
  reason: string;
  recordedBy?: string;
  updatedAt?: string;
}

export interface ClassGroup<T> {
  className: string;
  items: T[];
}

export interface AttendanceStatusMeta {
  status: AttendanceStatus;
  shortLabel: string;
  fullLabel: string;
  activeClass: string;
  idleClass: string;
  badgeClass: string;
}

export const ATTENDANCE_STATUS_OPTIONS: AttendanceStatusMeta[] = [
  {
    status: 'present',
    shortLabel: 'Có mặt',
    fullLabel: 'Có mặt',
    activeClass:
      'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-200',
    idleClass:
      'bg-white text-slate-600 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  {
    status: 'absent_excused',
    shortLabel: 'Vắng CP',
    fullLabel: 'Vắng có phép',
    activeClass:
      'bg-blue-600 text-white border-blue-600 shadow-sm ring-2 ring-blue-200',
    idleClass:
      'bg-white text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
  },
  {
    status: 'absent_unexcused',
    shortLabel: 'Vắng KP',
    fullLabel: 'Vắng không phép',
    activeClass:
      'bg-rose-600 text-white border-rose-600 shadow-sm ring-2 ring-rose-200',
    idleClass:
      'bg-white text-slate-600 border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
  {
    status: 'late',
    shortLabel: 'Muộn',
    fullLabel: 'Đi muộn',
    activeClass:
      'bg-amber-500 text-white border-amber-500 shadow-sm ring-2 ring-amber-200',
    idleClass:
      'bg-white text-slate-600 border-slate-200 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
];

export function isAbsentStatus(status: AttendanceStatus): boolean {
  return status === 'absent_excused' || status === 'absent_unexcused';
}

export function getAbsenceLabel(status: AttendanceStatus): string {
  if (status === 'absent_excused') return 'Vắng có phép';
  if (status === 'absent_unexcused') return 'Vắng không phép';
  if (status === 'late') return 'Đi muộn';
  return 'Có mặt';
}

export function groupItemsByClass(
  items: MemberAttendanceDraft[],
): ClassGroup<MemberAttendanceDraft>[] {
  const map = new Map<string, MemberAttendanceDraft[]>();

  for (const item of items) {
    const key = item.className.trim() || 'Chưa phân lớp';
    const list = map.get(key);
    if (list) {
      list.push(item);
    } else {
      map.set(key, [item]);
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'vi', { numeric: true }))
    .map(([className, classItems]) => ({
      className,
      items: [...classItems].sort((a, b) =>
        a.memberName.localeCompare(b.memberName, 'vi'),
      ),
    }));
}

export function buildAttendanceSummaryByClass(drafts: MemberAttendanceDraft[]): {
  absentGroups: ClassGroup<MemberAttendanceDraft>[];
  lateGroups: ClassGroup<MemberAttendanceDraft>[];
  counts: {
    total: number;
    present: number;
    absentExcused: number;
    absentUnexcused: number;
    late: number;
  };
} {
  const absentItems: MemberAttendanceDraft[] = [];
  const lateItems: MemberAttendanceDraft[] = [];

  let present = 0;
  let absentExcused = 0;
  let absentUnexcused = 0;
  let late = 0;

  for (const draft of drafts) {
    if (draft.status === 'present') {
      present += 1;
    } else if (draft.status === 'absent_excused') {
      absentExcused += 1;
      absentItems.push(draft);
    } else if (draft.status === 'absent_unexcused') {
      absentUnexcused += 1;
      absentItems.push(draft);
    } else if (draft.status === 'late') {
      late += 1;
      lateItems.push(draft);
    }
  }

  return {
    absentGroups: groupItemsByClass(absentItems),
    lateGroups: groupItemsByClass(lateItems),
    counts: {
      total: drafts.length,
      present,
      absentExcused,
      absentUnexcused,
      late,
    },
  };
}
