import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { resolveRoleConfig } from '../roles/roleRegistry';
import { LoginPage } from '../auth/LoginPage';
import { AccessPendingPage } from '../auth/AccessPendingPage';
import { ProtectedRoute } from '../auth/ProtectedRoute';
import { AshaRoutes } from '../roles/asha/AshaRoutes';

const RootRedirect: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }
  const roleConfig = resolveRoleConfig(user.role);
  return <Navigate to={roleConfig ? roleConfig.defaultPath : '/access-pending'} replace />;
};

export const AppRouter: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const roleConfig = resolveRoleConfig(user?.role);

  return (
    <Routes>
      <Route
        path="/login"
        element={
          isAuthenticated ? (
            <Navigate to={roleConfig ? roleConfig.defaultPath : '/access-pending'} replace />
          ) : (
            <LoginPage />
          )
        }
      />
      <Route
        path="/access-pending"
        element={
          isAuthenticated ? <AccessPendingPage /> : <Navigate to="/login" replace />
        }
      />
      <Route
        path="/asha/*"
        element={
          <ProtectedRoute requiredRole="ASHA_WORKER">
            <AshaRoutes />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<RootRedirect />} />
    </Routes>
  );
};
