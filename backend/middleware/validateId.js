const mongoose = require('mongoose');

/**
 * Middleware to validate MongoDB ObjectId in route parameters
 * @param {string} paramName - Name of the parameter to validate (default: 'id')
 */
const validateObjectId = (paramName = 'id') => {
  return (req, res, next) => {
    const id = req.params[paramName];
    
    if (!id) {
      return res.status(400).json({
        message: `${paramName} is required`,
        error: 'MISSING_ID'
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: `Invalid ${paramName} format`,
        error: 'INVALID_ID_FORMAT'
      });
    }

    next();
  };
};

module.exports = validateObjectId;

