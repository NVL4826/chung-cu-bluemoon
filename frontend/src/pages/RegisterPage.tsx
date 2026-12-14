import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { authService } from '../services/auth.service';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';
import Field from '../components/Field';

export default function RegisterPage() {
  const [form, setForm] = useState({ username: '', password: '', email: '', name: '', phoneNumber: '', birthYear: '', apartmentNumber: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await authService.register({
        username: form.username,
        password: form.password,
        email: form.email,
        name: form.name,
        phoneNumber: form.phoneNumber,
        birthYear: Number(form.birthYear),
        apartmentNumber: form.apartmentNumber,
      });
      if (response.token) {
        login(form.username, response.token);
        navigate('/dashboard');
      } else {
        navigate('/login');
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={onSubmit}>
        <h1>Create account</h1>
        {error && <div className="error-box">{error}</div>}
        <Field label="Username">
          <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
        </Field>
        <Field label="Password">
          <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        </Field>
        <Field label="Email">
          <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        </Field>
        <Field label="Full name">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </Field>
        <Field label="Phone number">
          <input value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} required />
        </Field>
        <Field label="Birth year">
          <input type="number" min="1900" value={form.birthYear} onChange={(e) => setForm({ ...form, birthYear: e.target.value })} required />
        </Field>
        <Field label="Apartment number">
          <input value={form.apartmentNumber} onChange={(e) => setForm({ ...form, apartmentNumber: e.target.value })} required />
        </Field>
        <button className="btn" type="submit" disabled={busy}>Register</button>
        <div className="links">
          <span>Already registered?</span>
          <Link to="/login">Sign in</Link>
        </div>
      </form>
    </div>
  );
}
