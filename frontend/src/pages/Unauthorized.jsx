import React from 'react';
import { useNavigate } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import './Unauthorized.css';

const Unauthorized = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const getDashboardPath = () => {
    if (!user) return '/login';
    
    const roleMap = {
      'admin': 'aru',
      'course-coordinator': 'acc',
      'moderator': 'aru'
    };
    const normalizedRole = roleMap[user.role] || user.role;
    
    if (normalizedRole === 'aru' || user.role === 'aru' || user.role === 'admin') {
      return '/aru/dashboard';
    } else if (normalizedRole === 'acc' || user.role === 'course-coordinator') {
      return '/course-coordinator/dashboard';
    } else {
      return '/alumni/dashboard';
    }
  };

  return (
    <div className="unauthorized-container">
      <div className="unauthorized-content">
        <h1>Access Denied</h1>
        <p>You don't have permission to access this page.</p>
        <div className="unauthorized-actions">
          <button
            className="primary-button"
            onClick={() => navigate(-1)}
          >
            Go Back
          </button>
          <button
            className="secondary-button"
            onClick={() => navigate(getDashboardPath())}
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};

export default Unauthorized;