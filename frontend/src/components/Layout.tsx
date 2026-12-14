import { Link, Outlet, useLocation } from 'react-router';
import { Button, Layout as AntLayout, Menu, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../i18n/LocaleContext';
import type { Dictionary } from '../i18n/dictionary';
import LanguageSwitcher from './LanguageSwitcher';

interface LinkItem {
  to: string;
  labelKey: keyof Dictionary['menu'];
  /** FE-6: menu quản trị chỉ hiện với ADMIN; cư dân chỉ thấy kênh tự phục vụ. */
  adminOnly?: boolean;
}

const LINKS: LinkItem[] = [
  { to: '/dashboard', labelKey: 'dashboard', adminOnly: true },
  { to: '/households', labelKey: 'households', adminOnly: true },
  { to: '/residents', labelKey: 'residents', adminOnly: true },
  { to: '/apartments', labelKey: 'apartments', adminOnly: true },
  { to: '/fees', labelKey: 'fees', adminOnly: true },
  { to: '/fee-batches', labelKey: 'feeBatches', adminOnly: true },
  { to: '/invoices', labelKey: 'invoices', adminOnly: true },
  { to: '/fee-batch-payment-status', labelKey: 'paymentStatus', adminOnly: true },
  { to: '/nv01-statistics', labelKey: 'populationStatistics', adminOnly: true },
  { to: '/nv07-statistics', labelKey: 'feeParkingStatistics', adminOnly: true },
  { to: '/utility-bills', labelKey: 'utilityBills', adminOnly: true },
  { to: '/vehicles', labelKey: 'vehicles' },
  { to: '/vehicle-fees', labelKey: 'vehicleFees', adminOnly: true },
  { to: '/vehicle-fee-configs', labelKey: 'vehicleFeeConfigs', adminOnly: true },
  { to: '/donations', labelKey: 'donations', adminOnly: true },
  { to: '/resident-donations', labelKey: 'residentDonations' },
  { to: '/donation-types', labelKey: 'donationTypes', adminOnly: true },
  { to: '/parking-slots', labelKey: 'parkingSlots', adminOnly: true },
  { to: '/donation-campaigns', labelKey: 'donationCampaigns', adminOnly: true },
  { to: '/population-changes', labelKey: 'populationChanges', adminOnly: true },
  { to: '/residency-profiles', labelKey: 'residencyProfiles', adminOnly: true },
  { to: '/complaints', labelKey: 'complaints' },
  { to: '/notifications', labelKey: 'notifications' },
  { to: '/profile', labelKey: 'profile' },
  { to: '/users', labelKey: 'users', adminOnly: true },
  { to: '/history', labelKey: 'history', adminOnly: true },
];

export default function Layout() {
  const { username, logout, isAdmin, mustChangePassword } = useAuth();
  const { t } = useLocale();
  const location = useLocation();
  // Phiên hạn chế chỉ thấy link Profile (và nút Log out được backend cho qua) để khỏi
  // bấm vào trang bị chặn rồi bị PrivateRoute đá ngược lại.
  const visibleLinks = mustChangePassword
    ? LINKS.filter((link) => link.to === '/profile')
    : LINKS.filter((link) => !link.adminOnly || isAdmin);
  const items: MenuProps['items'] = visibleLinks.map(({ to, labelKey }) => ({
    key: to,
    label: <Link to={to}>{t.menu[labelKey]}</Link>,
  }));
  return (
    <AntLayout style={{ minHeight: '100vh' }}>
      <AntLayout.Sider theme="dark" width={232} style={{ position: 'sticky', top: 0, height: '100vh', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '18px 16px 12px' }}>
          <Typography.Text strong style={{ color: '#fff', fontSize: 20 }}>Blue Moon</Typography.Text>
        </div>
        <Menu theme="dark" mode="inline" items={items} selectedKeys={[location.pathname]} style={{ borderInlineEnd: 0, flex: 1, overflowY: 'auto' }} />
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
          padding: '10px 12px', borderTop: '1px solid #2b435c', fontSize: 13, color: '#dbe7f3',
        }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{username ?? ''}</span>
          <LanguageSwitcher />
          <Button size="small" onClick={logout}>{t.common.logout}</Button>
        </div>
      </AntLayout.Sider>
      <AntLayout.Content style={{ padding: '24px 28px', maxWidth: 1280 }}>
        <Outlet />
      </AntLayout.Content>
    </AntLayout>
  );
}
