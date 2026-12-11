import {
  ApiEnvelope,
  AttendanceDeleteDateRequest,
  AttendanceDeleteDateResponse,
  AttendanceGetByDateRequest,
  AttendanceGetByDateResponse,
  AttendanceSaveBatchRequest,
  AttendanceSaveBatchResponse,
  FundAddTransactionRequest,
  FundAddTransactionResponse,
  FundDeleteTransactionRequest,
  FundDeleteTransactionResponse,
  FundGetOverviewRequest,
  FundGetOverviewResponse,
  FundMarkMonthlyPaidRequest,
  FundMarkMonthlyPaidResponse,
  FundUnmarkMonthlyPaidRequest,
  FundUnmarkMonthlyPaidResponse,
  FundUpdateTransactionRequest,
  FundUpdateTransactionResponse,
  LoginRequest,
  LoginResponse,
  MemberDeleteRequest,
  MemberDeleteResponse,
  MemberSaveRequest,
  MemberSaveResponse,
  MembersListRequest,
  MembersListResponse,
  MeResponse,
  UserDeleteRequest,
  UserDeleteResponse,
  UserSaveRequest,
  UserSaveResponse,
  UsersListResponse,
} from '../types';
import { ApiError } from './apiError';
import { mockRequest } from './mockApi';

export { ApiError };

export const TOKEN_STORAGE_KEY = 'hmc_auth_token';

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  }
}

function canUseStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

let memoryToken: string | null = null;

export function getStoredToken(): string | null {
  if (canUseStorage()) {
    try {
      return window.localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return memoryToken;
    }
  }
  return memoryToken;
}

export function setStoredToken(token: string | null): void {
  memoryToken = token;
  if (canUseStorage()) {
    try {
      if (token) {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }
}

export function clearStoredToken(): void {
  setStoredToken(null);
}

export function getApiBaseUrl(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (env?.VITE_API_URL ?? '').trim();
}

export function isMockMode(): boolean {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.VITE_USE_MOCK === 'true' || !getApiBaseUrl();
}

async function callAction<TRes>(
  action: string,
  payload: Record<string, unknown> = {},
  options?: { skipAuth?: boolean },
): Promise<TRes> {
  const token = options?.skipAuth ? undefined : getStoredToken() ?? undefined;

  if (isMockMode()) {
    try {
      return await mockRequest<TRes>(action, token, payload);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && action !== 'auth.login') {
        clearStoredToken();
        notifyUnauthorized();
      }
      throw error;
    }
  }

  const apiUrl = getApiBaseUrl();
  let response: Response;
  try {
    response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action,
        token,
        payload,
      }),
    });
  } catch {
    throw new ApiError('Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối mạng.', 0);
  }

  let parsed: ApiEnvelope<TRes>;
  try {
    parsed = (await response.json()) as ApiEnvelope<TRes>;
  } catch {
    throw new ApiError(
      `Máy chủ phản hồi không hợp lệ (HTTP ${response.status})`,
      response.status || 500,
    );
  }

  if (!response.ok && (parsed as { ok?: boolean }).ok !== false) {
    throw new ApiError(`Lỗi máy chủ (HTTP ${response.status})`, response.status);
  }

  if (!parsed || parsed.ok !== true) {
    const status = parsed && 'status' in parsed ? parsed.status : response.status || 500;
    const message =
      parsed && 'error' in parsed && parsed.error
        ? parsed.error
        : 'Đã có lỗi xảy ra khi xử lý yêu cầu';
    if (status === 401 && action !== 'auth.login') {
      clearStoredToken();
      notifyUnauthorized();
    }
    throw new ApiError(message, status);
  }

  return parsed.data;
}

