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

const REASON_TITLES: Record<ReasonMode, string> = {
  reject: 'Reject account',
  lock: 'Lock account',
  cancel: 'Cancel account',
};

export default function UserManagementPage() {
  const { t } = useLocale();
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
      setSuccess('User created.');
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
      setSuccess('Email sent.');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onPreviewResident() {
    setError(null);
    setSuccess(null);
    if (!residentAccount.residentId) {
      setError('Select a resident profile first');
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
        `Resident account created for ${created.user.username}. `
        + `Temporary password (hand over directly, shown once): ${created.temporaryPassword}`,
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
      setSuccess('Account activated.');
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
        setSuccess('Account rejected.');
      } else if (mode === 'lock') {
        await userService.lock(user.username, text);
        setSuccess('Account locked.');
      } else {
        await userService.cancel(user.username, text);
        setSuccess('Account cancelled.');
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
      setSuccess('Account unlocked.');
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
      setSuccess('Roles updated.');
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
      setSuccess(`Temporary password for ${reset.username}: ${reset.temporaryPassword}`);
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
      setSuccess(`User ${user.username} deleted.`);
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
      <PageHeader title="Users" />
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
            key: 'accounts', label: 'Accounts',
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
          <Field label="Filter status">
            <AppSelect value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">All statuses</option>
              {ACCOUNT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </AppSelect>
          </Field>
          <Field label="Filter source">
            <AppSelect value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value })}>
              <option value="">All sources</option>
              {ACCOUNT_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
            </AppSelect>
          </Field>
          <Field label="Filter username">
            <Input value={filters.username} onChange={(e) => setFilters({ ...filters, username: e.target.value })} />
          </Field>
          <Field label="Filter resident name">
            <Input value={filters.residentName} onChange={(e) => setFilters({ ...filters, residentName: e.target.value })} />
          </Field>
          <Field label="Filter apartment number">
            <Input value={filters.apartmentNumber} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })} />
          </Field>
          <Button onClick={() => void reload()} htmlType='button' type='primary'>Search users</Button>
        </div>
        <ResourceTable
          columns={[
            { key: 'username', label: 'Username' },
            { key: 'email', label: 'Email' },
            { key: 'name', label: 'Name' },
            {
              key: 'roles', label: 'Roles',
              render: (r) => (r.roles ?? []).map((role) => <Tag key={role}>{role}</Tag>),
            },
            { key: 'residentFullName', label: 'Resident', render: (r) => r.residentFullName ?? '' },
            { key: 'apartmentNumber', label: 'Apartment', render: (r) => r.apartmentNumber ?? '' },
            { key: 'status', label: 'Status', render: (r) => r.status ?? '' },
            { key: 'source', label: 'Source', render: (r) => r.source ?? '' },
            { key: 'lockKind', label: 'Lock kind', render: (r) => r.lockKind ?? '' },
            { key: 'lastActivatedAt', label: 'Last activated', render: (r) => r.lastActivatedAt ?? '' },
            { key: 'lastLoginAt', label: 'Last login' },
          ]}
          rows={items}
          extraActions={(row) => {
            const canManagePrivileges = !row.roles?.includes('SUPER_ADMIN') || isSuperAdmin;
            const menuItems: MenuProps['items'] = [];
            if (row.status === 'PENDING_ACTIVATION') menuItems.push({ key: 'reject', label: 'Reject account', danger: true });
            if (row.status === 'ACTIVE') menuItems.push({ key: 'lock', label: 'Lock account', danger: true });
            if (row.status !== 'CANCELLED') menuItems.push({ key: 'cancel', label: 'Cancel account', danger: true });
            if (canManagePrivileges) {
              menuItems.push(
                { key: 'roles', label: 'Edit roles' },
                { key: 'reset', label: 'Reset password' },
                { key: 'delete', label: 'Delete', danger: true },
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
                    Activate account
                  </Button>
                )}
                {row.status === 'LOCKED' && (
                  <Button onClick={() => void onUnlock(row)} htmlType='button' size='small' type='primary'>
                    Unlock account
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
            key: 'create', label: 'Create account',
            children: (
              <>
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>Create resident account</Typography.Title>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Resident profile">
            <AppSelect
              value={residentAccount.residentId}
              onChange={(e) => { setResidentAccount({ ...residentAccount, residentId: Number(e.target.value) }); setPreview(null); }}
            >
              {residents.length === 0
                ? <option value={0} disabled>No residents available</option>
                : residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
            </AppSelect>
          </Field>
          <Field label="Resident account username">
            <Input
              value={residentAccount.username}
              onChange={(e) => setResidentAccount({ ...residentAccount, username: e.target.value })}
            />
          </Field>
          <Button
            onClick={() => void onPreviewResident()}
            disabled={!residentAccount.residentId}
            htmlType='button'>
            Preview resident
          </Button>
        </div>
        {preview && (
          <div>
            <Typography.Text type='secondary'>
              {preview.fullName} · Born {preview.dateOfBirth ?? ''} · Age: {preview.ageYears ?? ''} years ·{' '}
              Apartment: {preview.apartmentNumber ?? ''} · Household: {preview.householdCode ?? ''} ·{' '}
              {preview.residing ? 'Currently residing' : 'Not currently residing'} ·{' '}
              {preview.eligible ? 'Eligible for an account' : `Not eligible: ${preview.blockedReason ?? ''}`}
            </Typography.Text>
            <Form onFinish={() => void onCreateResidentAccount()}>
              <Button disabled={!residentAccount.username.trim()} htmlType='submit' type='primary'>
                Create resident account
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
          }}>Create user (admin)</Typography.Title>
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
          <Form.Item label="Username" name="username" rules={[{ required: true, message: 'Username' }]} style={{ marginBottom: 0 }}>
            <Input />
          </Form.Item>
          <Form.Item label="Password" name="password" rules={[{ required: true, message: 'Password' }]} style={{ marginBottom: 0 }}>
            <Input.Password />
          </Form.Item>
          <Form.Item label="Email" name="email" rules={[{ required: true, message: 'Email' }]} style={{ marginBottom: 0 }}>
            <Input type="email" />
          </Form.Item>
          <Form.Item label="Name" name="name" rules={[{ required: true, message: 'Name' }]} style={{ marginBottom: 0 }}>
            <Input />
          </Form.Item>
          <Field label="Roles">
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
          <Button htmlType='submit' type='primary'>Create user</Button>
        </Form>
      </Card>
              </>
            ),
          },
          {
            key: 'email', label: 'Email',
            children: (
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>Send email</Typography.Title>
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
          <Form.Item label="To" name="to" rules={[{ required: true, message: 'To' }]} style={{ marginBottom: 0 }}>
            <Input type="email" />
          </Form.Item>
          <Form.Item label="Subject" name="subject" rules={[{ required: true, message: 'Subject' }]} style={{ marginBottom: 0 }}>
            <Input />
          </Form.Item>
          <Form.Item label="Body" name="text" rules={[{ required: true, message: 'Body' }]} style={{ marginBottom: 0 }}>
            <Input />
          </Form.Item>
          <Form.Item name="isHtml" valuePropName="checked" style={{ marginBottom: 0 }}>
            <Checkbox>HTML</Checkbox>
          </Form.Item>
          <Button htmlType='submit' type='primary'>Send</Button>
        </Form>
      </Card>
            ),
          },
        ]}
      />

      {activating && (
        <Modal
          open
          title={<>Activate account — {activating.user.username}</>}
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
            <Form.Item label="Resident profile for activation" name="residentId" rules={[{ required: true, message: 'Resident profile for activation' }]} style={{ marginBottom: 0 }}>
              <Select options={[
                ...residents.map((r) => ({ value: r.id, label: r.fullName })),
                ...(!residents.some((r) => r.id === activating.residentId) && activating.residentId > 0
                  ? [{ value: activating.residentId, label: `Resident #${activating.residentId}` }]
                  : []),
              ]} />
            </Form.Item>
            <Form.Item name="identityVerified" valuePropName="checked" style={{ marginBottom: 0 }}>
              <Checkbox>Identity verified directly</Checkbox>
            </Form.Item>
            <Form.Item label="Verification method" name="verificationMethod" style={{ marginBottom: 0 }}>
              <Select
                disabled={!identityVerifiedWatched}
                options={[
                  { value: 'IN_PERSON', label: 'In person' },
                  { value: 'PHONE', label: 'By phone' },
                ]}
              />
            </Form.Item>
            <Button htmlType='submit' type='primary'>Confirm activation</Button>
            <Button onClick={() => setActivating(null)} htmlType='button'>Cancel</Button>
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
            <Form.Item label="Account reason" name="reason" rules={[{ required: true, message: 'Account reason' }]} style={{ marginBottom: 0 }}>
              <Input maxLength={500} />
            </Form.Item>
            <Button htmlType='submit' type='primary'>
              {reasonAction.mode === 'reject' && 'Confirm rejection'}
              {reasonAction.mode === 'lock' && 'Confirm lock'}
              {reasonAction.mode === 'cancel' && 'Confirm cancellation'}
            </Button>
            <Button onClick={() => setReasonAction(null)} htmlType='button'>Cancel</Button>
          </Form>
        </Modal>
      )}

      {rolesEditing && (
        <Modal
          open
          title={<>Edit roles — {rolesEditing.user.username}</>}
          onCancel={() => setRolesEditing(null)}
          footer={null}
          destroyOnHidden>

          <Form name="editRoles" layout="vertical" onFinish={() => void onSaveRoles()} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label="Roles">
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
                    Role {role}
                  </Checkbox>
                ))}
              </div>
            </Field>
            <Button htmlType='submit' type='primary'>Save roles</Button>
            <Button onClick={() => setRolesEditing(null)} htmlType='button'>Cancel</Button>
          </Form>
        </Modal>
      )}

      {resetTarget && (
        <Modal
          open
          title={`Reset password — ${resetTarget.username}`}
          onOk={() => { const u = resetTarget; setResetTarget(null); void doResetPassword(u); }}
          onCancel={() => setResetTarget(null)}
          okText="Confirm reset password"
          cancelText="Cancel"
          destroyOnHidden
        >
          <Typography.Text>
            Confirm you verified the account owner directly before resetting the password for {resetTarget.username}?
          </Typography.Text>
        </Modal>
      )}

      {deleteTarget && (
        <Modal
          open
          title={`Delete user — ${deleteTarget.username}`}
          onOk={() => { const u = deleteTarget; setDeleteTarget(null); void doDeleteUser(u); }}
          onCancel={() => setDeleteTarget(null)}
          okText="Confirm delete"
          okType="danger"
          cancelText="Cancel"
          destroyOnHidden
        >
          <Typography.Text>Delete user {deleteTarget.username}? This cannot be undone.</Typography.Text>
        </Modal>
      )}


    </div>
  );
}
