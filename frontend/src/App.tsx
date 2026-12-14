import { Navigate, Route, Routes } from 'react-router';
import Layout from './components/Layout';
import PrivateRoute from './components/PrivateRoute';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotResetPage from './pages/ForgotResetPage';
import DashboardPage from './pages/DashboardPage';
import HouseholdPage from './pages/HouseholdPage';
import ResidentPage from './pages/ResidentPage';
import FeeManagementPage from './pages/FeeManagementPage';
import FeeBatchPage from './pages/FeeBatchPage';
import InvoicePage from './pages/InvoicePage';
import HouseholdPaymentStatusPage from './pages/HouseholdPaymentStatusPage';
import ApartmentPage from './pages/ApartmentPage';
import ResidencyProfilePage from './pages/ResidencyProfilePage';
import DonationTypePage from './pages/DonationTypePage';
import ParkingSlotPage from './pages/ParkingSlotPage';
import Nv01StatisticsPage from './pages/Nv01StatisticsPage';
import UtilityBillPage from './pages/UtilityBillPage';
import VehiclePage from './pages/VehiclePage';
import VehicleFeePage from './pages/VehicleFeePage';
import VehicleFeeConfigPage from './pages/VehicleFeeConfigPage';
import DonationPage from './pages/DonationPage';
import DonationCampaignPage from './pages/DonationCampaignPage';
import PopulationChangePage from './pages/PopulationChangePage';
import UserManagementPage from './pages/UserManagementPage';
import HistoryPage from './pages/HistoryPage';
import ProfilePage from './pages/ProfilePage';
import ComplaintsPage from './pages/ComplaintsPage';
import NotificationsPage from './pages/NotificationsPage';
import Nv07StatisticsPage from './pages/Nv07StatisticsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotResetPage />} />
      <Route
        path="/"
        element={(
          <PrivateRoute>
            <Layout />
          </PrivateRoute>
        )}
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="households" element={<HouseholdPage />} />
        <Route path="residents" element={<ResidentPage />} />
        <Route path="apartments" element={<ApartmentPage />} />
        <Route path="residency-profiles" element={<ResidencyProfilePage />} />
        <Route path="fees" element={<FeeManagementPage />} />
        <Route path="fee-batches" element={<FeeBatchPage />} />
        <Route path="invoices" element={<InvoicePage />} />
        <Route path="fee-batch-payment-status" element={<HouseholdPaymentStatusPage />} />
        <Route path="nv01-statistics" element={<Nv01StatisticsPage />} />
        <Route path="utility-bills" element={<UtilityBillPage />} />
        <Route path="vehicles" element={<VehiclePage />} />
        <Route path="vehicle-fees" element={<VehicleFeePage />} />
        <Route path="vehicle-fee-configs" element={<VehicleFeeConfigPage />} />
        <Route path="donations" element={<DonationPage />} />
        <Route path="donation-types" element={<DonationTypePage />} />
        <Route path="parking-slots" element={<ParkingSlotPage />} />
        <Route path="donation-campaigns" element={<DonationCampaignPage />} />
        <Route path="population-changes" element={<PopulationChangePage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="complaints" element={<ComplaintsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="nv07-statistics" element={<Nv07StatisticsPage />} />
        <Route path="users" element={<UserManagementPage />} />
        <Route path="history" element={<HistoryPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
