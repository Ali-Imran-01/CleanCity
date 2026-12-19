/** Read-only when `onChange` is not provided; otherwise a 1-5 star input. */
export default function StarRating({ value = 0, onChange, label = 'Rating' }) {
  const stars = [1, 2, 3, 4, 5];
  if (!onChange) {
    return <span className="stars" role="img" aria-label={`${value} out of 5 stars`}>{stars.map((n) => (n <= value ? '★' : '☆')).join('')}</span>;
  }
  return (
    <div className="stars stars--input" role="radiogroup" aria-label={label}>
      {stars.map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={n === value}
          aria-label={`${n} star${n === 1 ? '' : 's'}`}
          className={n <= value ? 'stars__star is-on' : 'stars__star'}
          onClick={() => onChange(n)}
        >
          {n <= value ? '★' : '☆'}
        </button>
      ))}
    </div>
  );
}
