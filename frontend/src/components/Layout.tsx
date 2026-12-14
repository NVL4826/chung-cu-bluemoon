import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../context/AuthContext';

interface LinkItem {
  to: string;
  label: string;
  /** FE-6: menu quản trị chỉ hiện với ADMIN; cư dân chỉ thấy kênh tự phục vụ. */
  adminOnly?: boolean;
}

const LINKS: LinkItem[] = [
  { to: '/dashboard', label: 'Dashboard', adminOnly: true },
  { to: '/households', label: 'Households', adminOnly: true },
  { to: '/residents', label: 'Residents', adminOnly: true },
  { to: '/apartments', label: 'Apartments', adminOnly: true },
  { to: '/fees', label: 'Fees', adminOnly: true },
  { to: '/fee-batches', label: 'Fee Batches', adminOnly: true },
  { to: '/invoices', label: 'Invoices', adminOnly: true },
  { to: '/fee-batch-payment-status', label: 'Payment Status', adminOnly: true },
  { to: '/nv01-statistics', label: 'Population Statistics', adminOnly: true },
  { to: '/nv07-statistics', label: 'Fee & Parking Statistics', adminOnly: true },
  { to: '/utility-bills', label: 'Utility Bills', adminOnly: true },
  { to: '/vehicles', label: 'Vehicles' },
  { to: '/vehicle-fees', label: 'Vehicle Fees', adminOnly: true },
  { to: '/vehicle-fee-configs', label: 'Vehicle Fee Configs', adminOnly: true },
  { to: '/donations', label: 'Donations', adminOnly: true },
  { to: '/resident-donations', label: 'Resident Donations' },
  { to: '/donation-types', label: 'Donation Types', adminOnly: true },
  { to: '/parking-slots', label: 'Parking Slots', adminOnly: true },
  { to: '/donation-campaigns', label: 'Donation Campaigns', adminOnly: true },
  { to: '/population-changes', label: 'Population Changes', adminOnly: true },
  { to: '/residency-profiles', label: 'Residency Profiles', adminOnly: true },
  { to: '/complaints', label: 'Complaints' },
  { to: '/notifications', label: 'Notifications' },
  { to: '/profile', label: 'Profile' },
  { to: '/users', label: 'Users', adminOnly: true },
  { to: '/history', label: 'History', adminOnly: true },
];

export default function Layout() {
  const { username, logout, isAdmin, mustChangePassword } = useAuth();
  // Phiên hạn chế chỉ thấy link Profile (và nút Log out được backend cho qua) để khỏi
  // bấm vào trang bị chặn rồi bị PrivateRoute đá ngược lại.
  const visibleLinks = mustChangePassword
    ? LINKS.filter((link) => link.to === '/profile')
    : LINKS.filter((link) => !link.adminOnly || isAdmin);
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">Blue Moon</div>
        <nav>
          {visibleLinks.map(({ to, label }) => (
            <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span>{username ?? ''}</span>
          <button type="button" className="btn secondary" onClick={logout}>Log out</button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
