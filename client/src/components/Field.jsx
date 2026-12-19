/** Label + control + hint/error. The control is passed as children and should use the same `id`. */
export default function Field({ label, htmlFor, hint, error, optional = false, full = false, children }) {
  return (
    <div className={`field${full ? ' field--full' : ''}${error ? ' field--invalid' : ''}`}>
      <label className="field__label" htmlFor={htmlFor}>
        {label}
        {optional && <span className="field__optional"> (optional)</span>}
      </label>
      {children}
      {hint && !error && <small className="field__hint">{hint}</small>}
      {error && <small className="field__error" role="alert">{error}</small>}
    </div>
  );
}
