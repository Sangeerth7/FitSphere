import { Navigate, Outlet } from "react-router-dom";
import { getRole, homeForRole, isAuthenticated } from "../utils/auth";

function RoleGate({ role }) {
  if (!isAuthenticated()) return <Navigate to="/login" replace />;
  if (getRole() !== role) return <Navigate to={homeForRole()} replace />;
  return <Outlet />;
}

export function ProtectedRoute() {
  return isAuthenticated() ? <Outlet /> : <Navigate to="/login" replace />;
}

export function AdminRoute() {
  return <RoleGate role="admin" />;
}

export function TrainerRoute() {
  return <RoleGate role="trainer" />;
}

export function MemberRoute() {
  return <RoleGate role="member" />;
}

export function FallbackRedirect() {
  if (!isAuthenticated()) return <Navigate to="/login" replace />;
  return <Navigate to={homeForRole()} replace />;
}
