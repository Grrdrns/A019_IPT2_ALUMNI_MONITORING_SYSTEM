/**
 * Validates if a string is a valid MongoDB ObjectId
 * @param {string} id - The ID to validate
 * @returns {boolean} - True if valid MongoDB ObjectId format
 */
export const isValidObjectId = (id) => {
  if (!id || typeof id !== 'string') {
    return false;
  }
  
  // MongoDB ObjectId is 24 hex characters
  const objectIdRegex = /^[0-9a-fA-F]{24}$/;
  return objectIdRegex.test(id);
};

/**
 * Validates and sanitizes an ID from URL parameters
 * @param {string} id - The ID from URL params
 * @returns {{ isValid: boolean, id: string | null, error: string | null }}
 */
export const validateAndSanitizeId = (id) => {
  if (!id) {
    return {
      isValid: false,
      id: null,
      error: 'ID is required'
    };
  }

  const trimmedId = id.trim();
  
  if (!isValidObjectId(trimmedId)) {
    return {
      isValid: false,
      id: null,
      error: 'Invalid ID format'
    };
  }

  return {
    isValid: true,
    id: trimmedId,
    error: null
  };
};

/**
 * Validates multiple IDs at once
 * @param {Object} ids - Object with id names as keys and values as IDs
 * @returns {{ isValid: boolean, errors: Object, sanitized: Object }}
 */
export const validateMultipleIds = (ids) => {
  const errors = {};
  const sanitized = {};
  let allValid = true;

  Object.entries(ids).forEach(([key, value]) => {
    const validation = validateAndSanitizeId(value);
    if (!validation.isValid) {
      allValid = false;
      errors[key] = validation.error;
    } else {
      sanitized[key] = validation.id;
    }
  });

  return {
    isValid: allValid,
    errors,
    sanitized
  };
};

