import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { validateAndSanitizeId } from '../utils/idValidator';
import NotFound from '../pages/NotFound';

/**
 * Wrapper component that validates ID parameters before rendering the child component
 * @param {React.Component} Component - The component to render if ID is valid
 * @param {string} idParamName - Name of the ID parameter (default: 'id')
 * @param {Object} props - Additional props to pass to the component
 */
const ValidatedIdRoute = ({ 
  Component, 
  idParamName = 'id',
  ...props 
}) => {
  const params = useParams();
  const [isValidating, setIsValidating] = useState(true);
  const [isValid, setIsValid] = useState(false);
  const [sanitizedParams, setSanitizedParams] = useState({});

  useEffect(() => {
    const id = params[idParamName];
    const validation = validateAndSanitizeId(id);

    setIsValidating(false);
    setIsValid(validation.isValid);

    if (validation.isValid) {
      // Create sanitized params object with validated ID
      setSanitizedParams({
        ...params,
        [idParamName]: validation.id
      });
    } else {
      console.warn(`Invalid ${idParamName}:`, id);
    }
  }, [params, idParamName]);

  if (isValidating) {
    return (
      <div className="loading-container" style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '50vh',
        gap: '20px'
      }}>
        <div className="loading-spinner" style={{
          width: '40px',
          height: '40px',
          border: '4px solid #f3f3f3',
          borderTop: '4px solid #667eea',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite'
        }}></div>
        <p style={{ color: '#718096' }}>Validating route...</p>
        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  if (!isValid) {
    return <NotFound />;
  }

  // Pass the sanitized params to the component
  return <Component {...props} {...sanitizedParams} />;
};

export default ValidatedIdRoute;

