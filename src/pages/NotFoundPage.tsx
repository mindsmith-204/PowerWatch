import { Link } from 'react-router-dom';
import { ArrowLeft, MapPinOff } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="not-found">
      <div className="card not-found-card">
        <span className="not-found-icon">
          <MapPinOff size={26} />
        </span>
        <span className="eyebrow">404 · Off the grid</span>
        <h1>This page could not be found</h1>
        <p>
          The page you are looking for does not exist in PowerWatch. Head back to the dashboard to
          continue monitoring your community.
        </p>
        <Link to="/" className="btn btn-primary">
          <ArrowLeft size={16} />
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
