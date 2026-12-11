import { beforeEach, describe, expect, it } from 'vitest';
import { mockRequest } from '../../src/services/mockApi';
import { setupCleanTestEnv } from './testHelpers';
import { LoginResponse, MembersListResponse, UsersListResponse } from '../../src/types';
import { getCurrentMonth, getTodayIsoDate } from '../../src/utils/format';

async function loginAs(username: string, password: string): Promise<string> {
  const res = await mockRequest<LoginResponse>('auth.login', undefined, { username, password });
  return res.token;
}

describe('RBAC Matrix Verification (QA)', () => {
  beforeEach(() => {
    setupCleanTestEnv();
  });

  it('rejects unauthenticated requests with 401', async () => {
    await expect(mockRequest('auth.me', undefined, {})).rejects.toMatchObject({ status: 401 });
    await expect(mockRequest('members.list', 'invalid_token', {})).rejects.toMatchObject({
      status: 401,
    });
    await expect(
      mockRequest('fund.getOverview', undefined, { month: getCurrentMonth() }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('blocks staff (403) from all fund mutations, member CRUD, user CRUD, and attendance.deleteDate', async () => {
    const staffToken = await loginAs('staff', 'staff123');
    const month = getCurrentMonth();
    const today = getTodayIsoDate();

    const overview = await mockRequest<{
      monthlyFees: Array<{ memberId: string; paid: boolean }>;
      transactions: Array<{ id: string }>;
    }>('fund.getOverview', staffToken, { month });
    const unpaidMemberId = overview.monthlyFees.find((f) => !f.paid)!.memberId;
    const paidMemberId = overview.monthlyFees.find((f) => f.paid)!.memberId;
    const existingTxId = overview.transactions[0].id;

    // Allowed reads
    await expect(mockRequest('members.list', staffToken, {})).resolves.toBeTruthy();
    await expect(mockRequest('attendance.getByDate', staffToken, { date: today })).resolves.toBeTruthy();

    // Blocked fund mutations
    await expect(
      mockRequest('fund.markMonthlyPaid', staffToken, { month, memberId: unpaidMemberId, date: today }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('fund.unmarkMonthlyPaid', staffToken, { month, memberId: paidMemberId }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('fund.addTransaction', staffToken, {
        type: 'deposit',
        amount: 50000,
        actorName: 'Sponsor',
        reason: 'Test',
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('fund.updateTransaction', staffToken, { id: existingTxId, amount: 10000 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('fund.deleteTransaction', staffToken, { id: existingTxId }),
    ).rejects.toMatchObject({ status: 403 });

    // Blocked member CRUD
    await expect(
      mockRequest('members.save', staffToken, {
        fullName: 'New',
        className: '10A1',
        position: 'Thành viên',
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('members.delete', staffToken, { id: unpaidMemberId }),
    ).rejects.toMatchObject({ status: 403 });

    // Blocked user CRUD
    await expect(mockRequest('users.list', staffToken, {})).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('users.save', staffToken, {
        username: 'newuser',
        password: '123',
        displayName: 'New',
        role: 'staff',
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('users.delete', staffToken, { username: 'treasurer' }),
    ).rejects.toMatchObject({ status: 403 });

    // Blocked attendance.deleteDate
    await expect(
      mockRequest('attendance.deleteDate', staffToken, { date: today }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('blocks treasurer (403) from admin-only endpoints and enforces 400 on empty reason for deposit/withdraw', async () => {
    const treasurerToken = await loginAs('treasurer', 'treasurer123');
    const month = getCurrentMonth();
    const today = getTodayIsoDate();

    const overview = await mockRequest<{
      monthlyFees: Array<{ memberId: string; paid: boolean }>;
      transactions: Array<{ id: string }>;
    }>('fund.getOverview', treasurerToken, { month });
    const paidMemberId = overview.monthlyFees.find((f) => f.paid)!.memberId;
    const existingTxId = overview.transactions[0].id;

    // Blocked 403
    await expect(
      mockRequest('fund.unmarkMonthlyPaid', treasurerToken, { month, memberId: paidMemberId }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('fund.updateTransaction', treasurerToken, { id: existingTxId, amount: 20000 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('fund.deleteTransaction', treasurerToken, { id: existingTxId }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('fund.addTransaction', treasurerToken, {
        type: 'admin_adjust',
        amount: 10000,
        actorName: 'Thủ quỹ',
        reason: 'Test',
      }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      mockRequest('members.save', treasurerToken, {
        fullName: 'New',
        className: '10A1',
        position: 'Thành viên',
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('members.delete', treasurerToken, { id: paidMemberId }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(mockRequest('users.list', treasurerToken, {})).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      mockRequest('users.save', treasurerToken, {
        username: 'u2',
        password: '123',
        displayName: 'U2',
        role: 'staff',
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('users.delete', treasurerToken, { username: 'staff' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      mockRequest('attendance.deleteDate', treasurerToken, { date: today }),
    ).rejects.toMatchObject({ status: 403 });

    // Blocked 400 on empty reason for deposit & withdraw
    await expect(
      mockRequest('fund.addTransaction', treasurerToken, {
        type: 'deposit',
        amount: 50000,
        actorName: 'Phụ huynh',
        reason: '',
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      mockRequest('fund.addTransaction', treasurerToken, {
        type: 'withdraw',
        amount: 20000,
        actorName: 'Thủ quỹ',
        reason: '  ',
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('allows admin to perform direct edits without reason across members, users, attendance, and fund', async () => {
    const adminToken = await loginAs('admin', 'admin123');
    const month = getCurrentMonth();

    // Members CRUD without reason
    const savedMember = await mockRequest<{ member: { id: string; fullName: string } }>(
      'members.save',
      adminToken,
      {
        fullName: 'Thành viên Mới QA',
        className: '12A1',
        position: 'Thành viên',
      },
    );
    expect(savedMember.member.fullName).toBe('Thành viên Mới QA');

    const { members } = await mockRequest<MembersListResponse>('members.list', adminToken, {
      includeInactive: true,
    });
    expect(members.some((m) => m.id === savedMember.member.id)).toBe(true);

    // Users CRUD
    await mockRequest('users.save', adminToken, {
      username: 'qa_temp_user',
      password: 'password123',
      displayName: 'QA Temp',
      role: 'staff',
    });
    const { users } = await mockRequest<UsersListResponse>('users.list', adminToken, {});
    expect(users.some((u) => u.username === 'qa_temp_user')).toBe(true);
    await mockRequest('users.delete', adminToken, { username: 'qa_temp_user' });

    // Attendance save without reason & deleteDate
    await mockRequest('attendance.saveBatch', adminToken, {
      date: '2026-12-20',
      records: [{ memberId: savedMember.member.id, status: 'absent_unexcused', reason: '' }],
    });
    await expect(
      mockRequest('attendance.deleteDate', adminToken, { date: '2026-12-20' }),
    ).resolves.toMatchObject({ deleted: true, date: '2026-12-20' });

    // Fund admin_adjust & deposit/withdraw without reason
    const adj = await mockRequest<{ transaction: { type: string; amount: number; reason: string } }>(
      'fund.addTransaction',
      adminToken,
      {
        type: 'admin_adjust',
        amount: -25000,
        date: getTodayIsoDate(),
        month,
      },
    );
    expect(adj.transaction.type).toBe('admin_adjust');
    expect(adj.transaction.amount).toBe(-25000);
    expect(adj.transaction.reason).toBe('');

    // Delete member cleanup
    await expect(
      mockRequest('members.delete', adminToken, { id: savedMember.member.id, hard: true }),
    ).resolves.toMatchObject({ deleted: true });
  });
});
