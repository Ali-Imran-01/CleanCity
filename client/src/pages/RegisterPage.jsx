import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Field from '../components/Field';
import Alert from '../components/Alert';
import OtpForm from '../components/OtpForm';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { resendVerification } from '../services/authService';

export default function RegisterPage() {
  const { user, register, verifyEmail } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state && location.state.from;

  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState(null); // { challengeToken, email, message } once the server has emailed a code

  if (user) return <Navigate to={from || '/my-complaints'} replace />;

  const setField = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    const found = {};
    if (form.name.trim().length < 2) found.name = 'Please enter your name (at least 2 characters).';
    if (form.password.length < 8) found.password = 'Password must be at least 8 characters.';
    else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) found.password = 'Password must include a letter and a number.';
    if (form.confirm !== form.password) found.confirm = 'The two passwords do not match.';
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      const data = await register({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      if (data.requiresEmailVerification) {
        setChallenge({ challengeToken: data.challengeToken, email: data.email, message: data.message });
        return;
      }
      toast.success(`Welcome to CleanCity, ${data.user.name}.`);
      navigate(from || '/my-complaints', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (code) => {
    const data = await verifyEmail(challenge.challengeToken, code);
    toast.success(`Email verified. Welcome to CleanCity, ${data.user.name}.`);
    navigate(from || '/my-complaints', { replace: true });
  };

  if (challenge) {
    return (
      <div className="page container">
        <div className="surface surface--narrow auth-card">
          <p className="eyebrow">ALMOST DONE</p>
          <h1 className="page-title">Verify your email</h1>
          <OtpForm
            message={challenge.message}
            email={challenge.email}
            label="Email verification code"
            submitLabel="Verify and continue"
            onVerify={handleVerify}
            onResend={() => resendVerification({ challengeToken: challenge.challengeToken })}
            onBack={() => setChallenge(null)}
            backLabel="Use a different email"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="page container">
      <div className="surface surface--narrow auth-card">
        <p className="eyebrow">JOIN CLEANCITY</p>
        <h1 className="page-title">Create your account</h1>
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <Field label="Full name" htmlFor="reg-name" error={errors.name}>
            <input id="reg-name" className="input" autoComplete="name" maxLength={80} placeholder="Enter your name" value={form.name} onChange={setField('name')} />
          </Field>
          <Field label="Email address" htmlFor="reg-email">
            <input id="reg-email" className="input" type="email" autoComplete="email" required maxLength={254} placeholder="name@example.com" value={form.email} onChange={setField('email')} />
          </Field>
          <Field label="Password" htmlFor="reg-password" error={errors.password} hint="At least 8 characters, with a letter and a number.">
            <input id="reg-password" className="input" type="password" autoComplete="new-password" maxLength={72} value={form.password} onChange={setField('password')} />
          </Field>
          <Field label="Confirm password" htmlFor="reg-confirm" error={errors.confirm}>
            <input id="reg-confirm" className="input" type="password" autoComplete="new-password" maxLength={72} value={form.confirm} onChange={setField('confirm')} />
          </Field>
          <Alert>{error}</Alert>
          <button type="submit" className="button button--primary button--full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
          <p className="auth-card__switch">Already registered? <Link to="/login" state={location.state}>Login</Link></p>
        </form>
      </div>
    </div>
  );
}
