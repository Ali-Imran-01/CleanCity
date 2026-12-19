import { Link } from 'react-router-dom';
import EmptyState from '../components/EmptyState';

export default function NotFoundPage() {
  return (
    <div className="page container">
      <EmptyState title="Page not found" action={<Link className="button button--primary" to="/">Return to CleanCity</Link>}>
        The page you are looking for does not exist or has moved.
      </EmptyState>
    </div>
  );
}
