import api, { fetchAllPages, unwrap } from './api';
import type {
  AccountSource,
  AccountStatus,
  AppUser,
  Page,
  ResidentAccountCreated,
  ResidentAccountPreview,
  UserRole,
} from '../types/domain';

export interface UserCreateRequest {
  username: string;
  password: string;
  email: string;
  name: string;
  roles: UserRole[];
}

export interface CreateResidentAccountRequest {
  residentId: number;
  username: string;
}

/** UC019 luồng 4a: dấu hiệu BQT đã xác minh trực tiếp người đăng ký (IN_PERSON/PHONE). */
export interface ActivateAccountRequest {
  residentId: number;
  identityVerified?: boolean;
  verificationMethod?: string;
}

export interface UserListParams {
  status?: AccountStatus | string;
  source?: AccountSource | string;
  username?: string;
  residentName?: string;
  apartmentNumber?: string;
}

export const userService = {
  // UC024: mặc định loại tài khoản đã huỷ; lọc thêm tên đăng nhập/họ tên hồ sơ/số căn hộ gắn.
  list: (page = 0, size = 20, params?: UserListParams) =>
    unwrap<Page<AppUser>>(api.get('/users', { params: { page, size, ...params } })),
  listAll: (params?: UserListParams) =>
    fetchAllPages<AppUser>((page, size) => userService.list(page, size, params)),
  search: (keyword: string) => unwrap<AppUser[]>(api.get('/users/search', { params: { keyword } })),
  getByUsername: (username: string) => unwrap<AppUser>(api.get(`/users/${username}`)),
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
  // UC018: xem trước hồ sơ cư dân trước khi tạo tài khoản, rồi tạo kèm mật khẩu tạm một lần.
  residentAccountPreview: (residentId: number) =>
    unwrap<ResidentAccountPreview>(api.get('/users/resident-accounts/preview', { params: { residentId } })),
  createResidentAccount: (data: CreateResidentAccountRequest) =>
    unwrap<ResidentAccountCreated>(api.post('/users/resident-accounts', data)),
  // UC019/UC020: vòng đời tài khoản cư dân kèm lý do ở các thao tác huỷ/từ chối/khoá.
  activate: (username: string, data: ActivateAccountRequest) =>
    unwrap<AppUser>(api.post(`/users/${username}/activate`, data)),
  reject: (username: string, reason: string) =>
    unwrap<AppUser>(api.post(`/users/${username}/reject`, { reason })),
  lock: (username: string, reason: string) =>
    unwrap<AppUser>(api.post(`/users/${username}/lock`, { reason })),
  unlock: (username: string) => unwrap<AppUser>(api.post(`/users/${username}/unlock`)),
  cancel: (username: string, reason?: string) =>
    unwrap<AppUser>(api.post(`/users/${username}/cancel`, reason ? { reason } : undefined)),
};
