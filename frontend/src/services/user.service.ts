import api, { fetchAllPages, unwrap } from './api';
import type { AppUser, Page, UserRole } from '../types/domain';

export interface UserCreateRequest {
  username: string;
  password: string;
  email: string;
  name: string;
  roles: UserRole[];
}

export const userService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<AppUser>>(api.get('/users', { params: { page, size } })),
  listAll: () => fetchAllPages<AppUser>((page, size) => userService.list(page, size)),
  search: (keyword: string) => unwrap<AppUser[]>(api.get('/users/search', { params: { keyword } })),
  create: (data: UserCreateRequest) => unwrap<AppUser>(api.post('/users', data)),
  update: (username: string, data: { name: string; email: string }) =>
    unwrap<AppUser>(api.put(`/users/${username}`, data)),
  updateRoles: (username: string, roles: UserRole[]) =>
    unwrap<AppUser>(api.put(`/users/${username}/roles`, roles)),
  remove: (username: string) => unwrap<void>(api.delete(`/users/${username}`)),
  // UC025: đặt lại mật khẩu kèm xác minh trực tiếp (BQT đã xác minh người dùng trực tiếp).
  resetPassword: (username: string, directVerified: boolean) =>
    unwrap<{ username: string; temporaryPassword: string }>(
      api.post(`/users/${username}/reset-password`, { directVerified }),
    ),
  sendEmail: (data: { to: string; subject: string; text: string; isHtml: boolean }) =>
    unwrap<void>(api.post('/users/send-email', data)),
};
