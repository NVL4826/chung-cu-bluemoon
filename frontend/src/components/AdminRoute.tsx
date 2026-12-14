import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useAuth } from '../context/AuthContext';

/** FE-6: các trang quản trị chỉ dành cho ADMIN; tài khoản thường vào sẽ về màn xe của hộ mình. */
export default function AdminRoute({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) {
    return <Navigate to="/vehicles" replace />;
  }
  return <>{children}</>;
}
