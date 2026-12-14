import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { Breadcrumb, Button, Layout as AntLayout, Menu, Space, Typography, theme } from 'antd';
import type { MenuProps } from 'antd';
import {
  ApartmentOutlined, BarChartOutlined, BellOutlined, BulbOutlined, CalendarOutlined,
  CarOutlined, CheckCircleOutlined, CreditCardOutlined, DashboardOutlined, DollarOutlined,
  EnvironmentOutlined, FileTextOutlined, GiftOutlined, HeartOutlined, HistoryOutlined,
  HomeOutlined, MessageOutlined, PieChartOutlined, ProfileOutlined,
  SettingOutlined, SoundOutlined, SwapOutlined, TagsOutlined, TeamOutlined,
  UsergroupAddOutlined, UserOutlined,
} from '@ant-design/icons';
import type { ComponentType } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../i18n/LocaleContext';
import type { Dictionary } from '../i18n/dictionary';
import LanguageSwitcher from './LanguageSwitcher';

type GroupKey = keyof Dictionary['menuGroups'];

interface LinkItem {
  to: string;
  labelKey: keyof Dictionary['menu'];
  group: GroupKey;
  icon: ComponentType;
  /** FE-6: menu quản trị chỉ hiện với ADMIN; cư dân chỉ thấy kênh tự phục vụ. */
  adminOnly?: boolean;
}

const GROUPS: { key: GroupKey }[] = [
  { key: 'overview' },
  { key: 'residents' },
  { key: 'billing' },
  { key: 'vehicles' },
  { key: 'donations' },
  { key: 'operations' },
  { key: 'statistics' },
  { key: 'system' },
];

const LINKS: LinkItem[] = [
  { to: '/dashboard', labelKey: 'dashboard', group: 'overview', icon: DashboardOutlined, adminOnly: true },
  { to: '/households', labelKey: 'households', group: 'residents', icon: HomeOutlined, adminOnly: true },
  { to: '/residents', labelKey: 'residents', group: 'residents', icon: TeamOutlined, adminOnly: true },
  { to: '/apartments', labelKey: 'apartments', group: 'residents', icon: ApartmentOutlined, adminOnly: true },
  { to: '/population-changes', labelKey: 'populationChanges', group: 'residents', icon: SwapOutlined, adminOnly: true },
  { to: '/residency-profiles', labelKey: 'residencyProfiles', group: 'residents', icon: ProfileOutlined, adminOnly: true },
  { to: '/fees', labelKey: 'fees', group: 'billing', icon: CreditCardOutlined, adminOnly: true },
  { to: '/fee-batches', labelKey: 'feeBatches', group: 'billing', icon: CalendarOutlined, adminOnly: true },
  { to: '/invoices', labelKey: 'invoices', group: 'billing', icon: FileTextOutlined, adminOnly: true },
  { to: '/fee-batch-payment-status', labelKey: 'paymentStatus', group: 'billing', icon: CheckCircleOutlined, adminOnly: true },
  { to: '/utility-bills', labelKey: 'utilityBills', group: 'billing', icon: BulbOutlined, adminOnly: true },
  { to: '/vehicles', labelKey: 'vehicles', group: 'vehicles', icon: CarOutlined },
  { to: '/vehicle-fees', labelKey: 'vehicleFees', group: 'vehicles', icon: DollarOutlined, adminOnly: true },
  { to: '/vehicle-fee-configs', labelKey: 'vehicleFeeConfigs', group: 'vehicles', icon: SettingOutlined, adminOnly: true },
  { to: '/parking-slots', labelKey: 'parkingSlots', group: 'vehicles', icon: EnvironmentOutlined, adminOnly: true },
  { to: '/donations', labelKey: 'donations', group: 'donations', icon: GiftOutlined, adminOnly: true },
  { to: '/resident-donations', labelKey: 'residentDonations', group: 'donations', icon: HeartOutlined },
  { to: '/donation-types', labelKey: 'donationTypes', group: 'donations', icon: TagsOutlined, adminOnly: true },
  { to: '/donation-campaigns', labelKey: 'donationCampaigns', group: 'donations', icon: SoundOutlined, adminOnly: true },
  { to: '/complaints', labelKey: 'complaints', group: 'operations', icon: MessageOutlined },
  { to: '/notifications', labelKey: 'notifications', group: 'operations', icon: BellOutlined },
  { to: '/nv01-statistics', labelKey: 'populationStatistics', group: 'statistics', icon: BarChartOutlined, adminOnly: true },
  { to: '/nv07-statistics', labelKey: 'feeParkingStatistics', group: 'statistics', icon: PieChartOutlined, adminOnly: true },
  { to: '/users', labelKey: 'users', group: 'system', icon: UsergroupAddOutlined, adminOnly: true },
  { to: '/history', labelKey: 'history', group: 'system', icon: HistoryOutlined, adminOnly: true },
  { to: '/profile', labelKey: 'profile', group: 'system', icon: UserOutlined },
];

