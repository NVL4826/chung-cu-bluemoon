import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { authService } from '../services/auth.service';
import { errorMessage } from '../services/api';
import Field from '../components/Field';

export default function ForgotResetPage() {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function sendCode(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      const response = await authService.forgotPassword(email, username);
      setSuccess(response.message);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function reset(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      const response = await authService.resetPassword(username, code, newPassword);
      setSuccess(response.message);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1>Reset password</h1>
        {error && <div className="error-box">{error}</div>}
        {success && <div className="success-box">{success}</div>}
        <form onSubmit={sendCode} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Field label="Username">
            <input value={username} onChange={(e) => setUsername(e.target.value)} required />
          </Field>
          <Field label="Email">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <button className="btn" type="submit">Send reset code</button>
        </form>
        <form onSubmit={reset} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Field label="Reset code">
            <input value={code} onChange={(e) => setCode(e.target.value)} required />
          </Field>
          <Field label="New password">
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
          </Field>
          <button className="btn" type="submit">Reset password</button>
        </form>
        <div className="links"><Link to="/login">Back to sign in</Link></div>
      </div>
    </div>
  );
}
