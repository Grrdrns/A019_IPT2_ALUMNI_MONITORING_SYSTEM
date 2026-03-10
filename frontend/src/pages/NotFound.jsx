import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import './NotFound.css';

const NotFound = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const handleGoHome = () => {
    // Try to determine the appropriate home route based on the attempted path
    if (location.pathname.startsWith('/aru/')) {
      navigate('/aru/dashboard');
    } else if (location.pathname.startsWith('/course-coordinator/')) {
      navigate('/course-coordinator/dashboard');
    } else if (location.pathname.startsWith('/alumni/')) {
      navigate('/alumni/dashboard');
    } else {
      navigate('/dashboard');
    }
  };

  return (
    <div className="not-found-container">
      <div className="not-found-content">
        <h1 className="not-found-title">404</h1>
        <h2 className="not-found-subtitle">Page Not Found</h2>
        <p className="not-found-message">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <p className="not-found-path">
          <code>{location.pathname}</code>
        </p>
        <div className="not-found-actions">
          <button
            className="primary-button"
            onClick={() => navigate(-1)}
          >
            Go Back
          </button>
          <button
            className="secondary-button"
            onClick={handleGoHome}
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};

export default NotFound;

