import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Field from '../components/Field';
import Alert from '../components/Alert';
import OtpForm from '../components/OtpForm';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { resendAdminOtp, resendVerification } from '../services/authService';
import { getSetupStatus } from '../services/adminService';

const homeFor = (role) => (role === 'admin' || role === 'staff' ? '/admin' : '/my-complaints');

export default function LoginPage() {
  const { user, login, verifyOtp, verifyEmail } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state && location.state.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Set once the server asks for an emailed code: { kind: 'admin' | 'email', challengeToken, email, message }
  //   admin = administrator sign-in code, email = a citizen who has not verified their address yet
  const [challenge, setChallenge] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);

  // Tell the owner when no administrator exists yet.
  useEffect(() => {
    getSetupStatus().then((data) => setNeedsSetup(Boolean(data.needsSetup && data.setupConfigured))).catch(() => {});
  }, []);

  // Already signed in (or just finished signing in): leave this page.
  if (user) return <Navigate to={from || homeFor(user.role)} replace />;

  const handleCredentials = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await login(email, password);
      if (data.requiresOtp || data.requiresEmailVerification) {
        setChallenge({ kind: data.requiresOtp ? 'admin' : 'email', challengeToken: data.challengeToken, email: data.email, message: data.message });
      } else {
        toast.success(`Welcome back, ${data.user.name}.`);
        navigate(from || homeFor(data.user.role), { replace: true });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const isAdminCode = challenge && challenge.kind === 'admin';

  const handleVerify = async (code) => {
    const data = isAdminCode
      ? await verifyOtp(challenge.challengeToken, code)
      : await verifyEmail(challenge.challengeToken, code);
    toast.success(`Welcome back, ${data.user.name}.`);
    navigate(from || homeFor(data.user.role), { replace: true });
  };

  const handleResend = () => (isAdminCode
    ? resendAdminOtp({ challengeToken: challenge.challengeToken })
    : resendVerification({ challengeToken: challenge.challengeToken }));

  const backToPassword = () => {
    setChallenge(null);
    setError('');
  };

  return (
    <div className="page container">
      <div className="surface surface--narrow auth-card">
        <p className="eyebrow">WELCOME TO CLEANCITY</p>
        <h1 className="page-title">{challenge ? 'Check your email' : 'Login to your account'}</h1>

        {needsSetup && !challenge && (
          <Alert type="info">No administrator exists yet. <Link to="/admin/setup">Set up the administrator account →</Link></Alert>
        )}

        {!challenge ? (
          <form className="auth-form" onSubmit={handleCredentials}>
            <Field label="Email address" htmlFor="login-email">
              <input id="login-email" className="input" type="email" autoComplete="email" required maxLength={254} placeholder="name@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />
            </Field>
            <Field label="Password" htmlFor="login-password">
              <input id="login-password" className="input" type="password" autoComplete="current-password" required maxLength={200} placeholder="Your password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </Field>
            <p className="auth-card__forgot"><Link to="/forgot-password">Forgot your password?</Link></p>
            <Alert>{error}</Alert>
            <button type="submit" className="button button--primary button--full" disabled={busy}>{busy ? 'Please wait…' : 'Login'}</button>
            <p className="auth-card__switch">New to CleanCity? <Link to="/register" state={location.state}>Create an account</Link></p>
          </form>
        ) : (
          <OtpForm
            message={challenge.message}
            email={challenge.email}
            label={isAdminCode ? 'Administrator email code' : 'Email verification code'}
            submitLabel="Verify and login"
            onVerify={handleVerify}
            onResend={handleResend}
            onBack={backToPassword}
            backLabel="Use a different account"
          />
        )}
      </div>
    </div>
  );
}
