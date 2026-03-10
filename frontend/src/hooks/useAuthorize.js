import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export const useAuthorize = (allowedRoles) => {
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user'));

    if (!token || !user) {
      navigate('/');
      return;
    }

    // Check if user has any of the required roles
    const hasRequiredRole = user.roles.some(role => allowedRoles.includes(role));
    if (!hasRequiredRole) {
      navigate('/unauthorized');
    }
  }, [allowedRoles, navigate]);
};