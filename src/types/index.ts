export type UserRole = 'admin' | 'treasurer' | 'staff';

export type AttendanceStatus =
  | 'present'
  | 'absent_excused'
  | 'absent_unexcused'
  | 'late';

export type TransactionType =
  | 'monthly_fee'
  | 'deposit'
  | 'withdraw'
  | 'admin_adjust';

export const MONTHLY_FEE_AMOUNT = 30000;

export interface AuthUser {
  username: string;
  displayName: string;
  role: UserRole;
}

export interface UserAccount {
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
}

export interface Member {
  id: string;
  fullName: string;
  className: string;
  position: string;
  active: boolean;
}

export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  memberId: string;
  memberName: string;
  className: string;
  status: AttendanceStatus;
  reason: string;
  recordedBy: string;
  updatedAt: string;
}

export interface MonthlyFeeRecord {
  id: string;
  month: string; // YYYY-MM
  memberId: string;
  memberName: string;
  className: string;
  amount: number; // default 30000
  paid: boolean;
  paidDate: string;
  transactionId: string;
  recordedBy: string;
}

export interface FundTransaction {
  id: string;
  type: TransactionType;
  amount: number; // + thu, - chi
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  actorName: string; // Thành viên nộp / Người tài trợ / Người rút
  memberId?: string;
  reason: string;
  createdBy: string;
  createdAt: string;
}

export interface FundSummary {
  clubBalance: number;
  month: string;
  monthlyFeePerMember: number; // 30000
  totalActiveMembers: number;
  paidCount: number;
  unpaidCount: number;
  monthlyTarget: number;
  monthlyCollected: number;
  monthlyDeficit: number; // <= 0 (số âm hoặc 0)
}

// API Envelope & Request/Response contracts

export interface ApiSuccessResponse<T> {
  ok: true;
  data: T;
}

export interface ApiErrorResponse {
  ok: false;
  status: number;
  error: string;
}

export type ApiEnvelope<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

export interface MeResponse {
  user: AuthUser;
}

export interface MembersListRequest {
  includeInactive?: boolean;
}

export interface MembersListResponse {
  members: Member[];
}

export interface MemberSaveRequest {
  id?: string;
  fullName: string;
  className: string;
  position: string;
  active?: boolean;
}

export interface MemberSaveResponse {
  member: Member;
}

export interface MemberDeleteRequest {
  id: string;
  hard?: boolean;
}

export interface MemberDeleteResponse {
  deleted: true;
  id: string;
}

export interface AttendanceGetByDateRequest {
  date: string;
}

export interface AttendanceGetByDateResponse {
  records: AttendanceRecord[];
  availableDates: string[];
}

export interface AttendanceSaveItem {
  memberId: string;
  status: AttendanceStatus;
  reason?: string;
}

export interface AttendanceSaveBatchRequest {
  date: string;
  records: AttendanceSaveItem[];
}

export interface AttendanceSaveBatchResponse {
  records: AttendanceRecord[];
  availableDates: string[];
}

export interface AttendanceDeleteDateRequest {
  date: string;
}

export interface AttendanceDeleteDateResponse {
  deleted: true;
  date: string;
}

export interface FundGetOverviewRequest {
  month: string;
}

export interface FundGetOverviewResponse {
  summary: FundSummary;
  monthlyFees: MonthlyFeeRecord[];
  transactions: FundTransaction[];
}

export interface FundMarkMonthlyPaidRequest {
  month: string;
  memberId: string;
  date?: string;
}

export interface FundMarkMonthlyPaidResponse {
  monthlyFee: MonthlyFeeRecord;
  transaction: FundTransaction;
  summary: FundSummary;
}

export interface FundUnmarkMonthlyPaidRequest {
  month: string;
  memberId: string;
}

export interface FundUnmarkMonthlyPaidResponse {
  summary: FundSummary;
}

export interface FundAddTransactionRequest {
  type: 'deposit' | 'withdraw' | 'admin_adjust';
  amount: number;
  actorName?: string;
  reason?: string;
  date?: string;
  month?: string;
}

export interface FundAddTransactionResponse {
  transaction: FundTransaction;
  summary: FundSummary;
}

export interface FundUpdateTransactionRequest {
  id: string;
  type?: TransactionType;
  amount?: number;
  actorName?: string;
  reason?: string;
  date?: string;
  month?: string;
}

export interface FundUpdateTransactionResponse {
  transaction: FundTransaction;
  summary: FundSummary;
}

export interface FundDeleteTransactionRequest {
  id: string;
}

export interface FundDeleteTransactionResponse {
  deleted: true;
  id: string;
  summary: FundSummary;
}

export interface UsersListResponse {
  users: UserAccount[];
}

export interface UserSaveRequest {
  username: string;
  password?: string;
  displayName: string;
  role: UserRole;
  active?: boolean;
}

export interface UserSaveResponse {
  user: UserAccount;
}

export interface UserDeleteRequest {
  username: string;
}

export interface UserDeleteResponse {
  deleted: true;
  username: string;
}
