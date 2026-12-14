import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { userService, type UserCreateRequest } from '../services/user.service';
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
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Dropdown, Form, Input, Select, Tabs, Tag, Typography, Checkbox, Modal } from 'antd';
import type { MenuProps } from 'antd';
import { DownOutlined } from '@ant-design/icons';
type ReasonMode = 'reject' | 'lock' | 'cancel';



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
    return map[v] ?? v;
  };
  const accountSourceLabel = (v: string): string =>
    (v === 'ADMIN_CREATED' ? U.sourceAdminCreated : v === 'SELF_REGISTERED' ? U.sourceSelfRegistered : v);
  // Phân tầng: chỉ SUPER_ADMIN root được cấp vai trò admin; ADMIN thường chỉ tạo/sửa tài khoản USER.
  const { isSuperAdmin } = useAuth();
  const assignableRoles = isSuperAdmin ? ALL_ROLES : ALL_ROLES.filter((r) => r === 'USER');
  const [items, setItems] = useState<AppUser[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState<UserCreateRequest>({
    username: '', password: '', email: '', name: '', roles: ['USER'],
  });
  const [filters, setFilters] = useState({
    status: '', source: '', username: '', residentName: '', apartmentNumber: '',
  });

  // UC018: tạo tài khoản cư dân từ hồ sơ (xem trước rồi tạo).
  const [residents, setResidents] = useState<Resident[]>([]);
  const [residentAccount, setResidentAccount] = useState({ residentId: 0, username: '' });
  const [preview, setPreview] = useState<ResidentAccountPreview | null>(null);

  // UC019/UC020: kích hoạt kèm xác minh, từ chối/khoá/huỷ kèm lý do, sửa vai trò.
  const [activating, setActivating] = useState<{
    user: AppUser; residentId: number; identityVerified: boolean; verificationMethod: string;
  } | null>(null);
  const [reasonAction, setReasonAction] = useState<{
    mode: ReasonMode; user: AppUser; reason: string;
  } | null>(null);
  const [rolesEditing, setRolesEditing] = useState<{ user: AppUser; roles: UserRole[] } | null>(null);
  const [resetTarget, setResetTarget] = useState<AppUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AppUser | null>(null);
  const [activateForm] = Form.useForm();
  const identityVerifiedWatched = Form.useWatch('identityVerified', activateForm);

  const reload = useCallback(async () => {
    setError(null);
    try {
      setItems(await userService.listAll({
        ...(filters.status ? { status: filters.status as AccountStatus } : {}),
        ...(filters.source ? { source: filters.source as AccountSource } : {}),
        ...(filters.username.trim() ? { username: filters.username.trim() } : {}),
        ...(filters.residentName.trim() ? { residentName: filters.residentName.trim() } : {}),
        ...(filters.apartmentNumber.trim() ? { apartmentNumber: filters.apartmentNumber.trim() } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [filters]);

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

  function toggleRole(role: UserRole) {
    setForm((current) => ({
      ...current,
      roles: current.roles.includes(role)
        ? current.roles.filter((r) => r !== role)
        : [...current.roles, role],
    }));
  }

  async function onSubmit(values: Omit<UserCreateRequest, 'roles'>) {
    setError(null);
    setSuccess(null);
    try {
      await userService.create({ ...values, roles: form.roles });
      setSuccess(U.userCreated);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onSendMail(values: { to: string; subject: string; text: string; isHtml?: boolean }) {
    setError(null);
    setSuccess(null);
    try {
      await userService.sendEmail({ ...values, isHtml: Boolean(values.isHtml) });
      setSuccess(U.emailSent);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onPreviewResident() {
    setError(null);
    setSuccess(null);
    if (!residentAccount.residentId) {
      setError(U.selectResidentFirst);
      return;
    }
    try {
      setPreview(await userService.residentAccountPreview(residentAccount.residentId));
    } catch (err) {
      setPreview(null);
      setError(errorMessage(err));
    }
  }

  async function onCreateResidentAccount() {
    setError(null);
    setSuccess(null);
    try {
      const created = await userService.createResidentAccount({
        residentId: residentAccount.residentId,
        username: residentAccount.username.trim(),
      });
      setSuccess(
        U.residentCreated
          .replace('{user}', created.user.username)
          .replace('{password}', created.temporaryPassword),
      );
      setPreview(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onActivate(values: { residentId: number; identityVerified?: boolean; verificationMethod?: string }) {
    if (!activating) return;
    setError(null);
    setSuccess(null);
    try {
      await userService.activate(activating.user.username, {
        residentId: Number(values.residentId),
        identityVerified: Boolean(values.identityVerified),
        verificationMethod: values.identityVerified ? values.verificationMethod : undefined,
      });
      setSuccess(U.activated);
      setActivating(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onReasonSubmit(values: { reason: string }) {
    if (!reasonAction) return;
    setError(null);
    setSuccess(null);
    try {
      const { mode, user } = reasonAction;
      const text = values.reason.trim();
      if (mode === 'reject') {
        await userService.reject(user.username, text);
        setSuccess(U.rejected);
      } else if (mode === 'lock') {
        await userService.lock(user.username, text);
        setSuccess(U.locked);
      } else {
        await userService.cancel(user.username, text);
        setSuccess(U.cancelled);
      }
      setReasonAction(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onUnlock(user: AppUser) {
    setError(null);
    setSuccess(null);
    try {
      await userService.unlock(user.username);
      setSuccess(U.unlocked);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onSaveRoles() {
    if (!rolesEditing) return;
    setError(null);
    setSuccess(null);
    try {
      await userService.updateRoles(rolesEditing.user.username, rolesEditing.roles);
      setSuccess(U.rolesUpdated);
      setRolesEditing(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function doResetPassword(user: AppUser) {
    setError(null);
    setSuccess(null);
    try {
      const reset = await userService.resetPassword(user.username, true);
      setSuccess(U.tempPasswordFor.replace('{user}', reset.username).replace('{password}', reset.temporaryPassword));
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function doDeleteUser(user: AppUser) {
    setError(null);
    setSuccess(null);
    try {
      await userService.remove(user.username);
      setSuccess(U.userDeleted.replace('{user}', user.username));
      await reload();
    } catch (err) {
      setError(errorMessage(err));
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

  return (
    <div>
      <PageHeader title={t.menu.users} />
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        title={error}></Alert>}
      {success && <Alert
        type='success'
        showIcon
        style={{
          marginBottom: 14
        }}
        title={success}></Alert>}

      <Tabs
        defaultActiveKey="accounts"
        items={[
          {
            key: 'accounts', label: U.accountsTab,
            children: (
      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label={U.filterStatus}>
            <AppSelect value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">{U.allStatuses}</option>
              {ACCOUNT_STATUSES.map((s) => <option key={s} value={s}>{accountStatusLabel(s)}</option>)}
            </AppSelect>
          </Field>
          <Field label={U.filterSource}>
            <AppSelect value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value })}>
              <option value="">{U.allSources}</option>
              {ACCOUNT_SOURCES.map((s) => <option key={s} value={s}>{accountSourceLabel(s)}</option>)}
            </AppSelect>
          </Field>
          <Field label={U.filterUsername}>
            <Input value={filters.username} onChange={(e) => setFilters({ ...filters, username: e.target.value })} />
          </Field>
          <Field label={U.filterResidentName}>
            <Input value={filters.residentName} onChange={(e) => setFilters({ ...filters, residentName: e.target.value })} />
          </Field>
          <Field label={U.filterApartmentNumber}>
            <Input value={filters.apartmentNumber} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })} />
          </Field>
          <Button onClick={() => void reload()} htmlType='button' type='primary'>{U.searchUsers}</Button>
        </div>
        <ResourceTable
          columns={[
            { key: 'username', label: U.username },
            { key: 'email', label: U.email },
            { key: 'name', label: U.name },
            {
              key: 'roles', label: U.roles,
              render: (r) => (r.roles ?? []).map((role) => <Tag key={role}>{role}</Tag>),
            },
            { key: 'residentFullName', label: U.resident, render: (r) => r.residentFullName ?? '' },
            { key: 'apartmentNumber', label: U.apartment, render: (r) => r.apartmentNumber ?? '' },
            { key: 'status', label: U.status, render: (r) => (r.status ? accountStatusLabel(r.status) : '') },
            { key: 'source', label: U.source, render: (r) => (r.source ? accountSourceLabel(r.source) : '') },
            { key: 'lockKind', label: U.lockKind, render: (r) => r.lockKind ?? '' },
            { key: 'lastActivatedAt', label: U.lastActivated, render: (r) => r.lastActivatedAt ?? '' },
            { key: 'lastLoginAt', label: U.lastLogin },
          ]}
          rows={items}
          extraActions={(row) => {
            const canManagePrivileges = !row.roles?.includes('SUPER_ADMIN') || isSuperAdmin;
            const menuItems: MenuProps['items'] = [];
            if (row.status === 'PENDING_ACTIVATION') menuItems.push({ key: 'reject', label: U.rejectAccount, danger: true });
            if (row.status === 'ACTIVE') menuItems.push({ key: 'lock', label: U.lockAccount, danger: true });
            if (row.status !== 'CANCELLED') menuItems.push({ key: 'cancel', label: U.cancelAccount, danger: true });
            if (canManagePrivileges) {
              menuItems.push(
                { key: 'roles', label: U.editRoles },
                { key: 'reset', label: U.resetPassword },
                { key: 'delete', label: t.common.delete, danger: true },
              );
            }
            return (
              <>
                {row.status === 'PENDING_ACTIVATION' && (
                  <Button
                    onClick={() => setActivating({
                      user: row, residentId: row.residentId ?? residentAccount.residentId ?? 0,
                      identityVerified: false, verificationMethod: 'IN_PERSON',
                    })}
                    htmlType='button'
                    size='small'
                    type='primary'>
                    {U.activateAccount}
                  </Button>
                )}
                {row.status === 'LOCKED' && (
                  <Button onClick={() => void onUnlock(row)} htmlType='button' size='small' type='primary'>
                    {U.unlockAccount}
                  </Button>
                )}
                {menuItems.length > 0 && (
                  <Dropdown
                    menu={{
                      items: menuItems,
                      onClick: ({ key }) => {
                        if (key === 'reject') setReasonAction({ mode: 'reject', user: row, reason: '' });
                        else if (key === 'lock') setReasonAction({ mode: 'lock', user: row, reason: '' });
                        else if (key === 'cancel') setReasonAction({ mode: 'cancel', user: row, reason: '' });
                        else if (key === 'roles') setRolesEditing({ user: row, roles: [...(row.roles ?? [])] });
                        else if (key === 'reset') setResetTarget(row);
                        else if (key === 'delete') setDeleteTarget(row);
                      },
                    }}
                    trigger={['click']}
                  >
                    <Button size='small' htmlType='button'>{t.common.moreActions} <DownOutlined /></Button>
                  </Dropdown>
                )}
              </>
            );
          }}
        />
      </Card>

            ),
          },
          {
            key: 'create', label: U.createAccountTab,
            children: (
              <>
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>{U.createResidentTitle}</Typography.Title>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label={U.residentProfile}>
            <AppSelect
              value={residentAccount.residentId}
              onChange={(e) => { setResidentAccount({ ...residentAccount, residentId: Number(e.target.value) }); setPreview(null); }}
            >
              {residents.length === 0
                ? <option value={0} disabled>{U.noResidents}</option>
                : residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
            </AppSelect>
          </Field>
          <Field label={U.residentAccountUsername}>
            <Input
              value={residentAccount.username}
              onChange={(e) => setResidentAccount({ ...residentAccount, username: e.target.value })}
            />
          </Field>
          <Button
            onClick={() => void onPreviewResident()}
            disabled={!residentAccount.residentId}
            htmlType='button'>
            {U.previewResident}
          </Button>
        </div>
        {preview && (
          <div>
            <Typography.Text type='secondary'>
              {preview.fullName} · {U.born} {preview.dateOfBirth ?? ''} · {U.ageYears.replace('{age}', String(preview.ageYears ?? ''))} ·{' '}
              {U.apartment}: {preview.apartmentNumber ?? ''} · {t.common.household}: {preview.householdCode ?? ''} ·{' '}
              {preview.residing ? U.currentlyResiding : U.notResiding} ·{' '}
              {preview.eligible ? U.eligible : U.notEligible.replace('{reason}', preview.blockedReason ?? '')}
            </Typography.Text>
            <Form onFinish={() => void onCreateResidentAccount()}>
              <Button disabled={!residentAccount.username.trim()} htmlType='submit' type='primary'>
                {U.createResidentAccount}
              </Button>
            </Form>
          </div>
        )}
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>{U.createUserTitle}</Typography.Title>
        <Form
          name="createUser"
          layout="vertical"
          onFinish={(v) => void onSubmit(v)}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}
        >
          <Form.Item label={U.username} name="username" rules={[{ required: true, message: U.username }]} style={{ marginBottom: 0 }}>
            <Input />
          </Form.Item>
          <Form.Item label={U.password} name="password" rules={[{ required: true, message: U.password }]} style={{ marginBottom: 0 }}>
            <Input.Password />
          </Form.Item>
          <Form.Item label={U.email} name="email" rules={[{ required: true, message: U.email }]} style={{ marginBottom: 0 }}>
            <Input type="email" />
          </Form.Item>
          <Form.Item label={U.name} name="name" rules={[{ required: true, message: U.name }]} style={{ marginBottom: 0 }}>
            <Input />
          </Form.Item>
          <Field label={U.roles}>
            <div style={{
              display: 'flex',
              gap: 12,
              flexWrap: 'wrap',
              alignItems: 'center',
              fontSize: 14
            }}>
              {assignableRoles.map((role) => (
                <Checkbox key={role} checked={form.roles.includes(role)} onChange={() => toggleRole(role)}>
                  {role}
                </Checkbox>
              ))}
            </div>
          </Field>
          <Button htmlType='submit' type='primary'>{U.createUser}</Button>
        </Form>
      </Card>
              </>
            ),
          },
          {
            key: 'email', label: U.emailTab,
            children: (
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>{U.sendEmailTitle}</Typography.Title>
        <Form
          name="sendMail"
          layout="vertical"
          onFinish={(v) => void onSendMail(v)}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}
        >
          <Form.Item label={U.to} name="to" rules={[{ required: true, message: U.to }]} style={{ marginBottom: 0 }}>
            <Input type="email" />
          </Form.Item>
          <Form.Item label={U.subject} name="subject" rules={[{ required: true, message: U.subject }]} style={{ marginBottom: 0 }}>
            <Input />
          </Form.Item>
          <Form.Item label={U.body} name="text" rules={[{ required: true, message: U.body }]} style={{ marginBottom: 0 }}>
            <Input />
          </Form.Item>
          <Form.Item name="isHtml" valuePropName="checked" style={{ marginBottom: 0 }}>
            <Checkbox>{U.html}</Checkbox>
          </Form.Item>
          <Button htmlType='submit' type='primary'>{U.send}</Button>
        </Form>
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
          destroyOnHidden>

          <Form
            form={activateForm}
            name="activateAccount"
            layout="vertical"
            initialValues={{
              residentId: activating.residentId,
              identityVerified: activating.identityVerified,
              verificationMethod: activating.verificationMethod,
            }}
            onFinish={(v) => void onActivate(v)}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
              gap: 12,
              alignItems: 'end'
            }}
          >
            <Form.Item label={U.residentProfileForActivation} name="residentId" rules={[{ required: true, message: U.residentProfileForActivation }]} style={{ marginBottom: 0 }}>
              <Select options={[
                ...residents.map((r) => ({ value: r.id, label: r.fullName })),
                ...(!residents.some((r) => r.id === activating.residentId) && activating.residentId > 0
                  ? [{ value: activating.residentId, label: U.residentFallback.replace('{id}', String(activating.residentId)) }]
                  : []),
              ]} />
            </Form.Item>
            <Form.Item name="identityVerified" valuePropName="checked" style={{ marginBottom: 0 }}>
              <Checkbox>{U.identityVerified}</Checkbox>
            </Form.Item>
            <Form.Item label={U.verificationMethod} name="verificationMethod" style={{ marginBottom: 0 }}>
              <Select
                disabled={!identityVerifiedWatched}
                options={[
                  { value: 'IN_PERSON', label: U.inPerson },
                  { value: 'PHONE', label: U.byPhone },
                ]}
              />
            </Form.Item>
            <Button htmlType='submit' type='primary'>{U.confirmActivation}</Button>
            <Button onClick={() => setActivating(null)} htmlType='button'>{t.common.cancel}</Button>
          </Form>
        </Modal>
      )}

      {reasonAction && (
        <Modal
          open
          title={`${REASON_TITLES[reasonAction.mode]} — ${reasonAction.user.username}`}
          onCancel={() => setReasonAction(null)}
          footer={null}
          destroyOnHidden>

          <Form
            name="reasonAction"
            layout="vertical"
            onFinish={(v) => void onReasonSubmit(v)}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
              gap: 12,
              alignItems: 'end'
            }}
          >
            <Form.Item label={U.accountReason} name="reason" rules={[{ required: true, message: U.accountReason }]} style={{ marginBottom: 0 }}>
              <Input maxLength={500} />
            </Form.Item>
            <Button htmlType='submit' type='primary'>
              {reasonAction.mode === 'reject' && U.confirmRejection}
              {reasonAction.mode === 'lock' && U.confirmLock}
              {reasonAction.mode === 'cancel' && U.confirmCancellation}
            </Button>
            <Button onClick={() => setReasonAction(null)} htmlType='button'>{t.common.cancel}</Button>
          </Form>
        </Modal>
      )}

      {rolesEditing && (
        <Modal
          open
          title={U.editRolesTitle.replace('{user}', rolesEditing.user.username)}
          onCancel={() => setRolesEditing(null)}
          footer={null}
          destroyOnHidden>

          <Form name="editRoles" layout="vertical" onFinish={() => void onSaveRoles()} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label={U.roles}>
              <div style={{
                display: 'flex',
                gap: 12,
                flexWrap: 'wrap',
                alignItems: 'center',
                fontSize: 14
              }}>
                {assignableRoles.map((role) => (
                  <Checkbox
                    key={role}
                    checked={rolesEditing.roles.includes(role)}
                    onChange={() => toggleEditingRole(role)}
                  >
                    {U.rolePrefix.replace('{role}', role)}
                  </Checkbox>
                ))}
              </div>
            </Field>
            <Button htmlType='submit' type='primary'>{U.saveRoles}</Button>
            <Button onClick={() => setRolesEditing(null)} htmlType='button'>{t.common.cancel}</Button>
          </Form>
        </Modal>
      )}

      {resetTarget && (
        <Modal
          open
          title={U.resetTitle.replace('{user}', resetTarget.username)}
          onOk={() => { const u = resetTarget; setResetTarget(null); void doResetPassword(u); }}
          onCancel={() => setResetTarget(null)}
          okText={U.confirmReset}
          cancelText={t.common.cancel}
          destroyOnHidden
        >
          <Typography.Text>
            {U.resetBody.replace('{user}', resetTarget.username)}
          </Typography.Text>
        </Modal>
      )}

      {deleteTarget && (
        <Modal
          open
          title={U.deleteTitle.replace('{user}', deleteTarget.username)}
          onOk={() => { const u = deleteTarget; setDeleteTarget(null); void doDeleteUser(u); }}
          onCancel={() => setDeleteTarget(null)}
          okText={U.confirmDelete}
          okType="danger"
          cancelText={t.common.cancel}
          destroyOnHidden
        >
          <Typography.Text>{U.deleteBody.replace('{user}', deleteTarget.username)}</Typography.Text>
        </Modal>
      )}


    </div>
  );
}
