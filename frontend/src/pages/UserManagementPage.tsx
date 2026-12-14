import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { userService, type UserCreateRequest } from '../services/user.service';
import { errorMessage } from '../services/api';
import type { AppUser, UserRole } from '../types/domain';
import { ALL_ROLES } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function UserManagementPage() {
  const [items, setItems] = useState<AppUser[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState<UserCreateRequest>({
    username: '', password: '', email: '', name: '', roles: ['USER'],
  });
  const [mail, setMail] = useState({ to: '', subject: '', text: '', isHtml: false });

  const reload = useCallback(async () => {
    setError(null);
    try {
      setItems(await userService.listAll());
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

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

  return (
    <div>
      <h1 className="page-title">Users</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}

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
              {ALL_ROLES.map((role) => (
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
        <ResourceTable
          columns={[
            { key: 'username', label: 'Username' },
            { key: 'email', label: 'Email' },
            { key: 'name', label: 'Name' },
            {
              key: 'roles', label: 'Roles',
              render: (r) => (r.roles ?? []).map((role) => <span key={role} className="badge">{role}</span>),
            },
            { key: 'lastLoginAt', label: 'Last login' },
          ]}
          rows={items}
          extraActions={(row) => (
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
