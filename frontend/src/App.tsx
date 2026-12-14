import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import type { ReactNode } from 'react';
import { useAuth } from './context/AuthContext';
import { landingPathForToken } from './services/tokenClaims';
import { Spin } from 'antd';
import Layout from './components/Layout';
import PrivateRoute from './components/PrivateRoute';
import AdminRoute from './components/AdminRoute';
import LoginPage from './pages/LoginPage';

// Lazy-load theo route: bundle chính chỉ chứa khung + trang đăng nhập,
// từng trang nghiệp vụ tách chunk riêng (AntD làm bundle phình so với trước).
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotResetPage = lazy(() => import('./pages/ForgotResetPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const HouseholdPage = lazy(() => import('./pages/HouseholdPage'));
const ResidentPage = lazy(() => import('./pages/ResidentPage'));
const FeeManagementPage = lazy(() => import('./pages/FeeManagementPage'));
const FeeBatchPage = lazy(() => import('./pages/FeeBatchPage'));
const InvoicePage = lazy(() => import('./pages/InvoicePage'));
const HouseholdPaymentStatusPage = lazy(() => import('./pages/HouseholdPaymentStatusPage'));
const ApartmentPage = lazy(() => import('./pages/ApartmentPage'));
const ResidencyProfilePage = lazy(() => import('./pages/ResidencyProfilePage'));
const DonationTypePage = lazy(() => import('./pages/DonationTypePage'));
const ParkingSlotPage = lazy(() => import('./pages/ParkingSlotPage'));
const Nv01StatisticsPage = lazy(() => import('./pages/Nv01StatisticsPage'));
const UtilityBillPage = lazy(() => import('./pages/UtilityBillPage'));
const VehiclePage = lazy(() => import('./pages/VehiclePage'));
const VehicleFeePage = lazy(() => import('./pages/VehicleFeePage'));
const VehicleFeeConfigPage = lazy(() => import('./pages/VehicleFeeConfigPage'));
const DonationPage = lazy(() => import('./pages/DonationPage'));
const DonationCampaignPage = lazy(() => import('./pages/DonationCampaignPage'));
const PopulationChangePage = lazy(() => import('./pages/PopulationChangePage'));
const UserManagementPage = lazy(() => import('./pages/UserManagementPage'));
const HistoryPage = lazy(() => import('./pages/HistoryPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const ComplaintsPage = lazy(() => import('./pages/ComplaintsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const Nv07StatisticsPage = lazy(() => import('./pages/Nv07StatisticsPage'));
const ResidentDonationPage = lazy(() => import('./pages/ResidentDonationPage'));

/** Đã đăng nhập thì không vào lại các trang đăng nhập/đăng ký/quên mật khẩu (tiền điều kiện UC016/UC021). */
function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  if (token) return <Navigate to={landingPathForToken(token)} replace />;
  return <>{children}</>;
}

/** Đường gốc: quản trị về Tổng quan, cư dân về Hóa đơn của hộ, phiên hạn chế về Hồ sơ. */
function LandingRoute() {
  const { token } = useAuth();
  return <Navigate to={landingPathForToken(token)} replace />;
}

export default function App() {
  return (
    <Suspense
      fallback={(
        <div style={{ display: 'flex', justifyContent: 'center', padding: 64 }}>
          <Spin size="large" />
        </div>
      )}
    >
      <Routes>
        <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
        <Route path="/register" element={<PublicOnlyRoute><RegisterPage /></PublicOnlyRoute>} />
        <Route path="/forgot-password" element={<PublicOnlyRoute><ForgotResetPage /></PublicOnlyRoute>} />
        <Route
          path="/"
          element={(
            <PrivateRoute>
              <Layout />
            </PrivateRoute>
          )}
        >
          <Route index element={<LandingRoute />} />
          <Route path="dashboard" element={<AdminRoute><DashboardPage /></AdminRoute>} />
          <Route path="households" element={<AdminRoute><HouseholdPage /></AdminRoute>} />
          <Route path="residents" element={<AdminRoute><ResidentPage /></AdminRoute>} />
          <Route path="apartments" element={<AdminRoute><ApartmentPage /></AdminRoute>} />
          <Route path="residency-profiles" element={<AdminRoute><ResidencyProfilePage /></AdminRoute>} />
          <Route path="fees" element={<AdminRoute><FeeManagementPage /></AdminRoute>} />
          <Route path="fee-batches" element={<AdminRoute><FeeBatchPage /></AdminRoute>} />
          <Route path="invoices" element={<InvoicePage />} />
          <Route path="fee-batch-payment-status" element={<AdminRoute><HouseholdPaymentStatusPage /></AdminRoute>} />
          <Route path="nv01-statistics" element={<AdminRoute><Nv01StatisticsPage /></AdminRoute>} />
          <Route path="utility-bills" element={<AdminRoute><UtilityBillPage /></AdminRoute>} />
          <Route path="vehicles" element={<VehiclePage />} />
          <Route path="vehicle-fees" element={<VehicleFeePage />} />
          <Route path="vehicle-fee-configs" element={<AdminRoute><VehicleFeeConfigPage /></AdminRoute>} />
          <Route path="donations" element={<AdminRoute><DonationPage /></AdminRoute>} />
          <Route path="resident-donations" element={<ResidentDonationPage />} />
          <Route path="donation-types" element={<AdminRoute><DonationTypePage /></AdminRoute>} />
          <Route path="parking-slots" element={<AdminRoute><ParkingSlotPage /></AdminRoute>} />
          <Route path="donation-campaigns" element={<AdminRoute><DonationCampaignPage /></AdminRoute>} />
          <Route path="population-changes" element={<AdminRoute><PopulationChangePage /></AdminRoute>} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="complaints" element={<ComplaintsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="nv07-statistics" element={<AdminRoute><Nv07StatisticsPage /></AdminRoute>} />
          <Route path="users" element={<AdminRoute><UserManagementPage /></AdminRoute>} />
          <Route path="history" element={<AdminRoute><HistoryPage /></AdminRoute>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
