import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './AccessDenied.css';

export function AccessDenied({ requiredRoles = [] }) {
  const { user, getAuthorizedDashboard, logout } = useAuth();
  const navigate = useNavigate();
  const homePath = user ? getAuthorizedDashboard(user.role) : '/login';

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <main id="main-content" className="access-denied">
      <section className="access-denied__card" role="alert" aria-labelledby="access-denied-title">
        <div className="access-denied__icon" aria-hidden="true">
          <ShieldAlert size={28} />
        </div>

        <div className="access-denied__eyebrow">Restricted Institutional Route</div>
        <h1 id="access-denied-title" className="access-denied__title">
          Access Denied
        </h1>
        <p className="access-denied__message">
          Your current institutional role does not have permission to open this dashboard route.
        </p>

        {user && (
          <div className="access-denied__meta">
            <div>
              <strong>Signed in as:</strong> {user.name} ({user.role})
            </div>
            {requiredRoles.length > 0 && (
              <div>
                <strong>Required Role:</strong> {requiredRoles.join(' or ')}
              </div>
            )}
          </div>
        )}

        <div className="access-denied__actions">
          <Link to={homePath} className="access-denied__primary">
            <ArrowLeft size={16} aria-hidden="true" />
            Go to {user?.role || 'Authorized'} Dashboard
          </Link>

          <button type="button" className="access-denied__secondary" onClick={handleLogout}>
            <LogOut size={16} aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </section>
    </main>
  );
}