export const api = {
  auth: {
    async login(payload: LoginRequest): Promise<LoginResponse> {
      const data = await callAction<LoginResponse>(
        'auth.login',
        payload as unknown as Record<string, unknown>,
        { skipAuth: true },
      );
      setStoredToken(data.token);
      return data;
    },
    me(): Promise<MeResponse> {
      return callAction<MeResponse>('auth.me');
    },
    logout(): void {
      clearStoredToken();
    },
  },

  members: {
    list(payload: MembersListRequest = {}): Promise<MembersListResponse> {
      return callAction<MembersListResponse>('members.list', payload as Record<string, unknown>);
    },
    save(payload: MemberSaveRequest): Promise<MemberSaveResponse> {
      return callAction<MemberSaveResponse>(
        'members.save',
        payload as unknown as Record<string, unknown>,
      );
    },
    delete(payload: MemberDeleteRequest): Promise<MemberDeleteResponse> {
      return callAction<MemberDeleteResponse>(
        'members.delete',
        payload as unknown as Record<string, unknown>,
      );
    },
  },

  attendance: {
    getByDate(payload: AttendanceGetByDateRequest): Promise<AttendanceGetByDateResponse> {
      return callAction<AttendanceGetByDateResponse>(
        'attendance.getByDate',
        payload as unknown as Record<string, unknown>,
      );
    },
    saveBatch(payload: AttendanceSaveBatchRequest): Promise<AttendanceSaveBatchResponse> {
      return callAction<AttendanceSaveBatchResponse>(
        'attendance.saveBatch',
        payload as unknown as Record<string, unknown>,
      );
    },
    deleteDate(payload: AttendanceDeleteDateRequest): Promise<AttendanceDeleteDateResponse> {
      return callAction<AttendanceDeleteDateResponse>(
        'attendance.deleteDate',
        payload as unknown as Record<string, unknown>,
      );
    },
  },

  fund: {
    getOverview(payload: FundGetOverviewRequest): Promise<FundGetOverviewResponse> {
      return callAction<FundGetOverviewResponse>(
        'fund.getOverview',
        payload as unknown as Record<string, unknown>,
      );
    },
    markMonthlyPaid(payload: FundMarkMonthlyPaidRequest): Promise<FundMarkMonthlyPaidResponse> {
      return callAction<FundMarkMonthlyPaidResponse>(
        'fund.markMonthlyPaid',
        payload as unknown as Record<string, unknown>,
      );
    },
    unmarkMonthlyPaid(
      payload: FundUnmarkMonthlyPaidRequest,
    ): Promise<FundUnmarkMonthlyPaidResponse> {
      return callAction<FundUnmarkMonthlyPaidResponse>(
        'fund.unmarkMonthlyPaid',
        payload as unknown as Record<string, unknown>,
      );
    },
    addTransaction(payload: FundAddTransactionRequest): Promise<FundAddTransactionResponse> {
      return callAction<FundAddTransactionResponse>(
        'fund.addTransaction',
        payload as unknown as Record<string, unknown>,
      );
    },
    updateTransaction(
      payload: FundUpdateTransactionRequest,
    ): Promise<FundUpdateTransactionResponse> {
      return callAction<FundUpdateTransactionResponse>(
        'fund.updateTransaction',
        payload as unknown as Record<string, unknown>,
      );
    },
    deleteTransaction(
      payload: FundDeleteTransactionRequest,
    ): Promise<FundDeleteTransactionResponse> {
      return callAction<FundDeleteTransactionResponse>(
        'fund.deleteTransaction',
        payload as unknown as Record<string, unknown>,
      );
    },
  },

  users: {
    list(): Promise<UsersListResponse> {
      return callAction<UsersListResponse>('users.list');
    },
    save(payload: UserSaveRequest): Promise<UserSaveResponse> {
      return callAction<UserSaveResponse>(
        'users.save',
        payload as unknown as Record<string, unknown>,
      );
    },
    delete(payload: UserDeleteRequest): Promise<UserDeleteResponse> {
      return callAction<UserDeleteResponse>(
        'users.delete',
        payload as unknown as Record<string, unknown>,
      );
    },
  },
};
