const router = require('./courseCoordinator');

// This file provides a more semantic alias for the Course Coordinator
// routes, exposing them under `/api/acc` while keeping the existing
// `/api/course-coordinator` mount for backwards compatibility.
//
// All route handlers, middleware, and business logic remain in
// `courseCoordinator.js`.

module.exports = router;


