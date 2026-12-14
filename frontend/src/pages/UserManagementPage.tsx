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
import { Alert, Button, Card, Form, Input, Select, Tag, Typography, Checkbox, Modal } from 'antd';
type ReasonMode = 'reject' | 'lock' | 'cancel';

const REASON_TITLES: Record<ReasonMode, string> = {
  reject: 'Reject account',
  lock: 'Lock account',
  cancel: 'Cancel account',
};

export default function UserManagementPage() {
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
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>Users</Typography.Title>
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={error}></Alert>}
      {success && <Alert
        type='success'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={success}></Alert>}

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
          extraActions={(row) => (
            <>
              {row.status === 'PENDING_ACTIVATION' && (
                <>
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
                  <Button
                    onClick={() => setReasonAction({ mode: 'reject', user: row, reason: '' })}
                    htmlType='button'
                    size='small'
                    danger>
                    Reject account
                  </Button>
                </>
              )}
              {row.status === 'ACTIVE' && (
                <Button
                  onClick={() => setReasonAction({ mode: 'lock', user: row, reason: '' })}
                  htmlType='button'
                  size='small'
                  danger>
                  Lock account
                </Button>
              )}
              {row.status === 'LOCKED' && (
                <Button
                  onClick={() => void onUnlock(row)}
                  htmlType='button'
                  size='small'
                  type='primary'>
                  Unlock account
                </Button>
              )}
              {row.status !== 'CANCELLED' && (
                <Button
                  onClick={() => setReasonAction({ mode: 'cancel', user: row, reason: '' })}
                  htmlType='button'
                  size='small'
                  danger>
                  Cancel account
                </Button>
              )}
              {(!row.roles?.includes('SUPER_ADMIN') || isSuperAdmin) && (
                <>
                  <Button
                    onClick={() => setRolesEditing({ user: row, roles: [...(row.roles ?? [])] })} htmlType='button'
                    size='small'
                  >
                    Edit roles
                  </Button>
                  <Button
                    onClick={async () => {
                  if (!window.confirm(`Xác nhận đã xác minh trực tiếp chủ tài khoản ${row.username} trước khi đặt lại mật khẩu?`)) return;
                  try {
                    const reset = await userService.resetPassword(row.username, true);
                    setSuccess(`Temporary password for ${reset.username}: ${reset.temporaryPassword}`);
                    await reload();
                  } catch (err) {
                    setError(errorMessage(err));
                  }
                }}
                    htmlType='button'
                    size='small'
              >
                Reset password
                  </Button>
                </>
              )}
            </>
          )}
          onDelete={async (row) => {
            if (!window.confirm(`Delete user ${row.username}?`)) return;
            try {
              await userService.remove(row.username);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
        />
      </Card>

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
    </div>
  );
}
