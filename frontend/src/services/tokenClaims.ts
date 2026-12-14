/**
 * Giải mã claim JWT phía client để điều hướng UX (roles, phiên hạn chế phải đổi mật khẩu).
 * Đây KHÔNG phải ranh giới bảo mật — backend (BearerTokenFilter) mới là nơi thực thi chặn;
 * token lỗi/legacy không có claim thì mặc định an toàn (không role, không hạn chế).
 */
export function decodeTokenPayload(token: string | null): Record<string, unknown> | null {
  if (!token) return null;
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const parsed: unknown = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return parsed !== null && typeof parsed === 'object' ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export function rolesFromToken(token: string | null): string[] {
  const roles = decodeTokenPayload(token)?.roles;
  return Array.isArray(roles) ? roles.filter((r): r is string => typeof r === 'string') : [];
}

/** Phiên hạn chế (mustChangePassword phía backend): chỉ đổi mật khẩu/hồ sơ/logout được cho qua. */
export function isRestrictedToken(token: string | null): boolean {
  return decodeTokenPayload(token)?.restricted === true;
}

/**
 * Trang đích ngay sau đăng nhập / đổi mật khẩu (UC016/UC023): phiên hạn chế về /profile
 * (đổi mật khẩu); ADMIN/SUPER_ADMIN về /dashboard; cư dân (USER) về /invoices —
 * kênh tự phục vụ chính của hộ mình, thay vì rơi vào /dashboard rồi bị đá sang /vehicles.
 */
export function landingPathForToken(token: string | null): string {
  if (isRestrictedToken(token)) return '/profile';
  const roles = rolesFromToken(token);
  return roles.includes('ADMIN') || roles.includes('SUPER_ADMIN') ? '/dashboard' : '/invoices';
}
