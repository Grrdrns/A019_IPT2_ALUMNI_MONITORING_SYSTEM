import { useSearchParams } from 'react-router-dom';

/**
 * Hook to manage query parameters for list pages
 * @param {Object} defaultParams - Default query parameter values
 * @returns {[Object, Function]} - [params, updateParams]
 */
export const useQueryParams = (defaultParams = {}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  
  const params = {};
  Object.keys(defaultParams).forEach(key => {
    params[key] = searchParams.get(key) || defaultParams[key];
  });

  const updateParams = (updates) => {
    const newParams = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === undefined || value === '') {
        newParams.delete(key);
      } else {
        newParams.set(key, value);
      }
    });
    setSearchParams(newParams, { replace: true });
  };

  return [params, updateParams];
};

