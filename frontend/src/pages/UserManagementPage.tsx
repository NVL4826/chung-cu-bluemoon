import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { userService } from '../services/user.service';
import { residentService } from '../services/household.service';
import { errorMessage } from '../services/api';

import type {
  AccountSource,
  AccountStatus,
  AppUser,
  Resident,
  ResidentAccountPreview,
  UserRole,
} from '../types/domain';

import { ACCOUNT_SOURCES, ACCOUNT_STATUSES, ALL_ROLES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import ServerPager from '../components/ServerPager';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { birthYearOf } from '../i18n/labels';
import { Alert, Button, Card, Descriptions, Drawer, Dropdown, Flex, Form, Input, Modal, Select, Tabs, Tag, Typography, Checkbox } from 'antd';
import type { MenuProps } from 'antd';
import { DownOutlined } from '@ant-design/icons';

type ReasonMode = 'reject' | 'lock' | 'cancel';

const EMPTY_FILTERS = { status: '', source: '', username: '', residentName: '', apartmentNumber: '' };

export default function UserManagementPage() {
  const { t } = useLocale();
  const U = t.pages.users;
  const REASON_TITLES: Record<ReasonMode, string> = {
    reject: U.reasonTitlesReject,
    lock: U.reasonTitlesLock,
    cancel: U.reasonTitlesCancel,
  };
  const accountStatusLabel = (v: string): string => {
    const map: Record<string, string> = {
      PENDING_ACTIVATION: U.statusPending, ACTIVE: U.statusActive, LOCKED: U.statusLocked, CANCELLED: U.statusCancelled,
    };
    return map[v] ?? `${t.common.unknown} (${v})`;
  };
  const accountSourceLabel = (v: string): string =>
    (v === 'ADMIN_CREATED' ? U.sourceAdminCreated : v === 'SELF_REGISTERED' ? U.sourceSelfRegistered : `${t.common.unknown} (${v})`);
  const roleLabel = (v: string): string =>
    (v === 'SUPER_ADMIN' ? U.roleSuperAdmin : v === 'ADMIN' ? U.roleAdmin : v === 'USER' ? U.roleUser : `${t.common.unknown} (${v})`);
  const lockKindLabel = (v: string | null | undefined): string => {
    if (!v) return U.lockNone;
    if (v === 'ADMIN_LOCKED') return U.lockAdminLocked;
    if (v === 'TEMPORARY_LOCKOUT') return U.lockTemporary;
    if (v === 'PASSWORD_INVALIDATED') return U.lockPasswordInvalidated;
    return `${t.common.unknown} (${v})`;
  };
  const yesNo = (v: boolean | null | undefined): string => (v ? t.common.yes : t.common.no);

  // Phân tầng: chỉ SUPER_ADMIN root được cấp vai trò admin; ADMIN thường chỉ tạo/sửa tài khoản USER.
  const { isSuperAdmin } = useAuth();
  const assignableRoles = isSuperAdmin ? ALL_ROLES : ALL_ROLES.filter((r) => r === 'USER');
  const [items, setItems] = useState<AppUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);

  // UC018: tạo tài khoản cư dân từ hồ sơ (xem trước rồi tạo).
  const [residents, setResidents] = useState<Resident[]>([]);
  const [residentAccount, setResidentAccount] = useState({ residentId: 0, username: '' });
  const [preview, setPreview] = useState<ResidentAccountPreview | null>(null);

  // UC019/UC020/UC024/UC025: kích hoạt, từ chối/khoá/mở khoá/huỷ, sửa vai trò, đặt lại mật khẩu, chi tiết.
  const [activating, setActivating] = useState<{ user: AppUser; residentId: number } | null>(null);
  const [reasonAction, setReasonAction] = useState<{ mode: ReasonMode; user: AppUser } | null>(null);
  const [rolesEditing, setRolesEditing] = useState<{ user: AppUser; roles: UserRole[] } | null>(null);
  const [resetTarget, setResetTarget] = useState<AppUser | null>(null);
  const [unlockTarget, setUnlockTarget] = useState<AppUser | null>(null);
  const [detailUser, setDetailUser] = useState<AppUser | null>(null);
  const [handover, setHandover] = useState<{ username: string; password: string; heading: string; statusLabel: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [activateForm] = Form.useForm();
  const identityVerifiedWatched = Form.useWatch('identityVerified', activateForm);
  const activatingResidentIdWatched = Form.useWatch('residentId', activateForm) as number | undefined;

  const reload = useCallback(async (targetPage = page, targetSize = pageSize, applied = appliedFilters) => {
    setError(null);
    try {
      const result = await userService.list(targetPage, targetSize, {
        ...(applied.status ? { status: applied.status as AccountStatus } : {}),
        ...(applied.source ? { source: applied.source as AccountSource } : {}),
        ...(applied.username.trim() ? { username: applied.username.trim() } : {}),
        ...(applied.residentName.trim() ? { residentName: applied.residentName.trim() } : {}),
        ...(applied.apartmentNumber.trim() ? { apartmentNumber: applied.apartmentNumber.trim() } : {}),
      });
      setItems(result.content);
      setTotal(result.totalElements);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [page, pageSize, appliedFilters]);

  const loadResidents = useCallback(async () => {
    try {
      const list = await residentService.listAll();
      setResidents(list);
      setResidentAccount((current) => (current.residentId === 0 && list[0]
        ? { ...current, residentId: list[0].id }
        : current));
    } catch {
      setResidents([]);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    void loadResidents();
  }, [loadResidents]);

  // UC018 bước 3: chọn hồ sơ là hiện thông tin hồ sơ ngay (không thêm bước "Xem trước").
  useEffect(() => {
    if (!residentAccount.residentId) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    userService.residentAccountPreview(residentAccount.residentId)
      .then((result) => { if (!cancelled) setPreview(result); })
      .catch((err) => { if (!cancelled) { setPreview(null); setError(errorMessage(err)); } });
    return () => { cancelled = true; };
  }, [residentAccount.residentId]);

  function applySearch() {
    setAppliedFilters(filters);
    setPage(0);
  }

  function clearSearch() {
    setFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    setPage(0);
  }

  async function onCreateResidentAccount() {
    setError(null);
    setSuccess(null);
    setBusyAction('create-resident');
    try {
      const created = await userService.createResidentAccount({
        residentId: residentAccount.residentId,
        username: residentAccount.username.trim(),
      });
      setPreview(null);
      setResidentAccount({ residentId: 0, username: '' });
      setCopied(false);
      setHandover({
        username: created.user.username,
        password: created.temporaryPassword,
        heading: U.tempHandoverTitle,
        statusLabel: U.statusPending,
      });
      await reload();
      await loadResidents();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function onActivate(values: { residentId?: number; identityVerified?: boolean; verificationMethod?: string }) {
    if (!activating) return;
    setModalError(null);
    setBusyAction('activate');
    try {
      const isSelfRegistered = activating.user.source === 'SELF_REGISTERED';
      await userService.activate(activating.user.username, {
        residentId: isSelfRegistered ? Number(values.residentId) : activating.residentId,
        identityVerified: Boolean(values.identityVerified),
        verificationMethod: isSelfRegistered && values.identityVerified ? values.verificationMethod : undefined,
      });
      setSuccess(U.activated);
      setActivating(null);
      await reload();
    } catch (err) {
      setModalError(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function onReasonSubmit(values: { reason?: string }) {
    if (!reasonAction) return;
    setModalError(null);
    setBusyAction('reason');
    try {
      const { mode, user } = reasonAction;
      const text = (values.reason ?? '').trim();
      if (mode === 'reject') {
        await userService.reject(user.username, text);
        setSuccess(U.rejected);
      } else if (mode === 'lock') {
        await userService.lock(user.username, text);
        setSuccess(U.locked);
      } else {
        await userService.cancel(user.username, text || undefined);
        setSuccess(U.cancelled);
      }
      setReasonAction(null);
      await reload();
    } catch (err) {
      setModalError(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function onUnlock() {
    if (!unlockTarget) return;
    setModalError(null);
    setBusyAction('unlock');
    try {
      await userService.unlock(unlockTarget.username);
      setSuccess(U.unlocked);
      setUnlockTarget(null);
      await reload();
    } catch (err) {
      setModalError(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function onSaveRoles() {
    if (!rolesEditing) return;
    setModalError(null);
    setBusyAction('roles');
    try {
      await userService.updateRoles(rolesEditing.user.username, rolesEditing.roles);
      setSuccess(U.rolesUpdated);
      setRolesEditing(null);
      await reload();
    } catch (err) {
      setModalError(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function doResetPassword() {
    if (!resetTarget) return;
    setModalError(null);
    setBusyAction('reset');
    try {
      const reset = await userService.resetPassword(resetTarget.username, true);
      setResetTarget(null);
      setCopied(false);
      setHandover({
        username: reset.username,
        password: reset.temporaryPassword,
        heading: U.handoverForReset.replace('{user}', reset.username),
        statusLabel: resetTarget.status ? accountStatusLabel(resetTarget.status) : '—',
      });
      await reload();
    } catch (err) {
      setModalError(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  }

  function toggleEditingRole(role: UserRole) {
    if (!rolesEditing) return;
    setRolesEditing({
      ...rolesEditing,
      roles: rolesEditing.roles.includes(role)
        ? rolesEditing.roles.filter((r) => r !== role)
        : [...rolesEditing.roles, role],
    });
  }

  async function copyHandoverPassword() {
    if (!handover) return;
    try {
      await navigator.clipboard.writeText(handover.password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const accountSummary = (user: AppUser) => (
    <Descriptions bordered column={1} size="small" style={{ marginBottom: 12 }}>
      <Descriptions.Item label={U.username}>{user.username}</Descriptions.Item>
      <Descriptions.Item label={U.resident}>{user.residentFullName ?? U.noLinkedResident}</Descriptions.Item>
      <Descriptions.Item label={U.apartment}>{user.apartmentNumber ?? '—'}</Descriptions.Item>
      <Descriptions.Item label={U.status}>{user.status ? accountStatusLabel(user.status) : '—'}</Descriptions.Item>
      <Descriptions.Item label={U.source}>{user.source ? accountSourceLabel(user.source) : '—'}</Descriptions.Item>
      <Descriptions.Item label={U.mustChangePasswordCol}>{yesNo(user.mustChangePassword)}</Descriptions.Item>
      <Descriptions.Item label={U.passwordInvalidatedCol}>{yesNo(user.passwordInvalidated)}</Descriptions.Item>
    </Descriptions>
  );

  const activatingProfile = activating
    ? residents.find((r) => r.id === (activating.user.source === 'SELF_REGISTERED'
      ? (activatingResidentIdWatched ?? activating.residentId)
      : activating.residentId))
    : undefined;

  return (
    <div>
      <PageHeader title={t.menu.users} />
      {error && !handover && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Tabs
        defaultActiveKey="accounts"
        items={[
          {
            key: 'accounts', label: U.accountsTab,
            children: (
              <Card style={{ marginBottom: 18 }}>
                <Flex gap={12} align="flex-end" wrap="wrap">
                  <div style={{ minWidth: 180 }}>
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{U.filterStatus}</Typography.Text>
                    <AppSelect aria-label={U.filterStatus} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
                      <option value="">{U.allStatuses}</option>
                      {ACCOUNT_STATUSES.map((s) => <option key={s} value={s}>{accountStatusLabel(s)}</option>)}
                    </AppSelect>
                  </div>
                  <div style={{ minWidth: 180 }}>
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{U.filterSource}</Typography.Text>
                    <AppSelect aria-label={U.filterSource} value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value })}>
                      <option value="">{U.allSources}</option>
                      {ACCOUNT_SOURCES.map((s) => <option key={s} value={s}>{accountSourceLabel(s)}</option>)}
                    </AppSelect>
                  </div>
                  <Field label={U.filterUsername}>
                    <Input value={filters.username} onChange={(e) => setFilters({ ...filters, username: e.target.value })} />
                  </Field>
                  <Field label={U.filterResidentName}>
                    <Input value={filters.residentName} onChange={(e) => setFilters({ ...filters, residentName: e.target.value })} />
                  </Field>
                  <Field label={U.filterApartmentNumber}>
                    <Input value={filters.apartmentNumber} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })} />
                  </Field>
                  <Button onClick={applySearch} htmlType="button" type="primary">{U.searchUsers}</Button>
                  <Button onClick={clearSearch} htmlType="button">{t.common.clear}</Button>
                </Flex>
                <Typography.Text type="secondary" style={{ display: 'block', margin: '12px 0' }}>
                  {U.totalAccounts.replace('{total}', String(total))}
                </Typography.Text>
                <ResourceTable
                  pagination={false}
                  columns={[
                    { key: 'username', label: U.username },
                    { key: 'name', label: U.name },
                    {
                      key: 'roles', label: U.roles,
                      render: (r) => (r.roles ?? []).map((role) => <Tag key={role}>{roleLabel(role)}</Tag>),
                    },
                    { key: 'residentFullName', label: U.resident, render: (r) => r.residentFullName ?? '' },
                    { key: 'apartmentNumber', label: U.apartment, render: (r) => r.apartmentNumber ?? '' },
                    { key: 'status', label: U.status, render: (r) => (r.status ? accountStatusLabel(r.status) : '') },
                    { key: 'source', label: U.source, render: (r) => (r.source ? accountSourceLabel(r.source) : '') },
                    { key: 'mustChangePassword', label: U.mustChangePasswordCol, render: (r) => yesNo(r.mustChangePassword) },
                    { key: 'passwordInvalidated', label: U.passwordInvalidatedCol, render: (r) => yesNo(r.passwordInvalidated) },
                    { key: 'lockKind', label: U.lockKind, render: (r) => lockKindLabel(r.lockKind) },
                  ]}
                  rows={items}
                  extraActions={(row) => {
                    const canManagePrivileges = !row.roles?.includes('SUPER_ADMIN') || isSuperAdmin;
                    const menuItems: MenuProps['items'] = [];
                    if (row.status === 'PENDING_ACTIVATION') {
                      menuItems.push(canManagePrivileges
                        ? { key: 'reject', label: U.rejectAccount, danger: true }
                        : { key: 'reject-locked', label: `${U.rejectAccount} — ${U.superAdminLockedNote}`, disabled: true });
                    }
                    if (row.status === 'ACTIVE') {
                      menuItems.push(canManagePrivileges
                        ? { key: 'lock', label: U.lockAccount, danger: true }
                        : { key: 'lock-locked', label: `${U.lockAccount} — ${U.superAdminLockedNote}`, disabled: true });
                    }
                    // UC020 không áp cho tài khoản chờ kích hoạt (USER-05): chỉ Từ chối ở UC019.
                    if (row.status !== 'CANCELLED' && row.status !== 'PENDING_ACTIVATION') {
                      menuItems.push(canManagePrivileges
                        ? { key: 'cancel', label: U.cancelAccount, danger: true }
                        : { key: 'cancel-locked', label: `${U.cancelAccount} — ${U.superAdminLockedNote}`, disabled: true });
                    }
                    if (canManagePrivileges) {
                      menuItems.push(
                        { key: 'roles', label: U.editRoles },
                        { key: 'reset', label: U.resetPassword },
                      );
                    } else {
                      menuItems.push(
                        { key: 'roles-locked', label: `${U.editRoles} — ${U.superAdminLockedNote}`, disabled: true },
                        { key: 'reset-locked', label: `${U.resetPassword} — ${U.superAdminLockedNote}`, disabled: true },
                      );
                    }
                    return (
                      <>
                        {row.status === 'PENDING_ACTIVATION' && (
                          <Button
                            onClick={() => {
                              setModalError(null);
                              setActivating({ user: row, residentId: row.residentId ?? 0 });
                            }}
                            htmlType="button"
                            size="small"
                            type="primary"
                          >
                            {U.activateAccount}
                          </Button>
                        )}
                        {row.status === 'LOCKED' && (
                          <Button
                            onClick={() => { setModalError(null); setUnlockTarget(row); }}
                            htmlType="button"
                            size="small"
                            type="primary"
                          >
                            {U.unlockAccount}
                          </Button>
                        )}
                        <Button onClick={() => setDetailUser(row)} htmlType="button" size="small">
                          {U.viewDetail}
                        </Button>
                        {menuItems.length > 0 && (
                          <Dropdown
                            menu={{
                              items: menuItems,
                              onClick: ({ key }) => {
                                setModalError(null);
                                if (key === 'reject') setReasonAction({ mode: 'reject', user: row });
                                else if (key === 'lock') setReasonAction({ mode: 'lock', user: row });
                                else if (key === 'cancel') setReasonAction({ mode: 'cancel', user: row });
                                else if (key === 'roles') setRolesEditing({ user: row, roles: [...(row.roles ?? [])] });
                                else if (key === 'reset') setResetTarget(row);
                              },
                            }}
                            trigger={['click']}
                          >
                            <Button size="small" htmlType="button">{t.common.moreActions} <DownOutlined /></Button>
                          </Dropdown>
                        )}
                      </>
                    );
                  }}
                />
                <ServerPager
                  page={page}
                  pageSize={pageSize}
                  total={total}
                  onChange={(nextPage, nextSize) => { setPage(nextPage); setPageSize(nextSize); }}
                />
              </Card>
            ),
          },
          {
            key: 'create', label: U.createAccountTab,
            children: (
              <Card style={{ marginBottom: 18 }}>
                <Typography.Title level={2} style={{ marginTop: 0 }}>{U.createResidentTitle}</Typography.Title>
                <Flex gap={12} align="flex-end" wrap="wrap">
                  <div style={{ minWidth: 240 }}>
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{U.residentProfile}</Typography.Text>
                    <AppSelect
                      aria-label={U.residentProfile}
                      value={residentAccount.residentId}
                      onChange={(e) => setResidentAccount({ ...residentAccount, residentId: Number(e.target.value) })}
                    >
                      {residents.length === 0
                        ? <option value={0} disabled>{U.noResidents}</option>
                        : residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
                    </AppSelect>
                  </div>
                  <Field label={U.residentAccountUsername}>
                    <Input
                      value={residentAccount.username}
                      onChange={(e) => setResidentAccount({ ...residentAccount, username: e.target.value })}
                    />
                  </Field>
                  <Button
                    onClick={() => void onCreateResidentAccount()}
                    disabled={!residentAccount.username.trim() || !preview?.eligible}
                    loading={busyAction === 'create-resident'}
                    htmlType="button"
                    type="primary"
                  >
                    {U.createResidentAccount}
                  </Button>
                </Flex>
                {preview && (
                  <Alert
                    type={preview.eligible ? 'info' : 'warning'}
                    showIcon
                    style={{ marginTop: 16 }}
                    title={`${preview.fullName} · ${U.born} ${preview.dateOfBirth ?? ''} · ${U.ageYears.replace('{age}', String(preview.ageYears ?? ''))} · ${U.apartment}: ${preview.apartmentNumber ?? ''} · ${t.common.household}: ${preview.householdCode ?? ''} · ${preview.residing ? U.currentlyResiding : U.notResiding} · ${preview.eligible ? U.eligible : U.notEligible.replace('{reason}', preview.blockedReason ?? '')}`}
                  />
                )}
              </Card>
            ),
          },
        ]}
      />

      {activating && (
        <Modal
          open
          title={U.activateTitle.replace('{user}', activating.user.username)}
          onCancel={() => setActivating(null)}
          footer={null}
          destroyOnHidden
          width={640}
        >
          {modalError && <Alert type="error" showIcon style={{ marginBottom: 12 }} title={modalError} />}
          {activating.user.source === 'SELF_REGISTERED' ? (
            <>
              <Typography.Text style={{ display: 'block', marginBottom: 12 }}>{U.activateSelfNote}</Typography.Text>
              <Descriptions bordered column={1} size="small" style={{ marginBottom: 12 }}>
                <Descriptions.Item label={U.declaredName}>{activating.user.name}</Descriptions.Item>
                <Descriptions.Item label={U.profileBirthYear}>{activatingProfile ? birthYearOf(activatingProfile.dateOfBirth) : '—'}</Descriptions.Item>
                <Descriptions.Item label={U.declaredBirthYear}>{activating.user.declaredBirthYear ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={U.declaredApartment}>{activating.user.declaredApartmentNumber ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={U.profileApartment}>{activatingProfile?.apartmentNumber ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={U.residentPhone}>{activatingProfile?.phoneNumber ?? '—'}</Descriptions.Item>
              </Descriptions>
            </>
          ) : (
            <>
              <Typography.Text style={{ display: 'block', marginBottom: 12 }}>{U.activateAdminNote}</Typography.Text>
              {accountSummary(activating.user)}
            </>
          )}
          <Form
            form={activateForm}
            name="activateAccount"
            layout="vertical"
            initialValues={{
              residentId: activating.residentId || undefined,
              identityVerified: false,
              verificationMethod: 'IN_PERSON',
            }}
            onFinish={(v) => void onActivate(v)}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            {activating.user.source === 'SELF_REGISTERED' && (
              <Form.Item label={U.residentProfileForActivation} name="residentId" rules={[{ required: true, message: U.residentProfileForActivation }]}>
                <Select
                  placeholder={U.residentProfile}
                  options={residents.map((r) => ({
                    value: r.id,
                    label: [r.fullName, r.apartmentNumber ?? ''].filter(Boolean).join(' · '),
                  }))}
                />
              </Form.Item>
            )}
            <Form.Item
              name="identityVerified"
              valuePropName="checked"
              rules={[{
                validator: (_, value: boolean) => (value ? Promise.resolve() : Promise.reject(new Error(U.identityVerified))),
              }]}
            >
              <Checkbox>{U.identityVerified}</Checkbox>
            </Form.Item>
            {activating.user.source === 'SELF_REGISTERED' && (
              <Form.Item label={U.verificationMethod} name="verificationMethod">
                <Select
                  disabled={!identityVerifiedWatched}
                  options={[
                    { value: 'IN_PERSON', label: U.inPerson },
                    { value: 'PHONE', label: U.byPhone },
                  ]}
                />
              </Form.Item>
            )}
            <Flex gap={8}>
              <Button htmlType="submit" type="primary" loading={busyAction === 'activate'} disabled={busyAction === 'activate'}>
                {U.confirmActivation}
              </Button>
              <Button onClick={() => setActivating(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </Form>
        </Modal>
      )}

      {reasonAction && (
        <Modal
          open
          title={`${REASON_TITLES[reasonAction.mode]} — ${reasonAction.user.username}`}
          onCancel={() => setReasonAction(null)}
          footer={null}
          destroyOnHidden
        >
          {modalError && <Alert type="error" showIcon style={{ marginBottom: 12 }} title={modalError} />}
          {accountSummary(reasonAction.user)}
          <Form
            name="reasonAction"
            layout="vertical"
            onFinish={(v) => void onReasonSubmit(v)}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            <Form.Item
              label={reasonAction.mode === 'reject' ? U.reasonRejectLabel : reasonAction.mode === 'lock' ? U.reasonLockLabel : U.reasonCancelLabel}
              name="reason"
              rules={reasonAction.mode === 'cancel' ? [] : [{ required: true, message: reasonAction.mode === 'reject' ? U.reasonRejectLabel : U.reasonLockLabel }]}
            >
              <Input.TextArea rows={4} maxLength={500} />
            </Form.Item>
            <Flex gap={8}>
              <Button htmlType="submit" type="primary" danger={reasonAction.mode !== 'lock'} loading={busyAction === 'reason'} disabled={busyAction === 'reason'}>
                {reasonAction.mode === 'reject' && U.confirmRejection}
                {reasonAction.mode === 'lock' && U.confirmLock}
                {reasonAction.mode === 'cancel' && U.confirmCancellation}
              </Button>
              <Button onClick={() => setReasonAction(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </Form>
        </Modal>
      )}

      {unlockTarget && (
        <Modal
          open
          title={U.unlockTitle.replace('{user}', unlockTarget.username)}
          onCancel={() => setUnlockTarget(null)}
          footer={null}
          destroyOnHidden
        >
          {modalError && <Alert type="error" showIcon style={{ marginBottom: 12 }} title={modalError} />}
          {accountSummary(unlockTarget)}
          <Typography.Text style={{ display: 'block', marginBottom: 16 }}>
            {U.unlockBody.replace('{user}', unlockTarget.username)}
          </Typography.Text>
          <Flex gap={8}>
            <Button type="primary" loading={busyAction === 'unlock'} disabled={busyAction === 'unlock'} onClick={() => void onUnlock()}>
              {U.unlockAccount}
            </Button>
            <Button onClick={() => setUnlockTarget(null)} htmlType="button">{t.common.cancel}</Button>
          </Flex>
        </Modal>
      )}

      {rolesEditing && (
        <Modal
          open
          title={U.editRolesTitle.replace('{user}', rolesEditing.user.username)}
          onCancel={() => setRolesEditing(null)}
          footer={null}
          destroyOnHidden
        >
          {modalError && <Alert type="error" showIcon style={{ marginBottom: 12 }} title={modalError} />}
          {accountSummary(rolesEditing.user)}
          <Form name="editRoles" layout="vertical" onFinish={() => void onSaveRoles()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Field label={U.roles}>
              <Flex gap={12} wrap="wrap" align="center">
                {assignableRoles.map((role) => (
                  <Checkbox
                    key={role}
                    checked={rolesEditing.roles.includes(role)}
                    onChange={() => toggleEditingRole(role)}
                  >
                    {roleLabel(role)}
                  </Checkbox>
                ))}
              </Flex>
            </Field>
            <Flex gap={8}>
              <Button htmlType="submit" type="primary" loading={busyAction === 'roles'} disabled={busyAction === 'roles'}>{U.saveRoles}</Button>
              <Button onClick={() => setRolesEditing(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </Form>
        </Modal>
      )}

      {resetTarget && (
        <Modal
          open
          title={U.resetTitle.replace('{user}', resetTarget.username)}
          onCancel={() => setResetTarget(null)}
          footer={null}
          destroyOnHidden
        >
          {modalError && <Alert type="error" showIcon style={{ marginBottom: 12 }} title={modalError} />}
          {accountSummary(resetTarget)}
          <Typography.Text style={{ display: 'block', marginBottom: 16 }}>
            {U.resetBody.replace('{user}', resetTarget.username)}
          </Typography.Text>
          <Flex gap={8}>
            <Button type="primary" loading={busyAction === 'reset'} disabled={busyAction === 'reset'} onClick={() => void doResetPassword()}>
              {U.confirmReset}
            </Button>
            <Button onClick={() => setResetTarget(null)} htmlType="button">{t.common.cancel}</Button>
          </Flex>
        </Modal>
      )}

      <Drawer
        title={detailUser ? U.detailTitle.replace('{user}', detailUser.username) : ''}
        placement="right"
        size={640}
        open={detailUser !== null}
        onClose={() => setDetailUser(null)}
        destroyOnHidden
      >
        {detailUser && (
          <Descriptions bordered column={1} size="small">
            <Descriptions.Item label={U.username}>{detailUser.username}</Descriptions.Item>
            <Descriptions.Item label={U.resident}>{detailUser.residentFullName ?? U.noLinkedResident}</Descriptions.Item>
            <Descriptions.Item label={U.apartment}>{detailUser.apartmentNumber ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={U.status}>{detailUser.status ? accountStatusLabel(detailUser.status) : '—'}</Descriptions.Item>
            <Descriptions.Item label={U.source}>{detailUser.source ? accountSourceLabel(detailUser.source) : '—'}</Descriptions.Item>
            <Descriptions.Item label={U.mustChangePasswordCol}>{yesNo(detailUser.mustChangePassword)}</Descriptions.Item>
            <Descriptions.Item label={U.passwordInvalidatedCol}>{yesNo(detailUser.passwordInvalidated)}</Descriptions.Item>
            <Descriptions.Item label={U.emailWord}>{detailUser.email ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={U.phoneWord}>{detailUser.phoneNumber ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={U.roles}>
              {(detailUser.roles ?? []).map((role) => roleLabel(role)).join(', ')}
            </Descriptions.Item>
            <Descriptions.Item label={U.lockKind}>{lockKindLabel(detailUser.lockKind)}</Descriptions.Item>
            <Descriptions.Item label={U.createdAtWord}>{detailUser.createdAt ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={U.lastActivated}>{detailUser.lastActivatedAt ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={U.lastLoginWord}>{detailUser.lastLoginAt ?? '—'}</Descriptions.Item>
          </Descriptions>
        )}
      </Drawer>

      <Modal
        open={handover !== null}
        title={handover?.heading ?? ''}
        closable={false}
        mask={{ closable: false }}
        keyboard={false}
        footer={null}
        destroyOnHidden
        width={640}
      >
        {handover && (
          <>
            <Typography.Text style={{ display: 'block', marginBottom: 12 }}>{U.tempHandoverBody}</Typography.Text>
            <Descriptions bordered column={1} size="small" style={{ marginBottom: 12 }}>
              <Descriptions.Item label={U.username}>{handover.username}</Descriptions.Item>
              <Descriptions.Item label={U.status}>{handover.statusLabel}</Descriptions.Item>
              <Descriptions.Item label={U.mustChangePasswordCol}>{t.common.yes}</Descriptions.Item>
            </Descriptions>
            <Typography.Text copyable={false} style={{ display: 'block', fontSize: 20, marginBottom: 16 }}>
              {handover.password}
            </Typography.Text>
            {copied && <Alert type="success" showIcon style={{ marginBottom: 12 }} title={U.copied} />}
            <Flex gap={8}>
              <Button onClick={() => void copyHandoverPassword()} htmlType="button">{U.copyPassword}</Button>
              <Button type="primary" onClick={() => setHandover(null)} htmlType="button">{U.recordedHandover}</Button>
            </Flex>
          </>
        )}
      </Modal>
    </div>
  );
}
