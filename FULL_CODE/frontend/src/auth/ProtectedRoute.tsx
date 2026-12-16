import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { resolveRoleConfig } from '../roles/roleRegistry';
import { AccessPendingPage } from './AccessPendingPage';

interface ProtectedRouteProps {
  requiredRole?: string;
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ requiredRole, children }) => {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  const roleConfig = resolveRoleConfig(user.role);
  if (!roleConfig) {
    return <AccessPendingPage />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return <Navigate to={roleConfig.defaultPath} replace />;
  }

  return <>{children}</>;
};
