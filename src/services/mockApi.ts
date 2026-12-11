import {
  AttendanceDeleteDateRequest,
  AttendanceDeleteDateResponse,
  AttendanceGetByDateRequest,
  AttendanceGetByDateResponse,
  AttendanceRecord,
  AttendanceSaveBatchRequest,
  AttendanceSaveBatchResponse,
  AttendanceStatus,
  AuthUser,
  FundAddTransactionRequest,
  FundAddTransactionResponse,
  FundDeleteTransactionRequest,
  FundDeleteTransactionResponse,
  FundGetOverviewRequest,
  FundGetOverviewResponse,
  FundMarkMonthlyPaidRequest,
  FundMarkMonthlyPaidResponse,
  FundSummary,
  FundTransaction,
  FundUnmarkMonthlyPaidRequest,
  FundUnmarkMonthlyPaidResponse,
  FundUpdateTransactionRequest,
  FundUpdateTransactionResponse,
  LoginRequest,
  LoginResponse,
  Member,
  MemberDeleteRequest,
  MemberDeleteResponse,
  MemberSaveRequest,
  MemberSaveResponse,
  MembersListRequest,
  MembersListResponse,
  MeResponse,
  MONTHLY_FEE_AMOUNT,
  MonthlyFeeRecord,
  TransactionType,
  UserAccount,
  UserDeleteRequest,
  UserDeleteResponse,
  UserRole,
  UserSaveRequest,
  UserSaveResponse,
  UsersListResponse,
} from '../types';
import {
  getCurrentMonth,
  getMonthFromDate,
  getTodayIsoDate,
  isValidIsoDate,
  isValidMonth,
} from '../utils/format';
import { ApiError } from './apiError';

interface MockUserRecord extends UserAccount {
  password: string;
}

interface MockDatabase {
  users: MockUserRecord[];
  members: Member[];
  attendance: AttendanceRecord[];
  monthlyFees: MonthlyFeeRecord[];
  transactions: FundTransaction[];
  sessions: Record<string, string>; // token -> username
}

export const MOCK_DB_STORAGE_KEY = 'hmc_mock_db_v1';

export const SEED_ACCOUNTS: ReadonlyArray<{
  username: string;
  password: string;
  displayName: string;
  role: UserRole;
}> = [
  {
    username: 'admin',
    password: 'admin123',
    displayName: 'Quản trị viên CLB',
    role: 'admin',
  },
  {
    username: 'treasurer',
    password: 'treasurer123',
    displayName: 'Thủ quỹ CLB',
    role: 'treasurer',
  },
  {
    username: 'staff',
    password: 'staff123',
    displayName: 'Ban Điểm danh',
    role: 'staff',
  },
];

const SEED_MEMBERS: ReadonlyArray<Member> = [
  { id: 'M001', fullName: 'Nguyễn Minh Anh', className: '12A2', position: 'Chủ nhiệm', active: true },
  { id: 'M002', fullName: 'Trần Bảo Ngọc', className: '11A1', position: 'Thủ quỹ', active: true },
  { id: 'M003', fullName: 'Lê Hoàng Nam', className: '12A2', position: 'Thành viên', active: true },
  { id: 'M004', fullName: 'Phạm Thu Hà', className: '11A1', position: 'Thành viên', active: true },
  { id: 'M005', fullName: 'Vũ Đức Mạnh', className: '10A1', position: 'Thành viên', active: true },
  { id: 'M006', fullName: 'Đặng Khánh Linh', className: '10A1', position: 'Thành viên', active: true },
  { id: 'M007', fullName: 'Bùi Quang Huy', className: '11A2', position: 'Thành viên', active: true },
  { id: 'M008', fullName: 'Hoàng Thảo Vy', className: '12A1', position: 'Thành viên', active: true },
  { id: 'M009', fullName: 'Đỗ Tuấn Kiệt', className: '10A2', position: 'Thành viên', active: true },
  { id: 'M010', fullName: 'Ngô Phương Anh', className: '11A1', position: 'Thành viên', active: true },
  { id: 'M011', fullName: 'Trương Gia Bảo', className: '12A2', position: 'Thành viên', active: true },
  { id: 'M012', fullName: 'Lý Thanh Trúc', className: '10A1', position: 'Thành viên', active: true },
  { id: 'M013', fullName: 'Phan Quốc Bảo', className: '11A2', position: 'Thành viên', active: true },
  { id: 'M014', fullName: 'Võ Ngọc Hân', className: '12A1', position: 'Thành viên', active: true },
  { id: 'M015', fullName: 'Nguyễn Hải Đăng', className: '10A2', position: 'Thành viên', active: true },
  { id: 'M016', fullName: 'Trần Nhật Minh', className: '11A1', position: 'Thành viên', active: true },
  { id: 'M017', fullName: 'Lê Mai Phương', className: '12A2', position: 'Thành viên', active: true },
  { id: 'M018', fullName: 'Phạm Gia Hưng', className: '10A1', position: 'Thành viên', active: true },
];

