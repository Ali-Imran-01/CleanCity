import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import Field from '../components/Field';
import Alert from '../components/Alert';
import OtpForm from '../components/OtpForm';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { forgotPassword, resetPassword } from '../services/authService';

/** Same rules as the server (and the registration form). Returns an error message or ''. */
function passwordProblem(password, confirm) {
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Password must include a letter and a number.';
  if (password !== confirm) return 'The two passwords do not match.';
  return '';
}

/**
 * Step 1: enter your email -> we email a 6-digit code to that address.
 * Step 2: enter the code and a new password -> back to the login page.
 */
export default function ForgotPasswordPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState(null); // { challengeToken, email (masked), message } once step 1 is done
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  if (user) return <Navigate to="/" replace />;

  const handleEmail = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await forgotPassword({ email: email.trim() });
      setChallenge({ challengeToken: data.challengeToken, email: data.email, message: data.message });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (code) => {
    const problem = passwordProblem(password, confirm);
    if (problem) throw new Error(problem);
    const data = await resetPassword({ challengeToken: challenge.challengeToken, code, password });
    toast.success(data.message);
    navigate('/login', { replace: true });
  };

  const handleResend = async () => {
    const data = await forgotPassword({ email: email.trim() });
    setChallenge((current) => ({ ...current, challengeToken: data.challengeToken })); // fresh session for the new code
    return data;
  };

  const backToEmail = () => {
    setChallenge(null);
    setPassword('');
    setConfirm('');
    setError('');
  };

  return (
    <div className="page container">
      <div className="surface surface--narrow auth-card">
        <p className="eyebrow">ACCOUNT HELP</p>
        <h1 className="page-title">{challenge ? 'Choose a new password' : 'Forgot your password?'}</h1>

        {!challenge ? (
          <form className="auth-form" onSubmit={handleEmail}>
            <p>Enter the email address of your account. We will email a 6-digit code to it.</p>
            <Field label="Email address" htmlFor="forgot-email">
              <input id="forgot-email" className="input" type="email" autoComplete="email" autoFocus required maxLength={254} placeholder="name@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />
            </Field>
            <Alert>{error}</Alert>
            <button type="submit" className="button button--primary button--full" disabled={busy}>{busy ? 'Sending…' : 'Send reset code'}</button>
            <p className="auth-card__switch">Remembered it? <Link to="/login">Back to login</Link></p>
          </form>
        ) : (
          <OtpForm
            message={challenge.message}
            email={challenge.email}
            label="Password reset code"
            submitLabel="Change password"
            onVerify={handleReset}
            onResend={handleResend}
            onBack={backToEmail}
            backLabel="Use a different email"
          >
            <Field label="New password" htmlFor="reset-password" hint="At least 8 characters, with a letter and a number.">
              <input id="reset-password" className="input" type="password" autoComplete="new-password" maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} />
            </Field>
            <Field label="Confirm new password" htmlFor="reset-confirm">
              <input id="reset-confirm" className="input" type="password" autoComplete="new-password" maxLength={72} value={confirm} onChange={(event) => setConfirm(event.target.value)} />
            </Field>
          </OtpForm>
        )}
      </div>
    </div>
  );
}
