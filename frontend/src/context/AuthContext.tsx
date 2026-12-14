import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { authService } from '../services/auth.service';
import { TOKEN_KEY } from '../services/api';

interface AuthState {
  token: string | null;
  username: string | null;
  login: (username: string, token: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthState>({
  token: null,
  username: null,
  login: () => undefined,
  logout: () => undefined,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [username, setUsername] = useState<string | null>(() => localStorage.getItem('auth_username'));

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

  return <AuthContext.Provider value={{ token, username, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