let memoryDb: MockDatabase | null = null;

function canUseLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function getDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getTodayIsoDate(d);
}

function createTxId(suffix?: string): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const rand = suffix || Math.random().toString(36).slice(2, 6).toUpperCase();
  return `TX_${y}${m}${d}_${hh}${mm}${ss}_${rand}`;
}

function createSeedDatabase(): MockDatabase {
  const currentMonth = getCurrentMonth();
  const today = getTodayIsoDate();
  const pastSessionDate = getDateDaysAgo(7);
  const members: Member[] = SEED_MEMBERS.map((m) => ({ ...m }));

  const users: MockUserRecord[] = SEED_ACCOUNTS.map((u) => ({
    ...u,
    active: true,
  }));

  const monthlyFees: MonthlyFeeRecord[] = [];
  const transactions: FundTransaction[] = [];

  // Seed 6 paid members for the current month so initial balance & deficit are realistic
  const paidSeedCount = 6;
  const seedBaseTime = new Date();
  seedBaseTime.setDate(Math.max(1, seedBaseTime.getDate() - 2));

  for (let i = 0; i < paidSeedCount; i += 1) {
    const member = members[i];
    const txId = `TX_SEED_${currentMonth.replace('-', '')}_${member.id}`;
    const paidDate = `${currentMonth}-0${Math.min(9, i + 1)}`;
    const createdAt = new Date(seedBaseTime.getTime() + i * 60000).toISOString();

    transactions.push({
      id: txId,
      type: 'monthly_fee',
      amount: MONTHLY_FEE_AMOUNT,
      date: paidDate,
      month: currentMonth,
      actorName: member.fullName,
      memberId: member.id,
      reason: `Đóng quỹ tháng ${currentMonth}`,
      createdBy: 'treasurer',
      createdAt,
    });

    monthlyFees.push({
      id: `${currentMonth}_${member.id}`,
      month: currentMonth,
      memberId: member.id,
      memberName: member.fullName,
      className: member.className,
      amount: MONTHLY_FEE_AMOUNT,
      paid: true,
      paidDate,
      transactionId: txId,
      recordedBy: 'treasurer',
    });
  }

  // Seed 1 sponsor deposit and 1 club expense withdraw
  transactions.push({
    id: `TX_SEED_${currentMonth.replace('-', '')}_DEP1`,
    type: 'deposit',
    amount: 200000,
    date: `${currentMonth}-02`,
    month: currentMonth,
    actorName: 'Cựu thành viên khóa K24',
    memberId: '',
    reason: 'Tài trợ quỹ hoạt động đầu tháng',
    createdBy: 'treasurer',
    createdAt: new Date(seedBaseTime.getTime() + 10 * 60000).toISOString(),
  });

  transactions.push({
    id: `TX_SEED_${currentMonth.replace('-', '')}_WD1`,
    type: 'withdraw',
    amount: -50000,
    date: today,
    month: currentMonth,
    actorName: 'Trần Bảo Ngọc',
    memberId: '',
    reason: 'Mua nước uống và giấy note buổi sinh hoạt',
    createdBy: 'treasurer',
    createdAt: new Date(seedBaseTime.getTime() + 20 * 60000).toISOString(),
  });

  // Seed 1 past attendance session for history review
  const attendance: AttendanceRecord[] = members.map((member, index) => {
    let status: AttendanceStatus = 'present';
    let reason = '';
    if (index === 4) {
      status = 'absent_excused';
      reason = 'Đi thi học sinh giỏi cấp trường';
    } else if (index === 8) {
      status = 'absent_unexcused';
      reason = 'Không báo trước';
    } else if (index === 10) {
      status = 'late';
      reason = 'Kẹt xe đầu giờ';
    }
    return {
      id: `${pastSessionDate}_${member.id}`,
      date: pastSessionDate,
      memberId: member.id,
      memberName: member.fullName,
      className: member.className,
      status,
      reason,
      recordedBy: 'staff',
      updatedAt: `${pastSessionDate}T17:30:00.000Z`,
    };
  });

  return {
    users,
    members,
    attendance,
    monthlyFees,
    transactions,
    sessions: {},
  };
}

