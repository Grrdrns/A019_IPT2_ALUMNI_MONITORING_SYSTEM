const express = require('express');
const { body, validationResult } = require('express-validator');

// ARU router
//  - Reuses the existing `admin` and `userManagement` routers which already
//    implement ARU dashboards, analytics, alumni records, and user management.
//  - Mounted under `/api/aru` to match the API plan, while the original
//    mounts (`/api/admin`, `/api/user-management`) are kept for compatibility.

const adminRouter = require('./admin');
const userManagementRouter = require('./userManagement');
const User = require('../models/User');
const { auth, authorize, requirePermission } = require('../middleware/auth');

const router = express.Router();

// ===== ARU profile (plan: /api/aru/profile) =====

// Get ARU profile
router.get('/profile', auth, authorize(['aru']), async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      success: true,
      profile: {
        email: user.email,
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        middleInitial: user.middleInitial || '',
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    console.error('get ARU profile (aru router) error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Update ARU profile
router.put('/profile', [
  auth,
  requirePermission('update', 'profile', 'own'),
  body('firstName').optional().trim().notEmpty().withMessage('First name cannot be empty'),
  body('lastName').optional().trim().notEmpty().withMessage('Last name cannot be empty'),
  body('middleInitial').optional().trim().isLength({ max: 1 }).withMessage('Middle initial must be a single character'),
  body('email').optional().isEmail().normalizeEmail().withMessage('Please provide a valid email address'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { firstName, lastName, middleInitial, email } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Update fields if provided
    if (firstName !== undefined) {
      user.firstName = firstName.trim();
    }
    if (lastName !== undefined) {
      user.lastName = lastName.trim();
    }
    if (middleInitial !== undefined) {
      user.middleInitial = middleInitial ? middleInitial.trim().toUpperCase() : null;
    }
    if (email !== undefined && email !== user.email) {
      // Check if email is already taken
      const existingUser = await User.findOne({ email });
      if (existingUser && existingUser._id.toString() !== req.user._id.toString()) {
        return res.status(400).json({ message: 'Email is already in use by another account' });
      }
      user.email = email;
    }

    await user.save();

    res.json({
      success: true,
      message: 'Profile updated successfully',
      profile: {
        email: user.email,
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        middleInitial: user.middleInitial || '',
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    console.error('update ARU profile (aru router) error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Core ARU/admin-style routes (dashboards, alumni records, document handling, etc.)
router.use('/', adminRouter);

// User management-related routes (roles, access control, etc.)
router.use('/user-management', userManagementRouter);

module.exports = router;
