import axios from 'axios';
import type { ApiResponse, Page } from '../types/domain';
import { isRestrictedToken } from './tokenClaims';

export const TOKEN_KEY = 'auth_token';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8081/api/v1',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Lưới phòng thủ cho phiên hạn chế (thường chỉ xảy ra khi token thay đổi giữa chừng
    // vì PrivateRoute đã chặn từ đầu): đưa về /profile thay vì hiện lỗi 403 khó hiểu.
    if (error.response?.status === 403
      && isRestrictedToken(localStorage.getItem(TOKEN_KEY))
      && window.location.pathname !== '/profile') {
      window.location.href = '/profile';
    }
    if (error.response?.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem('auth_username');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  },
);

/** Unwraps the standard {success,message,data} envelope used by most endpoints. */
export async function unwrap<T>(request: Promise<{ data: ApiResponse<T> }>): Promise<T> {
  const response = await request;
  return response.data.data;
}

/** FE-6: xung đột lạc quan 409 — trang gọi dùng tín hiệu này để tự tải lại danh sách. */
export function isConflict(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 409;
}

export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | Map<string, string> | undefined;
    if (error.response?.status === 409) {
      const serverText = data && typeof data === 'object' && 'message' in data && data.message
        ? data.message
        : 'This record was changed by another user';
      // FE-6: thông báo xung đột thống nhất kèm hướng dẫn tải lại.
      return `${serverText} — reload the list and try again`;
    }
    if (data && typeof data === 'object' && 'message' in data && data.message) {
      return data.message;
    }
    if (data && typeof data === 'object') {
      const first = Object.values(data as Record<string, string>)[0];
      if (first) return first;
    }
    return error.message;
  }
  return 'Something went wrong';
}

/** Gom toàn bộ trang theo các trang 20 mục ( endpoint danh sách enforced 5/10/20 theo SRS). */
export async function fetchAllPages<T>(
  fetchPage: (page: number, size: number) => Promise<Page<T>>,
  pageSize = 20,
): Promise<T[]> {
  const items: T[] = [];
  let page = 0;
  for (;;) {
    const result = await fetchPage(page, pageSize);
    items.push(...result.content);
    if (page + 1 >= result.totalPages || result.content.length === 0) {
      break;
    }
    page += 1;
  }
  return items;
}

export default api;