export default function Layout() {
  const { username, logout, isAdmin, mustChangePassword } = useAuth();
  const { t } = useLocale();
  const location = useLocation();
  const { token } = theme.useToken();
  const [collapsed, setCollapsed] = useState(false);
  // Phiên hạn chế chỉ thấy link Profile (và nút Log out được backend cho qua) để khỏi
  // bấm vào trang bị chặn rồi bị PrivateRoute đá ngược lại.
  const visibleLinks = mustChangePassword
    ? LINKS.filter((link) => link.to === '/profile')
    : LINKS.filter((link) => !link.adminOnly || isAdmin);
  const items: MenuProps['items'] = GROUPS.flatMap(({ key: groupKey }) => {
    const children = visibleLinks
      .filter((link) => link.group === groupKey)
      .map(({ to, labelKey, icon: Icon }) => ({
        key: to,
        icon: <Icon />,
        label: <Link to={to}>{t.menu[labelKey]}</Link>,
      }));
    return children.length > 0
      ? [{ type: 'group' as const, key: `group-${groupKey}`, label: t.menuGroups[groupKey], children }]
      : [];
  });
  const current = LINKS.find((link) => link.to === location.pathname);
  const breadcrumbItems = current
    ? [{ title: t.menuGroups[current.group] }, { title: t.menu[current.labelKey] }]
    : [];
  return (
    <AntLayout style={{ minHeight: '100vh' }}>
      <AntLayout.Sider
        theme="dark"
        width={232}
        collapsible
        collapsed={collapsed}
        breakpoint="lg"
        onCollapse={setCollapsed}
        style={{ position: 'sticky', top: 0, height: '100vh', display: 'flex', flexDirection: 'column' }}
      >
        <div style={{ padding: '18px 16px 12px' }}>
          <Typography.Text strong ellipsis style={{ color: '#fff', fontSize: 20, maxWidth: '100%' }}>
            {collapsed ? 'BM' : 'Blue Moon'}
          </Typography.Text>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          inlineCollapsed={collapsed}
          items={items}
          selectedKeys={[location.pathname]}
          style={{ borderInlineEnd: 0, flex: 1, overflowY: 'auto' }}
        />
      </AntLayout.Sider>
      <AntLayout>
        <AntLayout.Header
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
            paddingInline: 24, background: token.colorBgContainer,
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <Breadcrumb items={breadcrumbItems} />
          <Space size="small" align="center">
            <Typography.Text ellipsis style={{ maxWidth: 192 }}>{username ?? ''}</Typography.Text>
            <LanguageSwitcher />
            <Button size="small" onClick={logout}>{t.common.logout}</Button>
          </Space>
        </AntLayout.Header>
        <AntLayout.Content style={{ padding: '24px 28px', maxWidth: 1280 }}>
          <Outlet />
        </AntLayout.Content>
      </AntLayout>
    </AntLayout>
  );
}
