import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { Breadcrumb, Button, Layout as AntLayout, Menu, Space, Typography, theme } from 'antd';
import type { MenuProps } from 'antd';
import {
  ApartmentOutlined, BarChartOutlined, BellOutlined, BulbOutlined, CalendarOutlined,
  CarOutlined, CheckCircleOutlined, CreditCardOutlined, DashboardOutlined, DollarOutlined,
  EnvironmentOutlined, FileTextOutlined, GiftOutlined, HeartOutlined, HistoryOutlined,
  HomeOutlined, MessageOutlined, PieChartOutlined, ProfileOutlined,
  SettingOutlined, SoundOutlined, SwapOutlined, TagsOutlined, TeamOutlined,
  UsergroupAddOutlined, UserOutlined, MenuFoldOutlined, MenuUnfoldOutlined,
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
  // Hóa đơn: cư dân xem hóa đơn của hộ mình và trả QR (backend thu hẹp theo hộ); thao tác lập/hủy vẫn admin ở trang.
  { to: '/invoices', labelKey: 'invoices', group: 'billing', icon: FileTextOutlined },
  { to: '/fee-batch-payment-status', labelKey: 'paymentStatus', group: 'billing', icon: CheckCircleOutlined, adminOnly: true },
  // Hóa đơn tiện ích: cư dân xem hóa đơn tiện ích của hộ mình (backend thu hẹp theo hộ); ghi vẫn admin ở trang.
  { to: '/utility-bills', labelKey: 'utilityBills', group: 'billing', icon: BulbOutlined },
  { to: '/vehicles', labelKey: 'vehicles', group: 'vehicles', icon: CarOutlined },
  // Phí gửi xe: cư dân xem phí xe của hộ mình (backend thu hẹp theo hộ); ghi nhận/gia hạn vẫn admin ở trang.
  { to: '/vehicle-fees', labelKey: 'vehicleFees', group: 'vehicles', icon: DollarOutlined },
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
  const navigate = useNavigate();
  const { t } = useLocale();
  const location = useLocation();
  const { token: themeToken } = theme.useToken();
  const [collapsed, setCollapsed] = useState(false);
  // Phiên hạn chế chỉ thấy link Profile (và nút Log out được backend cho qua) để khỏi
  // bấm vào trang bị chặn rồi bị PrivateRoute đá ngược lại.
  const visibleLinks = mustChangePassword
    ? LINKS.filter((link) => link.to === '/profile')
    : LINKS.filter((link) => !link.adminOnly || isAdmin);
  const items: MenuProps['items'] = [];
  for (const { key: groupKey } of GROUPS) {
    const children = visibleLinks
      .filter((link) => link.group === groupKey)
      .map(({ to, labelKey, icon: Icon }) => ({
        key: to,
        icon: <Icon />,
        // title là tooltip tên trang khi sidebar thu gọn (chỉ còn icon).
        title: t.menu[labelKey],
        label: <Link to={to}>{t.menu[labelKey]}</Link>,
      }));
    if (children.length === 0) continue;
    if (collapsed) {
      // Thu gọn: bỏ nhãn nhóm (rất dễ bị cắt chữ ở bề ngang 80px), thay bằng vạch ngăn giữa các nhóm.
      if (items.length > 0) items.push({ type: 'divider', key: `divider-${groupKey}` });
      items.push(...children);
    } else {
      items.push({ type: 'group', key: `group-${groupKey}`, label: t.menuGroups[groupKey], children });
    }
  }
  const current = LINKS.find((link) => location.pathname === link.to || location.pathname.startsWith(`${link.to}/`));
  const breadcrumbItems = current
    ? [
        { title: t.menuGroups[current.group] },
        { title: <Link to={current.to}>{t.menu[current.labelKey]}</Link> },
      ]
    : [{ title: location.pathname }];
  return (
    <AntLayout style={{ minHeight: '100vh' }}>
      <AntLayout.Sider
        theme="dark"
        width={232}
        collapsible
        trigger={null}
        collapsed={collapsed}
        breakpoint="lg"
        onCollapse={setCollapsed}
        className={`app-sider${collapsed ? ' app-sider-collapsed' : ''}`}
        style={{ position: 'sticky', top: 0, height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >
        <div style={{
          padding: collapsed ? '18px 0 12px' : '18px 16px 12px',
          textAlign: collapsed ? 'center' : 'left',
        }}>
          <Typography.Text strong ellipsis title="Blue Moon" style={{ color: '#fff', fontSize: 20, maxWidth: '100%' }}>
            {collapsed ? 'Blue Moon' : 'Blue Moon'}
          </Typography.Text>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          inlineCollapsed={collapsed}
          items={items}
          selectedKeys={[location.pathname]}
          style={{ borderInlineEnd: 0, flex: 1, minHeight: 0, overflowY: 'auto' }}
        />
        {/* Nút thu/mở nằm trong luồng flex (trigger mặc định của Sider là fixed/absolute phủ lên menu,
            che mất các mục ở đáy như Thống kê dân cư nên không bấm được). */}
        <div className="app-sider-trigger">
          <Button
            type="text"
            block
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? t.common.expandSidebar : t.common.collapseSidebar}
            style={{ height: 48, color: '#fff' }}
          />
        </div>
      </AntLayout.Sider>
      <AntLayout>
        <AntLayout.Header
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
            paddingInline: 16, flexWrap: 'wrap', rowGap: 8, background: themeToken.colorBgContainer,
            borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
          }}
        >
          <Breadcrumb items={breadcrumbItems} />
          <Space size="small" align="center">
            <Link to="/profile" title={username ?? ''}>
              <Typography.Text ellipsis style={{ maxWidth: 192 }}>{username ?? ''}</Typography.Text>
            </Link>
            <LanguageSwitcher />
            <Button size="small" onClick={() => { logout(); navigate('/login', { replace: true, state: { notice: t.auth.loggedOut } }); }}>{t.common.logout}</Button>
          </Space>
        </AntLayout.Header>
        <AntLayout.Content style={{ padding: '24px 28px', maxWidth: 1600, marginInline: 'auto', width: '100%' }}>
          <Outlet />
        </AntLayout.Content>
      </AntLayout>
    </AntLayout>
  );
}
