import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  // Close the mobile menu after every navigation.
  useEffect(() => { setOpen(false); }, [location.pathname]);

  const links = [
    { to: '/', label: 'Home', end: true },
    { to: '/report', label: 'Report an Issue' },
    { to: '/track', label: 'Track Complaint' },
    { to: '/map', label: 'Map' }
  ];
  if (user && user.role === 'citizen') links.push({ to: '/my-complaints', label: 'My Complaints' });
  if (user && (user.role === 'staff' || user.role === 'admin')) links.push({ to: '/admin', label: 'Dashboard' });

  const handleLogout = () => {
    logout();
    toast.info('You have been logged out.');
    navigate('/');
  };

  return (
    <header className="site-header">
      <div className="site-header__inner container">
        <Link className="brand" to="/" aria-label="CleanCity home">
          <span className="brand__icon">C</span>
          <span>Clean<span className="brand__accent">City</span></span>
        </Link>

        <button
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="primary-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((value) => !value)}
        >
          <span /><span /><span />
        </button>

        <div id="primary-nav" className={open ? 'site-header__menu is-open' : 'site-header__menu'}>
          <nav className="main-nav" aria-label="Main navigation">
            {links.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => (isActive ? 'main-nav__link is-active' : 'main-nav__link')}>
                {link.label}
              </NavLink>
            ))}
          </nav>
          <div className="header-actions">
            {user ? (
              <>
                <span className="header-actions__user" title={user.email}>{user.name} · {user.role}</span>
                <button type="button" className="button button--outline button--small" onClick={handleLogout}>Logout</button>
              </>
            ) : (
              <>
                <Link className="button button--outline button--small" to="/login">Login</Link>
                <Link className="button button--primary button--small" to="/register">Create account</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
