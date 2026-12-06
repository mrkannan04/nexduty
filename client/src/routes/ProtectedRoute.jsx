import { Navigate, Outlet } from "react-router";
import { useSelector } from "react-redux";
import {
  selectIsAuthenticated,
  selectCurrentUser,
  selectActiveRole,
  selectRoles,
} from "../redux/slices/authSlice.js";

/**
 * ProtectedRoute — redirects to login if not authenticated
 */
export function ProtectedRoute({ children, allowBanned = false }) {
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const user = useSelector(selectCurrentUser);
  if (!isAuthenticated) {
    return <Navigate to="/auth/login" replace />;
  }
  if (user?.isBanned && !allowBanned) {
    return <Navigate to="/account-suspended" replace />;
  }
  return children || <Outlet />;
}

/**
 * RoleRoute — checks if the user's ACTIVE ROLE is in the allowed list.
 * Also checks roles array for dual-role support.
 */
export function RoleRoute({ allowedRoles, children }) {
  const user = useSelector(selectCurrentUser);
  const activeRole = useSelector(selectActiveRole);
  const roles = useSelector(selectRoles);

  if (user?.isBanned) {
    return <Navigate to="/account-suspended" replace />;
  }

  // Check activeRole first, then fallback to roles array, then user.role
  const currentRole = activeRole || (roles && roles[0]) || user?.role;

  if (!user || !allowedRoles.includes(currentRole)) {
    // If user has the role but it's not active, redirect to switch
    const hasRoleButNotActive = roles && allowedRoles.some((r) => roles.includes(r));
    if (hasRoleButNotActive) {
      if (currentRole === "ready2work") return <Navigate to="/worker/settings" replace />;
      if (currentRole === "give2work") return <Navigate to="/employer/settings" replace />;
      return <Navigate to="/auth/role-select" replace />;
    }
    return <Navigate to="/" replace />;
  }
  return children || <Outlet />;
}

/**
 * GuestRoute — redirects authenticated users to their dashboard
 */
export function GuestRoute({ children }) {
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const user = useSelector(selectCurrentUser);
  const activeRole = useSelector(selectActiveRole);
  const roles = useSelector(selectRoles);

  if (isAuthenticated && user) {
    if (user.isBanned) return <Navigate to="/account-suspended" replace />;
    const role = activeRole || (roles && roles[0]) || user?.role;
    if (role === "ready2work") return <Navigate to="/worker/dashboard" replace />;
    if (role === "give2work") return <Navigate to="/employer/dashboard" replace />;
    if (role === "admin") return <Navigate to="/admin/dashboard" replace />;
    // Has account but no role yet
    return <Navigate to="/auth/role-select" replace />;
  }

  return children || <Outlet />;
}
