import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { authService } from '../services/auth.service';
import { isRestrictedToken } from '../services/tokenClaims';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';
import Field from '../components/Field';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await authService.login({ username, password });
      if (!response.token) {
        setError('Login did not return a token.');
        return;
      }
      login(username, response.token);
      // Phiên hạn chế (phải đổi mật khẩu lần đầu) chỉ vào được /profile phía backend;
      // tính trực tiếp từ token vừa nhận vì state context cập nhật bất đồng bộ.
      navigate(isRestrictedToken(response.token) ? '/profile' : '/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={onSubmit}>
        <h1>Blue Moon</h1>
        <p>Apartment management — sign in</p>
        {error && <div className="error-box">{error}</div>}
        <Field label="Username">
          <input value={username} onChange={(e) => setUsername(e.target.value)} required />
        </Field>
        <Field label="Password">
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <button className="btn" type="submit" disabled={busy}>Sign in</button>
        <div className="links">
          <Link to="/register">Create account</Link>
          <Link to="/forgot-password">Forgot password</Link>
        </div>
      </form>
    </div>
  );
}
