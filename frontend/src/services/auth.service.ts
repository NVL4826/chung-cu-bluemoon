import api from './api';
import type { AuthResponse } from '../types/domain';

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

export const authService = {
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
