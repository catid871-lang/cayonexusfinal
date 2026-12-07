import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import type { UserRole } from '../types/domain';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles,
  children,
}) => {
  const { session, profile, loading } = useAuth();
  const location = useLocation();

  if (loading && (!session || !profile)) {
    return (
      <div className="min-h-screen bg-[#F8F7FA] flex items-center justify-center p-6">
        <div className="rounded-xl border border-[#E6E3EE] bg-white px-6 py-5 text-sm text-[#5A5766]">
          Chargement de la session...
        </div>
      </div>
    );
  }

  if (!session || !profile) {
    return <Navigate to="/connexion" state={{ from: location }} replace />;
  }

  if (profile.status === 'disabled') {
    return <Navigate to="/compte-desactive" replace />;
  }

  if (!allowedRoles.includes(profile.role as UserRole)) {
    return <Navigate to="/acces-refuse" replace />;
  }

  return <>{children}</>;
};
