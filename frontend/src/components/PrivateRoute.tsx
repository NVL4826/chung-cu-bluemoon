import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext';

export default function PrivateRoute({ children }: { children: ReactNode }) {
  const { token, mustChangePassword } = useAuth();
  const { pathname } = useLocation();
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  // Phiên hạn chế (đăng nhập đầu bằng mật khẩu bootstrap/tạm) chỉ dùng được /profile:
  // chặn mọi đường vào khác kể cả gõ URL trực tiếp, reload hay nút Back.
  if (mustChangePassword && pathname !== '/profile') {
    return <Navigate to="/profile" replace />;
  }
  return <>{children}</>;
}
