import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildAttendanceSummaryByClass,
  groupItemsByClass,
  MemberAttendanceDraft,
} from '../../src/components/attendance/attendanceUtils';
import { mockRequest } from '../../src/services/mockApi';
import { setupCleanTestEnv } from './testHelpers';
import {
  AttendanceGetByDateResponse,
  AttendanceSaveBatchResponse,
  LoginResponse,
  MembersListResponse,
} from '../../src/types';
import { matchesVietnameseSearch, normalizeVietnamese } from '../../src/utils/format';

async function loginAs(username: string, password: string): Promise<string> {
  const res = await mockRequest<LoginResponse>('auth.login', undefined, { username, password });
  return res.token;
}

describe('Attendance Logic & Vietnamese Search (QA)', () => {
  beforeEach(() => {
    setupCleanTestEnv();
  });

  it('returns empty records for an unrecorded new date alongside availableDates', async () => {
    const token = await loginAs('staff', 'staff123');
    const res = await mockRequest<AttendanceGetByDateResponse>('attendance.getByDate', token, {
      date: '2026-12-25',
    });

    expect(res.records).toEqual([]);
    expect(Array.isArray(res.availableDates)).toBe(true);
    expect(res.availableDates.length).toBeGreaterThan(0);
  });

  it('requires non-empty reason for absent_excused and absent_unexcused for staff and treasurer', async () => {
    const staffToken = await loginAs('staff', 'staff123');
    const treasurerToken = await loginAs('treasurer', 'treasurer123');
    const { members } = await mockRequest<MembersListResponse>('members.list', staffToken, {});

    for (const token of [staffToken, treasurerToken]) {
      await expect(
        mockRequest('attendance.saveBatch', token, {
          date: '2026-12-12',
          records: [{ memberId: members[0].id, status: 'absent_excused', reason: '   ' }],
        }),
      ).rejects.toMatchObject({ status: 400 });

      await expect(
        mockRequest('attendance.saveBatch', token, {
          date: '2026-12-12',
          records: [{ memberId: members[0].id, status: 'absent_unexcused', reason: '' }],
        }),
      ).rejects.toMatchObject({ status: 400 });
    }
  });

  it('allows late with empty reason for staff/treasurer and allows absent without reason for admin', async () => {
    const staffToken = await loginAs('staff', 'staff123');
    const adminToken = await loginAs('admin', 'admin123');
    const { members } = await mockRequest<MembersListResponse>('members.list', staffToken, {});

    // Staff can save late without reason and absent with reason
    const staffSave = await mockRequest<AttendanceSaveBatchResponse>(
      'attendance.saveBatch',
      staffToken,
      {
        date: '2026-12-13',
        records: [
          { memberId: members[0].id, status: 'present', reason: 'ignored' },
          { memberId: members[1].id, status: 'late', reason: '' },
          { memberId: members[2].id, status: 'absent_excused', reason: 'Ốm sốt' },
        ],
      },
    );

    expect(staffSave.availableDates).toContain('2026-12-13');
    expect(staffSave.records.find((r) => r.memberId === members[0].id)?.reason).toBe('');
    expect(staffSave.records.find((r) => r.memberId === members[1].id)?.status).toBe('late');
    expect(staffSave.records.find((r) => r.memberId === members[1].id)?.reason).toBe('');
    expect(staffSave.records.find((r) => r.memberId === members[2].id)?.reason).toBe('Ốm sốt');

    // Admin can save absent_excused & absent_unexcused without reason
    const adminSave = await mockRequest<AttendanceSaveBatchResponse>(
      'attendance.saveBatch',
      adminToken,
      {
        date: '2026-12-14',
        records: [
          { memberId: members[0].id, status: 'absent_excused', reason: '' },
          { memberId: members[1].id, status: 'absent_unexcused', reason: '' },
        ],
      },
    );

    expect(adminSave.records).toHaveLength(2);
    expect(adminSave.records[0].status).toBe('absent_excused');
    expect(adminSave.records[1].status).toBe('absent_unexcused');
  });

  it('matches Vietnamese accented and unaccented search queries accurately', () => {
    expect(normalizeVietnamese('Đặng Khánh Linh')).toBe('dang khanh linh');
    expect(normalizeVietnamese('Nguyễn Minh Anh')).toBe('nguyen minh anh');

    expect(matchesVietnameseSearch('Nguyễn Minh Anh', 'nguyen minh')).toBe(true);
    expect(matchesVietnameseSearch('Nguyễn Minh Anh', 'NGUYỄN MINH')).toBe(true);
    expect(matchesVietnameseSearch('Đặng Khánh Linh', 'dang khanh')).toBe(true);
    expect(matchesVietnameseSearch('Đặng Khánh Linh', 'ĐẶNG')).toBe(true);
    expect(matchesVietnameseSearch('Vũ Đức Mạnh', 'vu duc manh')).toBe(true);
    expect(matchesVietnameseSearch('Phạm Thu Hà', 'trần')).toBe(false);
    expect(matchesVietnameseSearch('Phạm Thu Hà', '   ')).toBe(true);
  });

  it('groups absences (with type + reason) and late members by class correctly', () => {
    const drafts: MemberAttendanceDraft[] = [
      {
        memberId: 'M1',
        memberName: 'Nguyễn Minh Anh',
        className: '12A2',
        position: 'Chủ nhiệm',
        status: 'present',
        reason: '',
      },
      {
        memberId: 'M2',
        memberName: 'Lê Hoàng Nam',
        className: '12A2',
        position: 'Thành viên',
        status: 'absent_excused',
        reason: 'Đi thi HSG',
      },
      {
        memberId: 'M3',
        memberName: 'Vũ Đức Mạnh',
        className: '10A1',
        position: 'Thành viên',
        status: 'absent_unexcused',
        reason: 'Không báo trước',
      },
      {
        memberId: 'M4',
        memberName: 'Đặng Khánh Linh',
        className: '10A1',
        position: 'Thành viên',
        status: 'late',
        reason: 'Kẹt xe',
      },
      {
        memberId: 'M5',
        memberName: 'Phạm Thu Hà',
        className: '11A1',
        position: 'Thành viên',
        status: 'late',
        reason: '',
      },
    ];

    const summary = buildAttendanceSummaryByClass(drafts);

    expect(summary.counts).toEqual({
      total: 5,
      present: 1,
      absentExcused: 1,
      absentUnexcused: 1,
      late: 2,
    });

    expect(summary.absentGroups.map((g) => g.className)).toEqual(['10A1', '12A2']);
    expect(summary.absentGroups[0].items[0]).toMatchObject({
      memberName: 'Vũ Đức Mạnh',
      status: 'absent_unexcused',
      reason: 'Không báo trước',
    });
    expect(summary.absentGroups[1].items[0]).toMatchObject({
      memberName: 'Lê Hoàng Nam',
      status: 'absent_excused',
      reason: 'Đi thi HSG',
    });

    expect(summary.lateGroups.map((g) => g.className)).toEqual(['10A1', '11A1']);
    expect(summary.lateGroups[0].items[0].memberName).toBe('Đặng Khánh Linh');
    expect(summary.lateGroups[1].items[0].memberName).toBe('Phạm Thu Hà');

    // Empty class fallback in groupItemsByClass
    const unclassed = groupItemsByClass([
      {
        memberId: 'M9',
        memberName: 'Test',
        className: '  ',
        position: 'Thành viên',
        status: 'late',
        reason: '',
      },
    ]);
    expect(unclassed[0].className).toBe('Chưa phân lớp');
  });
});
