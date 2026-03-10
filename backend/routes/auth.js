const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Alumni = require('../models/Alumni');
const Course = require('../models/Course');
const LoginAttempt = require('../models/LoginAttempt');
const { sendPasswordResetEmail, sendPasswordResetConfirmation } = require('../utils/emailService');
const { verifyGoogleToken } = require('../utils/googleAuth');
const { auth } = require('../middleware/auth');
const { authorize } = require('../middleware/roleAuth');

// Log login attempt
const logLoginAttempt = async (email, success, req, failureReason = null) => {
  try {
    const loginAttempt = new LoginAttempt({
      email,
      success,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      failureReason
    });
    await loginAttempt.save();
  } catch (error) {
    console.error('Error logging login attempt:', error);
  }
};

const router = express.Router();

// generate jwt token
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || 'fallback_secret', {
    expiresIn: process.env.JWT_EXPIRE || '7d',
  });
};

// register new alumni
router.post('/register', [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 }),
  body('firstName').notEmpty().trim(),
  body('lastName').notEmpty().trim(),
  body('phone').notEmpty().trim(),
  body('dateOfBirth').notEmpty(),
  body('gender').isIn(['male', 'female', 'other']),
  body('studentId').notEmpty().trim(),
  body('graduationYear').isNumeric(),
  body('degree').notEmpty().trim(),
  body('major').notEmpty().trim(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password, firstName, lastName, phone, dateOfBirth, gender, studentId, graduationYear, degree, major } = req.body;

    // check if database is connected
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        message: 'database connection unavailable. please check your mongodb connection settings.'
      });
    }

    // check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'user already exists' });
    }

    // create user
    const user = new User({
      email,
      password,
      role: 'alumni',
    });
    await user.save();

    // Find course by matching major to courseName (case-insensitive)
    let courseId = null;
    if (major) {
      const course = await Course.findOne({
        courseName: { $regex: new RegExp(`^${major.trim()}$`, 'i') }
      });
      if (course) {
        courseId = course._id;
      }
    }

    // create alumni profile
    const alumni = new Alumni({
      userId: user._id,
      personalInfo: {
        firstName,
        lastName,
        phone,
        dateOfBirth,
        gender,
      },
      academicInfo: {
        studentId,
        graduationYear,
        degree,
        major,
      },
      course: courseId,
    });

    try {
      await alumni.save();
    } catch (alumniError) {
      console.error('Alumni profile creation failed:', alumniError);
      // If alumni profile creation fails, delete the user to maintain consistency
      await User.findByIdAndDelete(user._id);
      throw new Error('Failed to create alumni profile: ' + alumniError.message);
    }

    // generate token
    const token = generateToken(user._id);

    res.status(201).json({
      token,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
      },
      alumni: {
        id: alumni._id,
        personalInfo: alumni.personalInfo,
      },
    });
  } catch (error) {
    console.error('registration error:', error);

    // provide more specific error messages
    if (error.name === 'MongoServerError') {
      return res.status(500).json({
        message: 'database error: ' + error.message
      });
    } else if (error.name === 'ValidationError') {
      return res.status(400).json({
        message: 'validation error: ' + error.message
      });
    } else {
      return res.status(500).json({
        message: 'server error: ' + error.message
      });
    }
  }
});

