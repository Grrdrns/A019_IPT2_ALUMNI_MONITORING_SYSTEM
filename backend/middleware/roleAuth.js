// This file is kept for backward compatibility
// All new code should use the authorize function from middleware/auth.js
// which fetches fresh user data and supports role mapping

const { authorize } = require('./auth');

// Re-export for backward compatibility
module.exports = { authorize };