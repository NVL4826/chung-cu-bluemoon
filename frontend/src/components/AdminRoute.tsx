import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../i18n/LocaleContext';
import { landingPathForToken } from '../services/tokenClaims';

/** Trang quản trị chỉ dành cho ADMIN/SUPER_ADMIN; cư dân bị chặn thì về trang tự phục vụ kèm thông báo rõ ràng. */
export default function AdminRoute({ children }: { children: ReactNode }) {
  const { isAdmin, token } = useAuth();
  const { t } = useLocale();
  if (!isAdmin) {
    return <Navigate to={landingPathForToken(token)} replace state={{ notice: t.auth.noAccess }} />;
  }
  return <>{children}</>;
}
