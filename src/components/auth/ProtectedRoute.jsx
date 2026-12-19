import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { AccessDenied } from './AccessDenied';

export function ProtectedRoute({ allowedRoles = [], children }) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  const userRoles =
    Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [user.role];

  if (
    allowedRoles.length > 0 &&
    !allowedRoles.some((allowedRole) => userRoles.includes(allowedRole))
  ) {
    return <AccessDenied requiredRoles={allowedRoles} />;
  }

  return children;
}
