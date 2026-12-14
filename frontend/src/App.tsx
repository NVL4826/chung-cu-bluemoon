import { Navigate, Route, Routes } from 'react-router';
import Layout from './components/Layout';
import PrivateRoute from './components/PrivateRoute';
import AdminRoute from './components/AdminRoute';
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
import ResidentDonationPage from './pages/ResidentDonationPage';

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
        <Route path="dashboard" element={<AdminRoute><DashboardPage /></AdminRoute>} />
        <Route path="households" element={<AdminRoute><HouseholdPage /></AdminRoute>} />
        <Route path="residents" element={<AdminRoute><ResidentPage /></AdminRoute>} />
        <Route path="apartments" element={<AdminRoute><ApartmentPage /></AdminRoute>} />
        <Route path="residency-profiles" element={<AdminRoute><ResidencyProfilePage /></AdminRoute>} />
        <Route path="fees" element={<AdminRoute><FeeManagementPage /></AdminRoute>} />
        <Route path="fee-batches" element={<AdminRoute><FeeBatchPage /></AdminRoute>} />
        <Route path="invoices" element={<AdminRoute><InvoicePage /></AdminRoute>} />
        <Route path="fee-batch-payment-status" element={<AdminRoute><HouseholdPaymentStatusPage /></AdminRoute>} />
        <Route path="nv01-statistics" element={<AdminRoute><Nv01StatisticsPage /></AdminRoute>} />
        <Route path="utility-bills" element={<AdminRoute><UtilityBillPage /></AdminRoute>} />
        <Route path="vehicles" element={<VehiclePage />} />
        <Route path="vehicle-fees" element={<AdminRoute><VehicleFeePage /></AdminRoute>} />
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
  );
}
