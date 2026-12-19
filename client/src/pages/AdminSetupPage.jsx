import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Field from '../components/Field';
import Alert from '../components/Alert';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getSetupStatus, requestSetup, verifySetup } from '../services/adminService';

/** One-time page that creates the administrator account (only available while no administrator exists). */
export default function AdminSetupPage() {
  const { startSession } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState('');
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ setupKey: '', name: '', email: '', code: '', password: '', confirm: '' });
  const [challenge, setChallenge] = useState(null); // { challengeToken, email, message, otpRequired }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSetupStatus().then(setStatus).catch((err) => setStatusError(err.message));
  }, []);

  const setField = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  if (statusError) return <div className="page container"><Alert>{statusError}</Alert></div>;
  if (!status) return <div className="page container"><Loader label="Checking setup status…" /></div>;

  if (!status.needsSetup) {
    return (
      <div className="page container">
        <EmptyState title="Setup is already complete" action={<Link className="button button--primary" to="/login">Go to login</Link>}>
          An administrator account already exists, so this page is disabled.
        </EmptyState>
      </div>
    );
  }

  if (!status.setupConfigured) {
    return (
      <div className="page container">
        <div className="surface surface--narrow">
          <p className="eyebrow">ADMINISTRATOR SETUP</p>
          <h1 className="page-title">Setup key required</h1>
          <p>To protect a new installation, the administrator can only be created with a secret setup key that you choose.</p>
          <ol className="plain-steps">
            <li>Open the <code>.env</code> file in the project folder.</li>
            <li>Add a line: <code>ADMIN_SETUP_KEY=a-long-secret-you-choose</code> (12+ characters).</li>
            <li>Restart the server and reload this page.</li>
          </ol>
        </div>
      </div>
    );
  }

  const handleRequest = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await requestSetup({ setupKey: form.setupKey, name: form.name, email: form.email });
      setChallenge(data);
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (event) => {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const data = await verifySetup({ challengeToken: challenge.challengeToken, code: form.code.trim(), password: form.password });
      startSession(data.token, data.user);
      toast.success('Administrator account created. Welcome!');
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const otpRequired = Boolean(challenge && challenge.otpRequired);

  return (
    <div className="page container">
      <div className="surface surface--narrow auth-card">
        <p className="eyebrow">ADMINISTRATOR SETUP · STEP {step} OF 2</p>
        <h1 className="page-title">{step === 1 ? 'Create the administrator' : 'Finish setup'}</h1>

        {step === 1 ? (
          <form className="auth-form" onSubmit={handleRequest}>
            <Field label="Setup key" htmlFor="setup-key" hint="The ADMIN_SETUP_KEY value from your .env file.">
              <input id="setup-key" className="input" type="password" required autoComplete="off" value={form.setupKey} onChange={setField('setupKey')} />
            </Field>
            <Field label="Administrator name" htmlFor="setup-name">
              <input id="setup-name" className="input" required minLength={2} maxLength={80} value={form.name} onChange={setField('name')} />
            </Field>
            <Field label="Administrator email" htmlFor="setup-email">
              <input id="setup-email" className="input" type="email" required maxLength={254} value={form.email} onChange={setField('email')} />
            </Field>
            <Alert>{error}</Alert>
            <button type="submit" className="button button--primary button--full" disabled={busy}>{busy ? 'Please wait…' : 'Continue'}</button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={handleVerify}>
            <Alert type="info">{challenge.message}{otpRequired ? ` (${challenge.email})` : ''}</Alert>
            {otpRequired && (
              <Field label="6-digit email code" htmlFor="setup-code" hint="The code expires in 10 minutes.">
                <input id="setup-code" className="input input--code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="one-time-code" value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value.replace(/\D/g, '') }))} />
              </Field>
            )}
            <Field label="Choose a password" htmlFor="setup-password" hint="8+ characters with a letter and a number. Use a unique password.">
              <input id="setup-password" className="input" type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={form.password} onChange={setField('password')} />
            </Field>
            <Field label="Confirm password" htmlFor="setup-confirm">
              <input id="setup-confirm" className="input" type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={form.confirm} onChange={setField('confirm')} />
            </Field>
            <Alert>{error}</Alert>
            <button type="submit" className="button button--primary button--full" disabled={busy}>{busy ? 'Creating…' : 'Create administrator'}</button>
            <button type="button" className="link-button" onClick={() => { setStep(1); setError(''); }}>← Start over</button>
          </form>
        )}
      </div>
    </div>
  );
}
