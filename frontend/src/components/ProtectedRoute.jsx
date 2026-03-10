import { Navigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import useAuth from '../hooks/useAuth';
import AuthService from '../services/AuthService';

const ProtectedRoute = ({ children, allowedRoles = [] }) => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();
  const [sessionRefreshed, setSessionRefreshed] = useState(false);

  useEffect(() => {
    // Refresh session on mount to get latest role
    if (isAuthenticated && !sessionRefreshed) {
      AuthService.refreshSession().then(() => {
        setSessionRefreshed(true);
      });
    }
  }, [isAuthenticated, sessionRefreshed]);

  // Listen for session refresh events
  // Note: The useAuth hook already handles session refresh events and updates state
  // We only need to reload if the role actually changed (which affects routing)
  useEffect(() => {
    const handleSessionRefresh = (event) => {
      const newUser = event.detail?.user;
      if (newUser && user) {
        // Only reload if role actually changed (affects route access)
        const currentRole = user.role;
        const newRole = newUser.role;
        
        // Map roles for comparison
        const roleMap = {
          'admin': 'aru',
          'course-coordinator': 'acc',
          'moderator': 'aru'
        };
        const normalizedCurrentRole = roleMap[currentRole] || currentRole;
        const normalizedNewRole = roleMap[newRole] || newRole;
        
        // Only reload if normalized role changed
        if (normalizedCurrentRole !== normalizedNewRole) {
          console.log('Role changed, reloading to apply new permissions:', {
            from: currentRole,
            to: newRole
          });
          window.location.reload();
        }
        // Otherwise, let useAuth handle the state update without reload
      }
    };

    window.addEventListener('userSessionRefreshed', handleSessionRefresh);
    return () => {
      window.removeEventListener('userSessionRefreshed', handleSessionRefresh);
    };
  }, [user?.role]); // Only depend on user role to avoid unnecessary re-subscriptions

  if (isLoading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>Verifying authentication...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  // Check if user still exists and is active
  if (!user) {
    return <Navigate to="/login" state={{
      message: 'Your session has expired. Please log in again.',
      type: 'error'
    }} replace />;
  }

  // Check role-based access if allowedRoles is specified
  if (allowedRoles.length > 0 && user) {
    // Map old roles to new roles for backward compatibility
    const roleMap = {
      'admin': 'aru',
      'course-coordinator': 'acc',
      'moderator': 'aru'
    };
    
    const normalizedUserRole = roleMap[user.role] || user.role;
    const userRoles = user.roles || [];
    
    const hasAccess = allowedRoles.some(role => {
      const normalizedRole = roleMap[role] || role;
      // Check multiple conditions for access
      return (
        user.role === role ||                           // Direct match
        normalizedUserRole === role ||                  // Normalized user role matches
        normalizedUserRole === normalizedRole ||        // Both normalized match
        userRoles.includes(role) ||                    // Role in roles array
        userRoles.includes(normalizedRole) ||          // Normalized role in roles array
        (role === 'aru' && (user.role === 'admin' || userRoles.includes('admin'))) || // Admin → ARU
        (role === 'acc' && (user.role === 'course-coordinator' || userRoles.includes('course-coordinator'))) // CC → ACC
      );
    });

    if (!hasAccess) {
      console.log('Access denied - Role check failed:', {
        userRole: user.role,
        normalizedUserRole,
        userRoles,
        allowedRoles
      });
      return <Navigate to="/unauthorized" replace />;
    }
  }

  return children;
};

export default ProtectedRoute;