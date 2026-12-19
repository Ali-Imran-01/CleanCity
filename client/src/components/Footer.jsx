import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <Link className="brand brand--footer" to="/" aria-label="CleanCity home">
          <span className="brand__icon">C</span>
          <span>Clean<span className="brand__accent">City</span></span>
        </Link>
        <p>Working together for cleaner streets and healthier communities.</p>
        <span>© {new Date().getFullYear()} CleanCity</span>
      </div>
    </footer>
  );
}
