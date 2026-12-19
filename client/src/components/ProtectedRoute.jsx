import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Loader from './Loader';
import EmptyState from './EmptyState';

/** Redirects visitors to /login, and blocks signed-in users whose role is not in `roles`. */
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="page container"><Loader label="Checking your session…" /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="page container">
        <EmptyState title="Access denied" action={<Link className="button button--primary" to="/">Back to home</Link>}>
          Your account does not have permission to open this page.
        </EmptyState>
      </div>
    );
  }
  return children;
}
