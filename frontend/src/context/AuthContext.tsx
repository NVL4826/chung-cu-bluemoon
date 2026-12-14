import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { authService } from '../services/auth.service';
import { TOKEN_KEY } from '../services/api';

interface AuthState {
  token: string | null;
  username: string | null;
  /** FE-6: vai trò từ claim roles trong JWT, giải mã dùng chung cho menu/guard/trang theo vai trò. */
  roles: string[];
  /** Tầng quản trị (ADMIN thường hoặc SUPER_ADMIN root): thấy menu/route quản trị. */
  isAdmin: boolean;
  /** Chỉ SUPER_ADMIN root: tạo/thăng cấp tài khoản admin ở giao diện quản lý tài khoản. */
  isSuperAdmin: boolean;
  login: (username: string, token: string) => void;
  logout: () => void;
}

export function rolesFromToken(token: string | null): string[] {
  if (!token) return [];
  try {
    const payload = token.split('.')[1];
    if (!payload) return [];
    const parsed = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { roles?: unknown };
    return Array.isArray(parsed.roles) ? parsed.roles.filter((r): r is string => typeof r === 'string') : [];
  } catch {
    return [];
  }
}

const AuthContext = createContext<AuthState>({
  token: null,
  username: null,
  roles: [],
  isAdmin: false,
  isSuperAdmin: false,
  login: () => undefined,
  logout: () => undefined,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [username, setUsername] = useState<string | null>(() => localStorage.getItem('auth_username'));
  const roles = rolesFromToken(token);

  useEffect(() => {
    if (!token) return;
    authService.validateToken(token).then((valid) => {
      if (!valid) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem('auth_username');
        setToken(null);
        setUsername(null);
      }
    }).catch(() => undefined);
  }, [token]);

  const login = (name: string, newToken: string) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    localStorage.setItem('auth_username', name);
    setToken(newToken);
    setUsername(name);
  };

  const logout = () => {
    // Thu hồi phiên phía server (UC017); lỗi mạng không chặn đăng xuất phía client.
    authService.logout().catch(() => undefined);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('auth_username');
    setToken(null);
    setUsername(null);
  };

  return (
    <AuthContext.Provider value={{
      token, username, roles,
      isAdmin: roles.includes('ADMIN') || roles.includes('SUPER_ADMIN'),
      isSuperAdmin: roles.includes('SUPER_ADMIN'),
      login, logout,
    }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
