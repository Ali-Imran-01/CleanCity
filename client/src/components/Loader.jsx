export default function Loader({ label = 'Loading…', inline = false }) {
  return (
    <div className={inline ? 'loader loader--inline' : 'loader'} role="status" aria-live="polite">
      <span className="loader__spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