function loadDb(): MockDatabase {
  if (canUseLocalStorage()) {
    try {
      const raw = window.localStorage.getItem(MOCK_DB_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MockDatabase;
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.members)) {
          memoryDb = parsed;
          return parsed;
        }
      }
    } catch {
      // Fallback to memory/seed
    }
  }

  if (!memoryDb) {
    memoryDb = createSeedDatabase();
    saveDb(memoryDb);
  }
  return memoryDb;
}

function saveDb(db: MockDatabase): void {
  memoryDb = db;
  if (canUseLocalStorage()) {
    try {
      window.localStorage.setItem(MOCK_DB_STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Ignore storage quota errors in restricted contexts
    }
  }
}

export function resetMockDb(): void {
  const fresh = createSeedDatabase();
  memoryDb = fresh;
  if (canUseLocalStorage()) {
    try {
      window.localStorage.setItem(MOCK_DB_STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore
    }
  }
}

function requireAuthUser(db: MockDatabase, token?: string): MockUserRecord {
  if (!token) {
    throw new ApiError('Vui lòng đăng nhập để tiếp tục', 401);
  }
  const username = db.sessions[token];
  if (!username) {
    throw new ApiError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn', 401);
  }
  const user = db.users.find((u) => u.username === username);
  if (!user || !user.active) {
    throw new ApiError('Tài khoản không tồn tại hoặc đã bị khóa', 401);
  }
  return user;
}

function requireAdmin(user: MockUserRecord, message = 'Chỉ Quản trị viên mới có quyền thực hiện thao tác này'): void {
  if (user.role !== 'admin') {
    throw new ApiError(message, 403);
  }
}

function toAuthUser(user: MockUserRecord): AuthUser {
  return {
    username: user.username,
    displayName: user.displayName,
    role: user.role,
  };
}

function toUserAccount(user: MockUserRecord): UserAccount {
  return {
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    active: user.active,
  };
}

function getAvailableAttendanceDates(db: MockDatabase): string[] {
  const unique = new Set<string>();
  for (const record of db.attendance) {
    if (record.date) unique.add(record.date);
  }
  return Array.from(unique).sort((a, b) => b.localeCompare(a));
}

function computeFundSummary(db: MockDatabase, month: string): FundSummary {
  const activeMembers = db.members.filter((m) => m.active);
  const activeIds = new Set(activeMembers.map((m) => m.id));
  const clubBalance = db.transactions.reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  const paidMonthFees = db.monthlyFees.filter((f) => f.month === month && f.paid);
  const monthlyCollected = paidMonthFees.reduce((sum, f) => sum + Number(f.amount || 0), 0);
  const monthlyTarget = activeMembers.length * MONTHLY_FEE_AMOUNT;
  const monthlyDeficit = Math.min(0, monthlyCollected - monthlyTarget);

  const paidActiveCount = paidMonthFees.filter((f) => activeIds.has(f.memberId)).length;
  const totalActiveMembers = activeMembers.length;
  const unpaidCount = Math.max(0, totalActiveMembers - paidActiveCount);

  return {
    clubBalance,
    month,
    monthlyFeePerMember: MONTHLY_FEE_AMOUNT,
    totalActiveMembers,
    paidCount: paidActiveCount,
    unpaidCount,
    monthlyTarget,
    monthlyCollected,
    monthlyDeficit,
  };
}

function generateNextMemberId(members: Member[]): string {
  let maxNum = 0;
  for (const m of members) {
    const match = /^M(\d+)$/i.exec(m.id);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `M${String(maxNum + 1).padStart(3, '0')}`;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const VALID_ATTENDANCE_STATUSES: ReadonlySet<AttendanceStatus> = new Set([
  'present',
  'absent_excused',
  'absent_unexcused',
  'late',
]);

const VALID_USER_ROLES: ReadonlySet<UserRole> = new Set(['admin', 'treasurer', 'staff']);

export async function mockRequest<TRes>(
  action: string,
  token: string | undefined,
  rawPayload: Record<string, unknown> = {},
): Promise<TRes> {
  const db = loadDb();
  const payload = rawPayload ?? {};

  switch (action) {
    case 'auth.login': {
      const { username, password } = payload as unknown as LoginRequest;
      const cleanUsername = (username ?? '').trim();
      const cleanPassword = password ?? '';
      if (!cleanUsername || !cleanPassword) {
        throw new ApiError('Vui lòng nhập tên đăng nhập và mật khẩu', 400);
      }
      const user = db.users.find((u) => u.username === cleanUsername);
      if (!user || user.password !== cleanPassword) {
        throw new ApiError('Tên đăng nhập hoặc mật khẩu không đúng', 401);
      }
      if (!user.active) {
        throw new ApiError('Tài khoản đã bị khóa', 403);
      }
      const newToken = `mock_tok_${user.username}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      db.sessions[newToken] = user.username;
      saveDb(db);
      const result: LoginResponse = {
        token: newToken,
        user: toAuthUser(user),
      };
      return clone(result) as TRes;
    }

    case 'auth.me': {
      const user = requireAuthUser(db, token);
      const result: MeResponse = { user: toAuthUser(user) };
      return clone(result) as TRes;
    }

    case 'members.list': {
      const user = requireAuthUser(db, token);
      const { includeInactive } = payload as MembersListRequest;
      const showAll = user.role === 'admin' && Boolean(includeInactive);
      const members = showAll ? db.members : db.members.filter((m) => m.active);
      const result: MembersListResponse = { members };
      return clone(result) as TRes;
    }

    case 'members.save': {
      const user = requireAuthUser(db, token);
      requireAdmin(user, 'Chỉ Quản trị viên mới có quyền thêm/sửa thành viên');
      const { id, fullName, className, position, active } = payload as unknown as MemberSaveRequest;
      const cleanName = (fullName ?? '').trim();
      const cleanClass = (className ?? '').trim();
      const cleanPosition = (position ?? '').trim();
      if (!cleanName || !cleanClass || !cleanPosition) {
        throw new ApiError('Họ tên, Lớp và Chức vụ không được để trống', 400);
      }

      let saved: Member;
      if (id) {
        const idx = db.members.findIndex((m) => m.id === id);
        if (idx === -1) {
          throw new ApiError('Không tìm thấy thành viên cần cập nhật', 404);
        }
        saved = {
          ...db.members[idx],
          fullName: cleanName,
          className: cleanClass,
          position: cleanPosition,
          active: active !== undefined ? Boolean(active) : db.members[idx].active,
        };
        db.members[idx] = saved;
      } else {
        saved = {
          id: generateNextMemberId(db.members),
          fullName: cleanName,
          className: cleanClass,
          position: cleanPosition,
          active: active !== undefined ? Boolean(active) : true,
        };
        db.members.push(saved);
      }
      saveDb(db);
      const result: MemberSaveResponse = { member: saved };
      return clone(result) as TRes;
    }

    case 'members.delete': {
      const user = requireAuthUser(db, token);
      requireAdmin(user, 'Chỉ Quản trị viên mới có quyền xóa thành viên');
      const { id, hard } = payload as unknown as MemberDeleteRequest;
      if (!id) {
        throw new ApiError('Thiếu mã thành viên', 400);
      }
      const idx = db.members.findIndex((m) => m.id === id);
      if (idx === -1) {
        throw new ApiError('Không tìm thấy thành viên', 404);
      }
      if (hard) {
        db.members.splice(idx, 1);
      } else {
        db.members[idx] = { ...db.members[idx], active: false };
      }
      saveDb(db);
      const result: MemberDeleteResponse = { deleted: true, id };
      return clone(result) as TRes;
    }

    case 'attendance.getByDate': {
      requireAuthUser(db, token);
      const { date } = payload as unknown as AttendanceGetByDateRequest;
      if (!date || !isValidIsoDate(date)) {
        throw new ApiError('Ngày điểm danh không hợp lệ (YYYY-MM-DD)', 400);
      }
      const records = db.attendance.filter((r) => r.date === date);
      const result: AttendanceGetByDateResponse = {
        records,
        availableDates: getAvailableAttendanceDates(db),
      };
      return clone(result) as TRes;
    }

    case 'attendance.saveBatch': {
      const user = requireAuthUser(db, token);
      const { date, records } = payload as unknown as AttendanceSaveBatchRequest;
      if (!date || !isValidIsoDate(date)) {
        throw new ApiError('Ngày điểm danh không hợp lệ (YYYY-MM-DD)', 400);
      }
      if (!Array.isArray(records) || records.length === 0) {
        throw new ApiError('Danh sách điểm danh không hợp lệ', 400);
      }

      const memberMap = new Map(db.members.map((m) => [m.id, m]));
      const nowIso = new Date().toISOString();

      for (const item of records) {
        const member = memberMap.get(item.memberId);
        if (!member) {
          throw new ApiError(`Không tìm thấy thành viên ${item.memberId}`, 400);
        }
        if (!VALID_ATTENDANCE_STATUSES.has(item.status)) {
          throw new ApiError(`Trạng thái điểm danh không hợp lệ: ${item.status}`, 400);
        }
        const cleanReason = (item.reason ?? '').trim();
        if (
          user.role !== 'admin' &&
          (item.status === 'absent_excused' || item.status === 'absent_unexcused') &&
          !cleanReason
        ) {
          throw new ApiError(
            `Vui lòng nhập lý do vắng cho thành viên ${member.fullName}`,
            400,
          );
        }
      }

      for (const item of records) {
        const member = memberMap.get(item.memberId)!;
        const cleanReason = item.status === 'present' ? '' : (item.reason ?? '').trim();
        const recordId = `${date}_${member.id}`;
        const updatedRecord: AttendanceRecord = {
          id: recordId,
          date,
          memberId: member.id,
          memberName: member.fullName,
          className: member.className,
          status: item.status,
          reason: cleanReason,
          recordedBy: user.username,
          updatedAt: nowIso,
        };
        const existingIdx = db.attendance.findIndex((r) => r.id === recordId);
        if (existingIdx >= 0) {
          db.attendance[existingIdx] = updatedRecord;
        } else {
          db.attendance.push(updatedRecord);
        }
      }

      saveDb(db);
      const dateRecords = db.attendance.filter((r) => r.date === date);
      const result: AttendanceSaveBatchResponse = {
        records: dateRecords,
        availableDates: getAvailableAttendanceDates(db),
      };
      return clone(result) as TRes;
    }

    case 'attendance.deleteDate': {
      const user = requireAuthUser(db, token);
      requireAdmin(user, 'Chỉ Quản trị viên mới có quyền xóa ngày điểm danh');
      const { date } = payload as unknown as AttendanceDeleteDateRequest;
      if (!date || !isValidIsoDate(date)) {
        throw new ApiError('Ngày điểm danh không hợp lệ', 400);
      }
      db.attendance = db.attendance.filter((r) => r.date !== date);
      saveDb(db);
      const result: AttendanceDeleteDateResponse = { deleted: true, date };
      return clone(result) as TRes;
    }

    case 'fund.getOverview': {
      requireAuthUser(db, token);
      const { month: rawMonth } = payload as Partial<FundGetOverviewRequest>;
      const month = rawMonth && isValidMonth(rawMonth) ? rawMonth : getCurrentMonth();

      const activeMembers = db.members.filter((m) => m.active);
      const activeIds = new Set(activeMembers.map((m) => m.id));
      const paidMap = new Map<string, MonthlyFeeRecord>();
      const extraPaidForInactive: MonthlyFeeRecord[] = [];
      for (const fee of db.monthlyFees) {
        if (fee.month === month && fee.paid) {
          if (activeIds.has(fee.memberId)) {
            paidMap.set(fee.memberId, fee);
          } else {
            extraPaidForInactive.push(fee);
          }
        }
      }

      const monthlyFees: MonthlyFeeRecord[] = [
        ...activeMembers.map((member) => {
          const existing = paidMap.get(member.id);
          if (existing) return existing;
          return {
            id: `${month}_${member.id}`,
            month,
            memberId: member.id,
            memberName: member.fullName,
            className: member.className,
            amount: MONTHLY_FEE_AMOUNT,
            paid: false,
            paidDate: '',
            transactionId: '',
            recordedBy: '',
          };
        }),
        ...extraPaidForInactive,
      ];

      const transactions = [...db.transactions].sort((a, b) => {
        const dateCmp = b.date.localeCompare(a.date);
        if (dateCmp !== 0) return dateCmp;
        return b.createdAt.localeCompare(a.createdAt);
      });

      const result: FundGetOverviewResponse = {
        summary: computeFundSummary(db, month),
        monthlyFees,
        transactions,
      };
      return clone(result) as TRes;
    }

    case 'fund.markMonthlyPaid': {
      const user = requireAuthUser(db, token);
      if (user.role === 'staff') {
        throw new ApiError('Tài khoản Điểm danh chỉ có quyền xem quỹ', 403);
      }
      const { month, memberId, date } = payload as unknown as FundMarkMonthlyPaidRequest;
      if (!month || !isValidMonth(month)) {
        throw new ApiError('Tháng không hợp lệ (YYYY-MM)', 400);
      }
      if (!memberId) {
        throw new ApiError('Thiếu mã thành viên', 400);
      }
      const member = db.members.find((m) => m.id === memberId && m.active);
      if (!member) {
        throw new ApiError('Không tìm thấy thành viên đang hoạt động', 404);
      }

      const duplicate = db.monthlyFees.find(
        (f) => f.month === month && f.memberId === memberId && f.paid,
      );
      if (duplicate) {
        throw new ApiError(
          `Thành viên ${member.fullName} đã nộp quỹ tháng ${month} rồi`,
          409,
        );
      }

      const paidDate = date && isValidIsoDate(date) ? date : getTodayIsoDate();
      const tx: FundTransaction = {
        id: createTxId(),
        type: 'monthly_fee',
        amount: MONTHLY_FEE_AMOUNT,
        date: paidDate,
        month,
        actorName: member.fullName,
        memberId: member.id,
        reason: `Đóng quỹ tháng ${month}`,
        createdBy: user.username,
        createdAt: new Date().toISOString(),
      };

      const feeId = `${month}_${member.id}`;
      const monthlyFee: MonthlyFeeRecord = {
        id: feeId,
        month,
        memberId: member.id,
        memberName: member.fullName,
        className: member.className,
        amount: MONTHLY_FEE_AMOUNT,
        paid: true,
        paidDate,
        transactionId: tx.id,
        recordedBy: user.username,
      };

      db.transactions.push(tx);
      const existingFeeIdx = db.monthlyFees.findIndex((f) => f.id === feeId);
      if (existingFeeIdx >= 0) {
        db.monthlyFees[existingFeeIdx] = monthlyFee;
      } else {
        db.monthlyFees.push(monthlyFee);
      }

      saveDb(db);
      const result: FundMarkMonthlyPaidResponse = {
        monthlyFee,
        transaction: tx,
        summary: computeFundSummary(db, month),
      };
      return clone(result) as TRes;
    }

    case 'fund.unmarkMonthlyPaid': {
      const user = requireAuthUser(db, token);
      requireAdmin(user, 'Chỉ Quản trị viên mới có quyền hủy trạng thái nộp quỹ');
      const { month, memberId } = payload as unknown as FundUnmarkMonthlyPaidRequest;
      if (!month || !isValidMonth(month) || !memberId) {
        throw new ApiError('Thiếu thông tin tháng hoặc thành viên', 400);
      }

      const feeIdx = db.monthlyFees.findIndex(
        (f) => f.month === month && f.memberId === memberId && f.paid,
      );
      if (feeIdx === -1) {
        throw new ApiError('Không tìm thấy bản ghi đã nộp quỹ để hủy', 404);
      }

      const fee = db.monthlyFees[feeIdx];
      db.monthlyFees.splice(feeIdx, 1);
      if (fee.transactionId) {
        db.transactions = db.transactions.filter((tx) => tx.id !== fee.transactionId);
      }

      saveDb(db);
      const result: FundUnmarkMonthlyPaidResponse = {
        summary: computeFundSummary(db, month),
      };
      return clone(result) as TRes;
    }

    case 'fund.addTransaction': {
      const user = requireAuthUser(db, token);
      if (user.role === 'staff') {
        throw new ApiError('Tài khoản Điểm danh chỉ có quyền xem quỹ', 403);
      }
      const { type, amount, actorName, reason, date, month } =
        payload as unknown as FundAddTransactionRequest;

      if (user.role === 'treasurer') {
        if (type !== 'deposit' && type !== 'withdraw') {
          throw new ApiError('Thủ quỹ chỉ được phép thực hiện Thêm quỹ hoặc Rút quỹ', 403);
        }
        if (!actorName || !actorName.trim()) {
          throw new ApiError('Vui lòng nhập tên người tài trợ / người liên quan', 400);
        }
        if (!reason || !reason.trim()) {
          throw new ApiError('Thủ quỹ bắt buộc phải nhập lý do giao dịch', 400);
        }
      } else if (type !== 'deposit' && type !== 'withdraw' && type !== 'admin_adjust') {
        throw new ApiError('Loại giao dịch không hợp lệ', 400);
      }

      const numericAmount = Number(amount);
      if (!Number.isFinite(numericAmount)) {
        throw new ApiError('Số tiền không hợp lệ', 400);
      }

      let signedAmount: number;
      if (type === 'deposit') {
        if (numericAmount <= 0) {
          throw new ApiError('Số tiền thêm quỹ phải lớn hơn 0', 400);
        }
        signedAmount = Math.round(numericAmount);
      } else if (type === 'withdraw') {
        if (numericAmount <= 0) {
          throw new ApiError('Số tiền rút quỹ phải lớn hơn 0', 400);
        }
        signedAmount = -Math.round(numericAmount);
      } else {
        // admin_adjust: non-zero positive or negative
        if (Math.round(numericAmount) === 0) {
          throw new ApiError('Số tiền điều chỉnh phải khác 0', 400);
        }
        signedAmount = Math.round(numericAmount);
      }

      const txDate = date && isValidIsoDate(date) ? date : getTodayIsoDate();
      const txMonth = month && isValidMonth(month) ? month : getMonthFromDate(txDate);
      const cleanActor = (actorName ?? '').trim() || user.displayName;
      const cleanReason = (reason ?? '').trim();

      const tx: FundTransaction = {
        id: createTxId(),
        type,
        amount: signedAmount,
        date: txDate,
        month: txMonth,
        actorName: cleanActor,
        memberId: '',
        reason: cleanReason,
        createdBy: user.username,
        createdAt: new Date().toISOString(),
      };

      db.transactions.push(tx);
      saveDb(db);
      const result: FundAddTransactionResponse = {
        transaction: tx,
        summary: computeFundSummary(db, txMonth),
      };
      return clone(result) as TRes;
    }

    case 'fund.updateTransaction': {
      const user = requireAuthUser(db, token);
      requireAdmin(user, 'Chỉ Quản trị viên mới có quyền sửa giao dịch quỹ');
      const { id, type, amount, actorName, reason, date, month } =
        payload as unknown as FundUpdateTransactionRequest;

      if (!id) {
        throw new ApiError('Thiếu mã giao dịch', 400);
      }
      const idx = db.transactions.findIndex((t) => t.id === id);
      if (idx === -1) {
        throw new ApiError('Không tìm thấy giao dịch cần sửa', 404);
      }

      const current = db.transactions[idx];
      const nextType: TransactionType = type ?? current.type;
      let nextAmount = current.amount;
      if (amount !== undefined) {
        const numeric = Number(amount);
        if (!Number.isFinite(numeric) || Math.round(numeric) === 0) {
          throw new ApiError('Số tiền giao dịch không hợp lệ', 400);
        }
        if (nextType === 'deposit' || nextType === 'monthly_fee') {
          if (numeric <= 0) {
            throw new ApiError('Số tiền thu quỹ phải lớn hơn 0', 400);
          }
          nextAmount = Math.round(numeric);
        } else if (nextType === 'withdraw') {
          nextAmount = -Math.abs(Math.round(numeric));
        } else {
          nextAmount = Math.round(numeric);
        }
      }

      const nextDate = date && isValidIsoDate(date) ? date : current.date;
      const nextMonth = month && isValidMonth(month) ? month : getMonthFromDate(nextDate);

      const updated: FundTransaction = {
        ...current,
        type: nextType,
        amount: nextAmount,
        actorName: actorName !== undefined ? actorName.trim() : current.actorName,
        reason: reason !== undefined ? reason.trim() : current.reason,
        date: nextDate,
        month: nextMonth,
      };
      db.transactions[idx] = updated;
      saveDb(db);
      const result: FundUpdateTransactionResponse = {
        transaction: updated,
        summary: computeFundSummary(db, updated.month),
      };
      return clone(result) as TRes;
    }

    case 'fund.deleteTransaction': {
      const user = requireAuthUser(db, token);
      requireAdmin(user, 'Chỉ Quản trị viên mới có quyền xóa giao dịch quỹ');
      const { id } = payload as unknown as FundDeleteTransactionRequest;
      if (!id) {
        throw new ApiError('Thiếu mã giao dịch', 400);
      }
      const idx = db.transactions.findIndex((t) => t.id === id);
      if (idx === -1) {
        throw new ApiError('Không tìm thấy giao dịch cần xóa', 404);
      }

      const target = db.transactions[idx];
      db.transactions.splice(idx, 1);

      if (target.type === 'monthly_fee') {
        db.monthlyFees = db.monthlyFees.filter((f) => f.transactionId !== target.id);
      }

      saveDb(db);
      const result: FundDeleteTransactionResponse = {
        deleted: true,
        id,
        summary: computeFundSummary(db, target.month || getCurrentMonth()),
      };
      return clone(result) as TRes;
    }

    case 'users.list': {
      const user = requireAuthUser(db, token);
      requireAdmin(user, 'Chỉ Quản trị viên mới có quyền xem danh sách tài khoản');
      const result: UsersListResponse = {
        users: db.users.map(toUserAccount),
      };
      return clone(result) as TRes;
    }

    case 'users.save': {
      const user = requireAuthUser(db, token);
      requireAdmin(user, 'Chỉ Quản trị viên mới có quyền quản lý tài khoản');
      const { username, password, displayName, role, active } =
        payload as unknown as UserSaveRequest;

      const cleanUsername = (username ?? '').trim();
      const cleanDisplayName = (displayName ?? '').trim();
      if (!cleanUsername || !cleanDisplayName) {
        throw new ApiError('Tên đăng nhập và Tên hiển thị không được để trống', 400);
      }
      if (!VALID_USER_ROLES.has(role)) {
        throw new ApiError('Vai trò tài khoản không hợp lệ', 400);
      }

      const idx = db.users.findIndex((u) => u.username === cleanUsername);
      let savedUser: MockUserRecord;
      if (idx >= 0) {
        const nextActive = active !== undefined ? Boolean(active) : db.users[idx].active;
        if (cleanUsername === user.username && !nextActive) {
          throw new ApiError('Không thể tự khóa tài khoản đang đăng nhập', 400);
        }
        savedUser = {
          ...db.users[idx],
          displayName: cleanDisplayName,
          role,
          active: nextActive,
          password: password && password.trim() ? password.trim() : db.users[idx].password,
        };
        db.users[idx] = savedUser;
      } else {
        if (!password || !password.trim()) {
          throw new ApiError('Vui lòng nhập mật khẩu cho tài khoản mới', 400);
        }
        savedUser = {
          username: cleanUsername,
          password: password.trim(),
          displayName: cleanDisplayName,
          role,
          active: active !== undefined ? Boolean(active) : true,
        };
        db.users.push(savedUser);
      }

      saveDb(db);
      const result: UserSaveResponse = { user: toUserAccount(savedUser) };
      return clone(result) as TRes;
    }

    case 'users.delete': {
      const user = requireAuthUser(db, token);
      requireAdmin(user, 'Chỉ Quản trị viên mới có quyền xóa tài khoản');
      const { username } = payload as unknown as UserDeleteRequest;
      const cleanUsername = (username ?? '').trim();
      if (!cleanUsername) {
        throw new ApiError('Thiếu tên đăng nhập', 400);
      }
      if (cleanUsername === user.username) {
        throw new ApiError('Không thể xóa tài khoản đang đăng nhập', 400);
      }
      const idx = db.users.findIndex((u) => u.username === cleanUsername);
      if (idx === -1) {
        throw new ApiError('Không tìm thấy tài khoản', 404);
      }
      db.users.splice(idx, 1);
      for (const [tok, uname] of Object.entries(db.sessions)) {
        if (uname === cleanUsername) {
          delete db.sessions[tok];
        }
      }
      saveDb(db);
      const result: UserDeleteResponse = { deleted: true, username: cleanUsername };
      return clone(result) as TRes;
    }

    default:
      throw new ApiError(`API action không được hỗ trợ: ${action}`, 400);
  }
}
