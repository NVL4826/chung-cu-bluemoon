import { useCallback, useEffect, useState, type FormEvent } from 'react';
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
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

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
  const [mail, setMail] = useState({ to: '', subject: '', text: '', isHtml: false });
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

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await userService.create(form);
      setSuccess('User created.');
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onSendMail(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await userService.sendEmail(mail);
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

  async function onCreateResidentAccount(event: FormEvent) {
    event.preventDefault();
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

  async function onActivate(event: FormEvent) {
    event.preventDefault();
    if (!activating) return;
    setError(null);
    setSuccess(null);
    try {
      await userService.activate(activating.user.username, {
        residentId: activating.residentId,
        identityVerified: activating.identityVerified,
        verificationMethod: activating.identityVerified ? activating.verificationMethod : undefined,
      });
      setSuccess('Account activated.');
      setActivating(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onReasonSubmit(event: FormEvent) {
    event.preventDefault();
    if (!reasonAction) return;
    setError(null);
    setSuccess(null);
    try {
      const { mode, user, reason } = reasonAction;
      const text = reason.trim();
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

  async function onSaveRoles(event: FormEvent) {
    event.preventDefault();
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
      <h1 className="page-title">Users</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}

      <div className="panel">
        <h2>Create resident account</h2>
        <div className="form-grid">
          <Field label="Resident profile">
            <select
              value={residentAccount.residentId}
              onChange={(e) => { setResidentAccount({ ...residentAccount, residentId: Number(e.target.value) }); setPreview(null); }}
            >
              {residents.length === 0
                ? <option value={0} disabled>No residents available</option>
                : residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
            </select>
          </Field>
          <Field label="Resident account username">
            <input
              value={residentAccount.username}
              onChange={(e) => setResidentAccount({ ...residentAccount, username: e.target.value })}
            />
          </Field>
          <button
            className="btn secondary" type="button" onClick={() => void onPreviewResident()}
            disabled={!residentAccount.residentId}
          >
            Preview resident
          </button>
        </div>
        {preview && (
          <div>
            <p className="empty">
              {preview.fullName} · Born {preview.dateOfBirth ?? ''} · Age: {preview.ageYears ?? ''} years ·{' '}
              Apartment: {preview.apartmentNumber ?? ''} · Household: {preview.householdCode ?? ''} ·{' '}
              {preview.residing ? 'Currently residing' : 'Not currently residing'} ·{' '}
              {preview.eligible ? 'Eligible for an account' : `Not eligible: ${preview.blockedReason ?? ''}`}
            </p>
            <form className="form-grid" onSubmit={onCreateResidentAccount}>
              <button className="btn" type="submit" disabled={!residentAccount.username.trim()}>
                Create resident account
              </button>
            </form>
          </div>
        )}
      </div>

      {activating && (
        <div className="panel">
          <h2>Activate account — {activating.user.username}</h2>
          <form className="form-grid" onSubmit={onActivate}>
            <Field label="Resident profile for activation">
              <select
                value={activating.residentId}
                onChange={(e) => setActivating({ ...activating, residentId: Number(e.target.value) })}
                required
              >
                {residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
                {!residents.some((r) => r.id === activating.residentId) && activating.residentId > 0 && (
                  <option value={activating.residentId}>Resident #{activating.residentId}</option>
                )}
              </select>
            </Field>
            <label className="field">
              <input
                type="checkbox" checked={activating.identityVerified}
                onChange={(e) => setActivating({ ...activating, identityVerified: e.target.checked })}
              />{' '}
              Identity verified directly
            </label>
            <Field label="Verification method">
              <select
                value={activating.verificationMethod}
                onChange={(e) => setActivating({ ...activating, verificationMethod: e.target.value })}
                disabled={!activating.identityVerified}
              >
                <option value="IN_PERSON">In person</option>
                <option value="PHONE">By phone</option>
              </select>
            </Field>
            <button className="btn" type="submit">Confirm activation</button>
            <button className="btn secondary" type="button" onClick={() => setActivating(null)}>Cancel</button>
          </form>
        </div>
      )}

      {reasonAction && (
        <div className="panel">
          <h2>{REASON_TITLES[reasonAction.mode]} — {reasonAction.user.username}</h2>
          <form className="form-grid" onSubmit={onReasonSubmit}>
            <Field label="Account reason">
              <input
                maxLength={500} value={reasonAction.reason}
                onChange={(e) => setReasonAction({ ...reasonAction, reason: e.target.value })}
                required
              />
            </Field>
            <button className="btn" type="submit">
              {reasonAction.mode === 'reject' && 'Confirm rejection'}
              {reasonAction.mode === 'lock' && 'Confirm lock'}
              {reasonAction.mode === 'cancel' && 'Confirm cancellation'}
            </button>
            <button className="btn secondary" type="button" onClick={() => setReasonAction(null)}>Cancel</button>
          </form>
        </div>
      )}

      {rolesEditing && (
        <div className="panel">
          <h2>Edit roles — {rolesEditing.user.username}</h2>
          <form className="form-grid" onSubmit={onSaveRoles}>
            <div className="field">
              <span>Roles</span>
              <div className="checkbox-row">
                {assignableRoles.map((role) => (
                  <label key={role}>
                    <input
                      type="checkbox" checked={rolesEditing.roles.includes(role)}
                      onChange={() => toggleEditingRole(role)}
                    />{' '}
                    Role {role}
                  </label>
                ))}
              </div>
            </div>
            <button className="btn" type="submit">Save roles</button>
            <button className="btn secondary" type="button" onClick={() => setRolesEditing(null)}>Cancel</button>
          </form>
        </div>
      )}

      <div className="panel">
        <h2>Create user (admin)</h2>
        <form className="form-grid" onSubmit={onSubmit}>
          <Field label="Username">
            <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
          </Field>
          <Field label="Password">
            <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </Field>
          <Field label="Email">
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </Field>
          <Field label="Name">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <div className="field">
            <span>Roles</span>
            <div className="checkbox-row">
              {assignableRoles.map((role) => (
                <label key={role}>
                  <input type="checkbox" checked={form.roles.includes(role)} onChange={() => toggleRole(role)} /> {role}
                </label>
              ))}
            </div>
          </div>
          <button className="btn" type="submit">Create user</button>
        </form>
      </div>

      <div className="panel">
        <div className="form-grid">
          <Field label="Filter status">
            <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">All statuses</option>
              {ACCOUNT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Filter source">
            <select value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value })}>
              <option value="">All sources</option>
              {ACCOUNT_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Filter username">
            <input value={filters.username} onChange={(e) => setFilters({ ...filters, username: e.target.value })} />
          </Field>
          <Field label="Filter resident name">
            <input value={filters.residentName} onChange={(e) => setFilters({ ...filters, residentName: e.target.value })} />
          </Field>
          <Field label="Filter apartment number">
            <input value={filters.apartmentNumber} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })} />
          </Field>
          <button className="btn" type="button" onClick={() => void reload()}>Search users</button>
        </div>
        <ResourceTable
          columns={[
            { key: 'username', label: 'Username' },
            { key: 'email', label: 'Email' },
            { key: 'name', label: 'Name' },
            {
              key: 'roles', label: 'Roles',
              render: (r) => (r.roles ?? []).map((role) => <span key={role} className="badge">{role}</span>),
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
                  <button
                    type="button" className="btn small"
                    onClick={() => setActivating({
                      user: row, residentId: row.residentId ?? residentAccount.residentId ?? 0,
                      identityVerified: false, verificationMethod: 'IN_PERSON',
                    })}
                  >
                    Activate account
                  </button>
                  <button
                    type="button" className="btn small danger"
                    onClick={() => setReasonAction({ mode: 'reject', user: row, reason: '' })}
                  >
                    Reject account
                  </button>
                </>
              )}
              {row.status === 'ACTIVE' && (
                <button
                  type="button" className="btn small danger"
                  onClick={() => setReasonAction({ mode: 'lock', user: row, reason: '' })}
                >
                  Lock account
                </button>
              )}
              {row.status === 'LOCKED' && (
                <button type="button" className="btn small" onClick={() => void onUnlock(row)}>
                  Unlock account
                </button>
              )}
              {row.status !== 'CANCELLED' && (
                <button
                  type="button" className="btn small danger"
                  onClick={() => setReasonAction({ mode: 'cancel', user: row, reason: '' })}
                >
                  Cancel account
                </button>
              )}
              {(!row.roles?.includes('SUPER_ADMIN') || isSuperAdmin) && (
                <>
                  <button
                    type="button" className="btn small secondary"
                    onClick={() => setRolesEditing({ user: row, roles: [...(row.roles ?? [])] })}
                  >
                    Edit roles
                  </button>
                  <button
                    type="button"
                    className="btn small secondary"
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
              >
                Reset password
                  </button>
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
      </div>

      <div className="panel">
        <h2>Send email</h2>
        <form className="form-grid" onSubmit={onSendMail}>
          <Field label="To">
            <input type="email" value={mail.to} onChange={(e) => setMail({ ...mail, to: e.target.value })} required />
          </Field>
          <Field label="Subject">
            <input value={mail.subject} onChange={(e) => setMail({ ...mail, subject: e.target.value })} required />
          </Field>
          <Field label="Body">
            <input value={mail.text} onChange={(e) => setMail({ ...mail, text: e.target.value })} required />
          </Field>
          <label className="checkbox-row">
            <input type="checkbox" checked={mail.isHtml} onChange={(e) => setMail({ ...mail, isHtml: e.target.checked })} /> HTML
          </label>
          <button className="btn" type="submit">Send</button>
        </form>
      </div>
    </div>
  );
}
