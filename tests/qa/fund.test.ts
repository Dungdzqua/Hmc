import { beforeEach, describe, expect, it } from 'vitest';
import { ApiError } from '../../src/services/apiError';
import { mockRequest } from '../../src/services/mockApi';
import { setupCleanTestEnv } from './testHelpers';
import {
  FundAddTransactionResponse,
  FundDeleteTransactionResponse,
  FundGetOverviewResponse,
  FundMarkMonthlyPaidResponse,
  FundUnmarkMonthlyPaidResponse,
  FundUpdateTransactionResponse,
  LoginResponse,
  MONTHLY_FEE_AMOUNT,
  MembersListResponse,
} from '../../src/types';
import { formatSignedVnd, formatVnd, getCurrentMonth, getTodayIsoDate } from '../../src/utils/format';

async function loginAs(username: string, password: string): Promise<string> {
  const res = await mockRequest<LoginResponse>('auth.login', undefined, { username, password });
  return res.token;
}

describe('Fund Logic & Formatting (QA)', () => {
  beforeEach(() => {
    setupCleanTestEnv();
  });

  it('formats VND amounts cleanly including negative deficit and zero', () => {
    expect(formatVnd(0)).toBe('0đ');
    expect(formatVnd(30000)).toBe('30.000đ');
    expect(formatVnd(-240000)).toBe('-240.000đ');
    expect(formatSignedVnd(30000)).toBe('+30.000đ');
    expect(formatSignedVnd(-50000)).toBe('-50.000đ');
    expect(formatSignedVnd(0)).toBe('0đ');
  });

  it('computes clubBalance, monthlyTarget, and monthlyDeficit <= 0 accurately from seed data', async () => {
    const token = await loginAs('treasurer', 'treasurer123');
    const month = getCurrentMonth();

    const [{ members }, overview] = await Promise.all([
      mockRequest<MembersListResponse>('members.list', token, { includeInactive: false }),
      mockRequest<FundGetOverviewResponse>('fund.getOverview', token, { month }),
    ]);

    const txSum = overview.transactions.reduce((acc, tx) => acc + tx.amount, 0);
    expect(overview.summary.clubBalance).toBe(txSum);

    const activeCount = members.filter((m) => m.active).length;
    expect(overview.summary.totalActiveMembers).toBe(activeCount);
    expect(overview.summary.monthlyFeePerMember).toBe(MONTHLY_FEE_AMOUNT);
    expect(overview.summary.monthlyTarget).toBe(activeCount * 30000);
    expect(overview.summary.monthlyDeficit).toBeLessThanOrEqual(0);
    expect(overview.summary.monthlyDeficit).toBe(
      Math.min(0, overview.summary.monthlyCollected - overview.summary.monthlyTarget),
    );
    expect(overview.summary.paidCount + overview.summary.unpaidCount).toBe(activeCount);
  });

  it('keeps monthlyDeficit clamped at 0 when collected exceeds target (e.g. inactive member paid)', async () => {
    const adminToken = await loginAs('admin', 'admin123');
    const month = '2026-11';
    const { members } = await mockRequest<MembersListResponse>('members.list', adminToken, {
      includeInactive: false,
    });

    for (const member of members) {
      await mockRequest<FundMarkMonthlyPaidResponse>('fund.markMonthlyPaid', adminToken, {
        month,
        memberId: member.id,
        date: '2026-11-10',
      });
    }

    // Soft-delete one member who already paid so monthlyCollected > monthlyTarget
    await mockRequest('members.delete', adminToken, { id: members[0].id, hard: false });

    const overview = await mockRequest<FundGetOverviewResponse>('fund.getOverview', adminToken, {
      month,
    });

    expect(overview.summary.monthlyCollected).toBeGreaterThan(overview.summary.monthlyTarget);
    expect(overview.summary.monthlyDeficit).toBe(0);
    expect(overview.summary.monthlyDeficit).toBeLessThanOrEqual(0);
  });

  it('markMonthlyPaid adds +30000 to clubBalance, reduces deficit by 30000, and rejects duplicates with 409', async () => {
    const token = await loginAs('treasurer', 'treasurer123');
    const month = getCurrentMonth();

    const before = await mockRequest<FundGetOverviewResponse>('fund.getOverview', token, { month });
    const unpaid = before.monthlyFees.find((f) => !f.paid);
    expect(unpaid).toBeDefined();

    const paidRes = await mockRequest<FundMarkMonthlyPaidResponse>('fund.markMonthlyPaid', token, {
      month,
      memberId: unpaid!.memberId,
      date: getTodayIsoDate(),
    });

    expect(paidRes.monthlyFee.paid).toBe(true);
    expect(paidRes.monthlyFee.amount).toBe(30000);
    expect(paidRes.transaction.type).toBe('monthly_fee');
    expect(paidRes.transaction.amount).toBe(30000);
    expect(paidRes.transaction.memberId).toBe(unpaid!.memberId);
    expect(paidRes.summary.clubBalance).toBe(before.summary.clubBalance + 30000);
    expect(paidRes.summary.monthlyDeficit).toBe(before.summary.monthlyDeficit + 30000);
    expect(paidRes.summary.paidCount).toBe(before.summary.paidCount + 1);
    expect(paidRes.summary.unpaidCount).toBe(before.summary.unpaidCount - 1);

    await expect(
      mockRequest('fund.markMonthlyPaid', token, {
        month,
        memberId: unpaid!.memberId,
        date: getTodayIsoDate(),
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('allows deposit with external sponsor not in Members and enforces reason on treasurer withdraw', async () => {
    const treasurerToken = await loginAs('treasurer', 'treasurer123');
    const adminToken = await loginAs('admin', 'admin123');
    const month = getCurrentMonth();

    const before = await mockRequest<FundGetOverviewResponse>('fund.getOverview', treasurerToken, {
      month,
    });

    // External sponsor deposit
    const depRes = await mockRequest<FundAddTransactionResponse>(
      'fund.addTransaction',
      treasurerToken,
      {
        type: 'deposit',
        amount: 150000,
        actorName: 'Nhà tài trợ Ngoài CLB',
        reason: 'Tài trợ giải bóng đá',
        date: getTodayIsoDate(),
        month,
      },
    );

    expect(depRes.transaction.actorName).toBe('Nhà tài trợ Ngoài CLB');
    expect(depRes.transaction.memberId).toBe('');
    expect(depRes.transaction.amount).toBe(150000);
    expect(depRes.summary.clubBalance).toBe(before.summary.clubBalance + 150000);
    expect(depRes.summary.monthlyDeficit).toBe(before.summary.monthlyDeficit);

    // Treasurer withdraw without reason -> 400
    try {
      await mockRequest('fund.addTransaction', treasurerToken, {
        type: 'withdraw',
        amount: 40000,
        actorName: 'Trần Bảo Ngọc',
        reason: '   ',
        date: getTodayIsoDate(),
        month,
      });
      expect.unreachable('Expected treasurer withdraw without reason to fail');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(400);
    }

    // Treasurer withdraw with reason -> succeeds with negative amount
    const wdRes = await mockRequest<FundAddTransactionResponse>(
      'fund.addTransaction',
      treasurerToken,
      {
        type: 'withdraw',
        amount: 40000,
        actorName: 'Trần Bảo Ngọc',
        reason: 'Mua bóng tập luyện',
        date: getTodayIsoDate(),
        month,
      },
    );
    expect(wdRes.transaction.amount).toBe(-40000);
    expect(wdRes.summary.clubBalance).toBe(depRes.summary.clubBalance - 40000);

    // Admin withdraw without reason -> allowed
    const adminWd = await mockRequest<FundAddTransactionResponse>(
      'fund.addTransaction',
      adminToken,
      {
        type: 'withdraw',
        amount: 10000,
        reason: '',
        date: getTodayIsoDate(),
        month,
      },
    );
    expect(adminWd.transaction.amount).toBe(-10000);
    expect(adminWd.summary.clubBalance).toBe(wdRes.summary.clubBalance - 10000);
  });

  it('admin update, delete, and unmark immediately update clubBalance and monthlyDeficit', async () => {
    const adminToken = await loginAs('admin', 'admin123');
    const month = getCurrentMonth();

    const initial = await mockRequest<FundGetOverviewResponse>('fund.getOverview', adminToken, {
      month,
    });

    // Add deposit as admin without reason
    const added = await mockRequest<FundAddTransactionResponse>('fund.addTransaction', adminToken, {
      type: 'deposit',
      amount: 100000,
      date: getTodayIsoDate(),
      month,
    });
    expect(added.summary.clubBalance).toBe(initial.summary.clubBalance + 100000);

    // Update deposit amount from 100000 to 250000
    const updated = await mockRequest<FundUpdateTransactionResponse>(
      'fund.updateTransaction',
      adminToken,
      {
        id: added.transaction.id,
        amount: 250000,
        reason: '',
      },
    );
    expect(updated.transaction.amount).toBe(250000);
    expect(updated.summary.clubBalance).toBe(initial.summary.clubBalance + 250000);

    // Delete that deposit -> balance reverts
    const deleted = await mockRequest<FundDeleteTransactionResponse>(
      'fund.deleteTransaction',
      adminToken,
      { id: added.transaction.id },
    );
    expect(deleted.deleted).toBe(true);
    expect(deleted.summary.clubBalance).toBe(initial.summary.clubBalance);

    // Unmark an existing paid monthly fee -> reverts balance (-30000) and increases deficit (-30000)
    const paidFee = initial.monthlyFees.find((f) => f.paid);
    expect(paidFee).toBeDefined();

    const unmarked = await mockRequest<FundUnmarkMonthlyPaidResponse>(
      'fund.unmarkMonthlyPaid',
      adminToken,
      {
        month,
        memberId: paidFee!.memberId,
      },
    );
    expect(unmarked.summary.clubBalance).toBe(initial.summary.clubBalance - 30000);
    expect(unmarked.summary.monthlyDeficit).toBe(initial.summary.monthlyDeficit - 30000);
    expect(unmarked.summary.paidCount).toBe(initial.summary.paidCount - 1);

    // Verify member now shows unpaid
    const afterUnmark = await mockRequest<FundGetOverviewResponse>('fund.getOverview', adminToken, {
      month,
    });
    const feeAfter = afterUnmark.monthlyFees.find((f) => f.memberId === paidFee!.memberId);
    expect(feeAfter?.paid).toBe(false);
  });
});
