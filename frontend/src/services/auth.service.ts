import api from './api';
import type { AppUser, AuthResponse } from '../types/domain';

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  password: string;
  email: string;
  name: string;
  phoneNumber: string;
  birthYear: number;
  apartmentNumber: string;
  captchaToken?: string;
}

/** UC022: sửa SĐT/email của chính tài khoản; đổi email/xoá email cần mật khẩu hiện tại. */
export interface ProfileUpdateRequest {
  phoneNumber?: string;
  email?: string;
  currentPassword?: string;
  version?: number;
}

/** UC023: đổi mật khẩu, nhập lại mật khẩu mới để khớp phía người dùng. */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword?: string;
}

export const authService = {
  // UC022 bước 2: GET /auth/me trả hồ sơ của chính tài khoản (mọi vai trò) để điền sẵn biểu mẫu.
  async getMe(): Promise<AppUser> {
    const response = await api.get<AppUser>('/auth/me');
    return response.data;
  },
  // UC022: POST /auth/profile trả UserResponse thô (không envelope) kèm version mới.
  async updateProfile(data: ProfileUpdateRequest): Promise<AppUser> {
    const response = await api.post<AppUser>('/auth/profile', data);
    return response.data;
  },
  // UC023: POST /auth/change-password trả AuthResponse thô kèm token phiên mới.
  async changePassword(data: ChangePasswordRequest): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/change-password', data);
    return response.data;
  },
  async login(data: LoginRequest): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/login', data);
    return response.data;
  },
  async logout(): Promise<void> {
    await api.post('/auth/logout');
  },
  async register(data: RegisterRequest): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/register', data);
    return response.data;
  },
  async forgotPassword(email: string, username: string): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/forgot-password', { email, username });
    return response.data;
  },
  async resetPassword(username: string, code: string, newPassword: string): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/reset-password', { username, code, newPassword });
    return response.data;
  },
  async validateToken(token: string): Promise<boolean> {
    const response = await api.get<boolean>('/auth/validate', { params: { token } });
    return response.data;
  },
};