// login with attempt logging
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      await logLoginAttempt(req.body.email, false, req, 'Validation failed');
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;

    // find user
    const user = await User.findOne({ email });
    if (!user) {
      await logLoginAttempt(email, false, req, 'User not found');
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    // check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      await logLoginAttempt(email, false, req, 'Invalid password');
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    if (!user.isActive) {
      await logLoginAttempt(email, false, req, 'Account deactivated');
      return res.status(400).json({ message: 'Account deactivated' });
    }

    // Log successful login
    await logLoginAttempt(email, true, req);

    // update last login
    if (user.roles.includes('alumni')) {
      await Alumni.findOneAndUpdate(
        { userId: user._id },
        { lastLogin: new Date() }
      );
    } else if (user.role === 'aru' || user.role === 'course-coordinator' || user.role === 'acc') {
      // Update ARU, Course Coordinator, or ACC last login
      user.lastLoginAt = new Date();
      await user.save();
    }

    // generate token
    const token = generateToken(user._id);

    // Check if ARU or Course Coordinator user needs to change password on first login
    const requirePasswordChange = (user.role === 'aru' || user.role === 'course-coordinator') && !user.firstLoginCompleted;

    res.json({
      token,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        roles: user.roles,
      },
      requirePasswordChange,
    });
  } catch (error) {
    console.error('login error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Refresh JWT token using current authenticated session
// This endpoint issues a new access token for the same user ID.
// It relies on the existing token still being valid (no separate refresh token store).
router.post('/refresh', auth, async (req, res) => {
  try {
    const newToken = generateToken(req.user._id);
    res.json({
      token: newToken,
      user: {
        id: req.user._id,
        email: req.user.email,
        role: req.user.role,
        roles: req.user.roles,
      }
    });
  } catch (error) {
    console.error('Token refresh error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Stateless logout endpoint
// Since JWTs are stateless and not stored server-side, this simply
// signals the client to discard its tokens. For stricter revocation,
// a token blacklist/whitelist would be required.
router.post('/logout', auth, async (req, res) => {
  try {
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get current user
router.get('/me', auth, async (req, res) => {
  try {
    // Populate user with course(s) if course coordinator
    let user = req.user;
    if (req.user.role === 'course-coordinator') {
      user = await User.findById(req.user._id)
        .populate('course', 'courseName collegeName level')
        .populate('courses', 'courseName collegeName level');
    }

    let userData = {
      id: user._id,
      email: user.email,
      role: user.role,
      roles: user.roles,
    };

    // if alumni, get profile data
    if (user.role === 'alumni') {
      const alumni = await Alumni.findOne({ userId: user._id });
      if (alumni) {
        userData.alumni = alumni;
      }
    }

    // if course coordinator, include course information
    if (user.role === 'course-coordinator') {
      // Determine assigned courses (use courses array if exists, otherwise fall back to course)
      const assignedCourses = user.courses && user.courses.length > 0
        ? user.courses
        : user.course ? [user.course] : [];

      if (assignedCourses.length > 0) {
        userData.course = {
          id: assignedCourses[0]._id,
          courseName: assignedCourses[0].courseName,
          collegeName: assignedCourses[0].collegeName,
          level: assignedCourses[0].level,
        };
        userData.courses = assignedCourses.map(c => ({
          id: c._id.toString(),
          courseName: c.courseName,
          collegeName: c.collegeName,
          level: c.level,
        }));
      }
    }

    res.json(userData);
  } catch (error) {
    console.error('get user error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Refresh user session data (returns latest user info including updated role)
router.get('/refresh-session', auth, async (req, res) => {
  try {
    // Get fresh user data from database
    const user = await User.findById(req.user._id)
      .select('-password -resetPasswordToken -resetPasswordExpires')
      .populate('course', 'courseName collegeName level');

    if (!user) {
      return res.status(404).json({
        message: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        message: 'Account has been deactivated',
        code: 'ACCOUNT_INACTIVE'
      });
    }

    // Build user data object
    const userData = {
      id: user._id,
      email: user.email,
      role: user.role,
      roles: user.roles,
      permissions: user.permissions || [],
      isActive: user.isActive,
    };

    // Include course information if exists
    if (user.course) {
      userData.course = {
        id: user.course._id,
        courseName: user.course.courseName,
        collegeName: user.course.collegeName,
        level: user.course.level,
      };
    }

    // Return updated user data
    res.json({
      success: true,
      user: userData
    });
  } catch (error) {
    console.error('Refresh session error:', error);
    res.status(500).json({
      message: 'Failed to refresh session',
      error: error.message
    });
  }
});

// change password
router.put('/change-password', [
  auth,
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 6 }),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);

    // verify current password
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ message: 'current password is incorrect' });
    }

    // update password
    user.password = newPassword;

    // If ARU or Course Coordinator user changing password for first time, clear requirePasswordChange flag
    if ((user.role === 'aru' || user.role === 'course-coordinator') && user.requirePasswordChange) {
      user.requirePasswordChange = false;
      user.firstLoginCompleted = true;
    }

    await user.save();

    res.json({
      message: 'password updated successfully',
      passwordChanged: user.role === 'aru' && user.firstLoginCompleted
    });
  } catch (error) {
    console.error('change password error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// forgot password - send reset email
router.post('/forgot-password', [
  body('email').isEmail().normalizeEmail(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email } = req.body;

    // find user
    const user = await User.findOne({ email });
    if (!user) {
      // Email doesn't exist
      return res.json({
        success: false,
        message: 'Email address not found in our system.'
      });
    }

    if (!user.isActive) {
      return res.status(400).json({ 
        success: false,
        message: 'account deactivated' 
      });
    }

    // generate reset token
    const resetToken = user.generatePasswordResetToken();
    await user.save();

    // send email
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const emailResult = await sendPasswordResetEmail(email, resetToken, frontendUrl);

    if (!emailResult.success) {
      console.error('Failed to send reset email:', emailResult.error);
      // clear the token if email failed
      user.clearPasswordResetToken();
      await user.save();
      return res.status(500).json({ 
        success: false,
        message: 'failed to send reset email' 
      });
    }

    res.json({
      success: true,
      message: 'Password reset link has been sent to your email. Please check your inbox.'
    });
  } catch (error) {
    console.error('forgot password error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// reset password - verify token and update password
router.post('/reset-password', [
  body('token').notEmpty(),
  body('password').isLength({ min: 6 }),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { token, password } = req.body;

    // hash the token to compare with stored hash
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    // find user with valid token
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() }
    });

    if (!user) {
      return res.status(400).json({ message: 'invalid or expired reset token' });
    }

    if (!user.isActive) {
      return res.status(400).json({ message: 'account deactivated' });
    }

    // update password and clear reset token
    user.password = password;
    user.clearPasswordResetToken();
    await user.save();

    // send confirmation email
    await sendPasswordResetConfirmation(user.email);

    res.json({ message: 'password reset successfully' });
  } catch (error) {
    console.error('reset password error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// verify reset token
router.get('/verify-reset-token/:token', async (req, res) => {
  try {
    const { token } = req.params;

    if (!token) {
      return res.status(400).json({ message: 'reset token is required' });
    }

    // hash the token to compare with stored hash
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    // find user with valid token
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() }
    });

    if (!user) {
      return res.status(400).json({ message: 'invalid or expired reset token' });
    }

    res.json({ message: 'valid reset token' });
  } catch (error) {
    console.error('verify reset token error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Admin only: Get login attempts
router.get('/login-attempts', auth, authorize(['aru']), async (req, res) => {
  try {
    const { limit = 50, page = 1 } = req.query;
    const skip = (page - 1) * limit;

    const loginAttempts = await LoginAttempt.find()
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await LoginAttempt.countDocuments();

    res.json({
      loginAttempts,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get login attempts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Google authentication forGoogleAuth
router.post('/google', async (req, res) => {
  try {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({ message: 'Token is required' });
    }

    // Verify Google token
    const googleUser = await verifyGoogleToken(token);
    if (!googleUser.isVerified) {
      return res.status(400).json({ message: 'Email not verified with Google' });
    }

    // Check if user exists
    let user = await User.findOne({ email: googleUser.email });
    let alumni = null;

    if (!user) {
      // Create new user
      user = new User({
        email: googleUser.email,
        password: crypto.randomBytes(20).toString('hex'), // Generate random password
        roles: ['alumni'],
        isActive: true,
        isEmailVerified: true
      });
      await user.save();

      // Create alumni profile
      alumni = new Alumni({
        userId: user._id,
        personalInfo: {
          firstName: googleUser.firstName,
          lastName: googleUser.lastName,
          dateOfBirth: new Date(), // Default date
          gender: 'other', // Default gender
          phone: '', // Empty phone
          picture: googleUser.picture
        },
        academicInfo: {
          studentId: 'PENDING',
          graduationYear: new Date().getFullYear(),
          degree: 'Undeclared',
          major: 'Undeclared'
        }
      });
      await alumni.save();
    } else {
      // Update existing user's Google info if needed
      alumni = await Alumni.findOne({ userId: user._id });
      if (alumni) {
        alumni.personalInfo.picture = googleUser.picture;
        await alumni.save();
      }
    }

    // Generate JWT token
    const authToken = generateToken(user._id);

    // Log successful login
    await logLoginAttempt(googleUser.email, true, req, 'Google login');

    res.json({
      token: authToken,
      user: {
        id: user._id,
        email: user.email,
        roles: user.roles
      },
      alumni: alumni ? {
        id: alumni._id,
        personalInfo: alumni.personalInfo
      } : null
    });

  } catch (error) {
    console.error('Google authentication error:', error);
    res.status(500).json({ message: 'Authentication failed' });
  }
});

// Public endpoint to get courses for signup form
router.get('/courses', async (req, res) => {
  try {
    const courses = await Course.find().sort({ collegeName: 1, level: 1, courseName: 1 });
    res.json({ success: true, courses });
  } catch (error) {
    console.error('Error fetching courses:', error);
    res.status(500).json({
      message: 'Failed to fetch courses',
      error: error.message
    });
  }
});

module.exports = router;
