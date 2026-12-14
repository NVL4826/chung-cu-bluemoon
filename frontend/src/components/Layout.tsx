import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../context/AuthContext';

const LINKS: Array<[string, string]> = [
  ['/dashboard', 'Dashboard'],
  ['/households', 'Households'],
  ['/residents', 'Residents'],
  ['/apartments', 'Apartments'],
  ['/fees', 'Fees'],
  ['/fee-batches', 'Fee Batches'],
  ['/invoices', 'Invoices'],
  ['/fee-batch-payment-status', 'Payment Status'],
  ['/nv01-statistics', 'NV01 Statistics'],
  ['/nv07-statistics', 'NV07 Statistics'],
  ['/complaints', 'Complaints'],
  ['/notifications', 'Notifications'],
  ['/profile', 'Profile'],
  ['/utility-bills', 'Utility Bills'],
  ['/vehicles', 'Vehicles'],
  ['/vehicle-fees', 'Vehicle Fees'],
  ['/vehicle-fee-configs', 'Vehicle Fee Configs'],
  ['/donations', 'Donations'],
  ['/donation-types', 'Donation Types'],
  ['/parking-slots', 'Parking Slots'],
  ['/donation-campaigns', 'Donation Campaigns'],
  ['/population-changes', 'Population Changes'],
  ['/residency-profiles', 'Residency Profiles'],
  ['/users', 'Users'],
  ['/history', 'History'],
];

export default function Layout() {
  const { username, logout } = useAuth();
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">Blue Moon</div>
        <nav>
          {LINKS.map(([to, label]) => (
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
