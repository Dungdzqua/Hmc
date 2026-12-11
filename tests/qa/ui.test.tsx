import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { api, setStoredToken } from '../../src/services/api';
import { mockRequest } from '../../src/services/mockApi';
import { LoginResponse } from '../../src/types';
import { setupCleanTestEnv } from './testHelpers';

async function authenticateInStorage(username: string, password: string): Promise<void> {
  const res = await mockRequest<LoginResponse>('auth.login', undefined, { username, password });
  setStoredToken(res.token);
}

describe('UI Integration Tests (QA)', () => {
  beforeEach(() => {
    setupCleanTestEnv();
    window.location.hash = '#/login';
  });

  afterEach(() => {
    cleanup();
  });

  it('LoginPage: displays error on invalid credentials and logs in cleanly on valid credentials', async () => {
    render(<App />);

    const usernameInput = await screen.findByLabelText('Tên đăng nhập');
    const passwordInput = screen.getByLabelText('Mật khẩu');
    const submitBtn = screen.getByRole('button', { name: /Đăng nhập/i });

    // Invalid credentials
    fireEvent.change(usernameInput, { target: { value: 'staff' } });
    fireEvent.change(passwordInput, { target: { value: 'wrongpass' } });
    fireEvent.click(submitBtn);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Tên đăng nhập hoặc mật khẩu không đúng');

    // Valid credentials
    fireEvent.change(passwordInput, { target: { value: 'staff123' } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Điểm danh CLB HMC')).toBeTruthy();
    });
  });

  it('App & AdminPage: hides Quản trị menu and redirects away from #/admin for staff & treasurer; allows admin', async () => {
    // 1. Staff
    await authenticateInStorage('staff', 'staff123');
    window.location.hash = '#/admin';
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Điểm danh CLB HMC')).toBeTruthy();
    });
    expect(screen.queryByText('Quản trị')).toBeNull();
    expect(screen.queryByText('Quản trị Hệ thống')).toBeNull();
    expect(window.location.hash).toBe('#/attendance');

    cleanup();

    // 2. Treasurer
    setupCleanTestEnv();
    await authenticateInStorage('treasurer', 'treasurer123');
    window.location.hash = '#/admin';
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Điểm danh CLB HMC')).toBeTruthy();
    });
    expect(screen.queryByText('Quản trị')).toBeNull();
    expect(screen.queryByText('Quản trị Hệ thống')).toBeNull();
    expect(window.location.hash).toBe('#/attendance');

    cleanup();

    // 3. Admin
    setupCleanTestEnv();
    await authenticateInStorage('admin', 'admin123');
    window.location.hash = '#/admin';
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Quản trị Hệ thống')).toBeTruthy();
    });
    expect(screen.getAllByText('Quản trị').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: /Quản lý Thành viên/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Quản lý Tài khoản/i })).toBeTruthy();

    // Admin adds a member via UI modal
    fireEvent.click(screen.getByRole('button', { name: /Thêm thành viên/i }));
    const modalDialog = await screen.findByRole('dialog');
    const nameInput = within(modalDialog).getByLabelText(/Họ tên/i);
    const classInput = within(modalDialog).getByLabelText(/Lớp/i);
    const posInput = within(modalDialog).getByLabelText(/Chức vụ/i);

    fireEvent.change(nameInput, { target: { value: 'Nguyễn QA UI' } });
    fireEvent.change(classInput, { target: { value: '11A2' } });
    fireEvent.change(posInput, { target: { value: 'Thành viên' } });

    const saveBtn = within(modalDialog).getByRole('button', { name: /Thêm thành viên|Lưu/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getAllByText('Nguyễn QA UI').length).toBeGreaterThan(0);
    });
    const listAfter = await api.members.list({ includeInactive: true });
    expect(listAfter.members.some((m) => m.fullName === 'Nguyễn QA UI')).toBe(true);
  });

  it('AttendancePage: blocks save when absent lacks reason for staff; summary modal groups by class without copy button', async () => {
    await authenticateInStorage('staff', 'staff123');
    window.location.hash = '#/attendance';
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Minh Anh')).toBeTruthy();
    });

    // Mark first member as Vắng CP without reason
    const firstGroup = screen.getByRole('group', {
      name: 'Trạng thái điểm danh cho Nguyễn Minh Anh',
    });
    fireEvent.click(within(firstGroup).getByRole('button', { name: 'Vắng CP' }));

    // Mark second member (Trần Bảo Ngọc, 11A1) as Muộn without reason
    const secondGroup = screen.getByRole('group', {
      name: 'Trạng thái điểm danh cho Trần Bảo Ngọc',
    });
    fireEvent.click(within(secondGroup).getByRole('button', { name: 'Muộn' }));

    // Try saving without reason on absent -> should be blocked with error message
    fireEvent.click(screen.getByRole('button', { name: /Lưu điểm danh/i }));

    await waitFor(() => {
      const alerts = screen.getAllByRole('alert');
      expect(alerts.some((a) => a.textContent?.includes('Vui lòng nhập lý do vắng'))).toBe(true);
    });

    // Enter reason for absent member, then save succeeds
    const reasonInput = screen.getByLabelText('Lý do cho Nguyễn Minh Anh');
    fireEvent.change(reasonInput, { target: { value: 'Bị ốm xin nghỉ' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu điểm danh/i }));

    await waitFor(() => {
      expect(screen.getByText(/Đã lưu điểm danh ngày/i)).toBeTruthy();
    });

    // Open summary modal
    fireEvent.click(screen.getByRole('button', { name: /Tổng kết buổi điểm danh/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Tổng kết buổi điểm danh')).toBeTruthy();
    expect(within(dialog).getByText('Lớp 12A2')).toBeTruthy();
    expect(within(dialog).getByText('Lớp 11A1')).toBeTruthy();
    expect(within(dialog).getByText('Bị ốm xin nghỉ')).toBeTruthy();
    expect(within(dialog).getByText(/Đi muộn cuối buổi theo lớp/i)).toBeTruthy();

    // Must have NO quick-copy button
    const modalButtons = within(dialog).getAllByRole('button');
    for (const btn of modalButtons) {
      const label = (btn.textContent || '') + ' ' + (btn.getAttribute('aria-label') || '');
      expect(label.toLowerCase()).not.toMatch(/copy|sao chép/);
    }
  });

  it('FundPage: enforces staff read-only vs treasurer actions, Chưa nộp filter, and transaction detail modal', async () => {
    // 1. Staff view: 3 summary cards visible, action buttons hidden
    await authenticateInStorage('staff', 'staff123');
    window.location.hash = '#/fund';
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Hũ quỹ CLB')).toBeTruthy();
    });
    expect(screen.getByText('Quỹ còn thiếu tháng này')).toBeTruthy();
    expect(screen.getByText('Tiến độ nộp quỹ')).toBeTruthy();

    const staffSummarySection = screen.getByRole('region', { name: 'Tổng quan quỹ CLB' });
    expect(within(staffSummarySection).queryByRole('button', { name: /Thêm quỹ/i })).toBeNull();
    expect(within(staffSummarySection).queryByRole('button', { name: /Rút quỹ/i })).toBeNull();
    expect(
      within(staffSummarySection).queryByRole('button', { name: /Điều chỉnh số dư/i }),
    ).toBeNull();

    const staffFeeSection = screen.getByRole('region', { name: 'Nộp quỹ tháng' });
    expect(
      within(staffFeeSection).queryByRole('button', { name: /Đã nộp \(30\.000đ\)/i }),
    ).toBeNull();
    expect(within(staffFeeSection).queryByRole('button', { name: /Hủy nộp/i })).toBeNull();

    const staffTxSection = screen.getByRole('region', { name: 'Lịch sử giao dịch quỹ' });
    expect(within(staffTxSection).queryByRole('button', { name: /^Sửa/i })).toBeNull();
    expect(within(staffTxSection).queryByRole('button', { name: /^Xóa/i })).toBeNull();

    cleanup();

    // 2. Treasurer view
    setupCleanTestEnv();
    await authenticateInStorage('treasurer', 'treasurer123');
    window.location.hash = '#/fund';
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Hũ quỹ CLB')).toBeTruthy();
    });

    const treasurerSummarySection = screen.getByRole('region', { name: 'Tổng quan quỹ CLB' });
    expect(within(treasurerSummarySection).getByRole('button', { name: /Thêm quỹ/i })).toBeTruthy();
    expect(within(treasurerSummarySection).getByRole('button', { name: /Rút quỹ/i })).toBeTruthy();
    expect(
      within(treasurerSummarySection).queryByRole('button', { name: /Điều chỉnh số dư/i }),
    ).toBeNull();

    const treasurerTxSection = screen.getByRole('region', { name: 'Lịch sử giao dịch quỹ' });
    expect(within(treasurerTxSection).queryByRole('button', { name: /^Sửa/i })).toBeNull();
    expect(within(treasurerTxSection).queryByRole('button', { name: /^Xóa/i })).toBeNull();

    const feeSection = screen.getByRole('region', { name: 'Nộp quỹ tháng' });
    expect(within(feeSection).queryByRole('button', { name: /Hủy nộp/i })).toBeNull();
    const markButtons = within(feeSection).getAllByRole('button', { name: /Đã nộp \(30\.000đ\)/i });
    expect(markButtons.length).toBeGreaterThan(0);

    // Filter Chưa nộp
    const unpaidFilterBtn = within(feeSection).getByRole('button', { name: /^Chưa nộp \(/i });
    fireEvent.click(unpaidFilterBtn);

    const itemsAfterFilter = within(feeSection).getAllByRole('listitem');
    expect(itemsAfterFilter.length).toBe(markButtons.length);

    // Mark first unpaid member as paid and verify progress updates
    const initialMarkCount = markButtons.length;
    fireEvent.click(within(feeSection).getAllByRole('button', { name: /Đã nộp \(30\.000đ\)/i })[0]);
    await waitFor(() => {
      expect(within(feeSection).getAllByRole('listitem').length).toBe(initialMarkCount - 1);
    });

    // Click transaction row -> opens detail modal with reason & date
    const txRow = within(treasurerTxSection).getByRole('button', {
      name: /Xem chi tiết giao dịch Thêm quỹ - Cựu thành viên khóa K24/i,
    });
    fireEvent.click(txRow);

    const detailDialog = await screen.findByRole('dialog');
    expect(within(detailDialog).getByText('Chi tiết giao dịch quỹ')).toBeTruthy();
    expect(within(detailDialog).getByText('Tài trợ quỹ hoạt động đầu tháng')).toBeTruthy();
    expect(within(detailDialog).getByText('Ngày nộp / rút')).toBeTruthy();
  });
});
