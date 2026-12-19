import { useEffect, useState } from 'react';
import Field from './Field';
import Alert from './Alert';
import { useToast } from '../context/ToastContext';

/**
 * The "enter the 6-digit code we emailed you" step, shared by registration (email verification)
 * and the administrator login. The parent decides what verifying and resending actually do.
 *   onVerify(code)  -> Promise, throw an Error to show its message
 *   onResend()      -> Promise resolving { message }
 *   children        -> extra inputs shown under the code field (e.g. the new password when resetting)
 */
export default function OtpForm({ message, email, label, hint = 'The code expires in 10 minutes.', submitLabel = 'Verify', onVerify, onResend, onBack, backLabel, children }) {
  const toast = useToast();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(60); // a code was just emailed

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onVerify(code.trim());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setError('');
    try {
      const data = await onResend();
      toast.success(data.message);
      setCooldown(60);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <p>{message} <strong>{email}</strong></p>
      <Field label={label} htmlFor="otp-code" hint={hint}>
        <input id="otp-code" className="input input--code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" autoFocus required placeholder="6-digit code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} />
      </Field>
      {children}
      <Alert>{error}</Alert>
      <button type="submit" className="button button--primary button--full" disabled={busy || code.length !== 6}>{busy ? 'Verifying…' : submitLabel}</button>
      <div className="auth-card__row">
        <button type="button" className="link-button" onClick={handleResend} disabled={cooldown > 0}>
          {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
        </button>
        <button type="button" className="link-button" onClick={onBack}>{backLabel}</button>
      </div>
    </form>
  );
}
