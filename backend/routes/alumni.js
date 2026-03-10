const express = require('express');
const { body, validationResult } = require('express-validator');
const multer = require('multer');
const Alumni = require('../models/Alumni');
const Course = require('../models/Course');
const ActivityLog = require('../models/ActivityLog');
const Notification = require('../models/Notification');
const { auth, authorize, requirePermission } = require('../middleware/auth');
const User = require('../models/User'); // Added User model import
const upload = require('../middleware/upload'); 
const { uploadImage, deleteImage } = require('../utils/cloudinaryUpload');  // forCloudinary: profile_image purpose
const { emitNotification, emitUnreadCountUpdate } = require('../utils/notificationService');
const { sendNotificationEmail } = require('../utils/emailService');
const path = require('path');
const fs = require('fs').promises;

const router = express.Router();
const { calculateProfileProgress: calculateProfileProgressUtil } = require('../utils/profileProgress');

// Document Request feature has been removed from the system.
// Keep an empty DOCUMENT_TYPE_LABELS object to avoid reference errors
// in legacy code blocks that may still refer to this constant.
const DOCUMENT_TYPE_LABELS = {};

const getUnreadCountForUser = async (userId) => {
  return Notification.countDocuments({
    userId,
    isRead: false,
    isArchived: false
  });
};


// get alumni profile
router.get('/profile', auth, authorize(['alumni']), async (req, res) => {
  try {
    let alumni = await Alumni.findOne({ userId: req.user._id });

    // If no alumni profile found, create a basic one
    if (!alumni) {
      console.log('No alumni profile found for user:', req.user._id);

      // Create a basic alumni profile with default values that satisfy the schema
      alumni = new Alumni({
        userId: req.user._id,
        personalInfo: {
          firstName: 'New',
          lastName: 'User',
          phone: '0000000000', // Placeholder phone
          dateOfBirth: new Date(),
          gender: 'other', // Default gender from enum: ['male', 'female', 'other']
        },
        academicInfo: {
          studentId: 'PENDING', // Placeholder student ID
          graduationYear: new Date().getFullYear(),
          degree: 'Undeclared',
          major: 'Undeclared',
        },
      });

      try {
        await alumni.save();
        console.log('Created basic alumni profile for user:', req.user._id);
      } catch (createError) {
        console.error('Failed to create alumni profile:', createError);
        return res.status(500).json({
          message: 'Profile not found and could not be created. Please contact support.'
        });
      }
    }

    res.json(alumni);
  } catch (error) {
    console.error('get profile error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get dashboard data with progress calculation
router.get('/dashboard', auth, authorize(['alumni']), async (req, res) => {
  try {
    let alumni = await Alumni.findOne({ userId: req.user._id });

    // If no alumni profile found, return a basic dashboard with empty profile
    if (!alumni) {
      console.log('No alumni profile found for user:', req.user._id);

      // Return a basic response without trying to create a profile
      const basicProgress = {
        overall: 0,
        generalInfo: 0,
        educationalInfo: 0,
        professionalInfo: 0,
        contactPreferences: 0
      };

      return res.json({
        user: req.user,
        alumni: null,
        progress: basicProgress,
        message: 'Profile not found. Please complete your profile setup.'
      });
    }

    // Calculate progress
    const { progress, missingFields } = calculateProfileProgressUtil(alumni);
    const shouldBeComplete = progress.overall === 100;
    const wasComplete = alumni.isProfileComplete;
    const justReached100 = !wasComplete && shouldBeComplete;

    if (alumni.isProfileComplete !== shouldBeComplete) {
      alumni.isProfileComplete = shouldBeComplete;
      await alumni.save();
    }

    // Notify course coordinator and ARU when profile reaches 100% completion (from dashboard check)
    if (justReached100) {
      try {
        // Ensure course is populated and get course info
        let courseId = null;
        let courseName = 'N/A';
        
        if (alumni.course) {
          if (typeof alumni.course === 'string') {
            // If course is just an ID, populate it
            courseId = alumni.course;
            const course = await Course.findById(courseId);
            if (course) {
              courseName = course.courseName;
            }
          } else {
            // Course is already populated
            courseId = alumni.course._id;
            courseName = alumni.course.courseName || 'N/A';
          }
        }
        
        console.log(`[100% Completion - Dashboard] Alumni ${alumni._id} reached 100%. Course ID: ${courseId}, Course Name: ${courseName}`);

        // Find course coordinators for this course (only if course exists)
        // Check both 'course' (single) and 'courses' (array) fields
        let courseCoordinators = [];
        if (courseId) {
          courseCoordinators = await User.find({
            role: 'course-coordinator',
            $or: [
              { course: courseId },
              { courses: courseId }
            ],
            isActive: true
          }).populate('course', 'courseName').populate('courses', 'courseName');
          
          console.log(`[100% Completion - Dashboard] Found ${courseCoordinators.length} course coordinator(s) for course ${courseName} (ID: ${courseId})`);
          if (courseCoordinators.length > 0) {
            courseCoordinators.forEach((cc, idx) => {
              console.log(`[100% Completion - Dashboard] Coordinator ${idx + 1}: ${cc._id} (${cc.email || 'no email'})`);
            });
          }
        } else {
          console.log(`[100% Completion - Dashboard] No course assigned to alumni ${alumni._id}. Skipping course coordinator notifications.`);
        }

        // Notify course coordinators
        if (courseCoordinators.length > 0) {
          await Promise.all(courseCoordinators.map(async (coordinator) => {
            try {
              const notification = await Notification.create({
                userId: coordinator._id,
                title: 'Alumni Profile Completed',
                content: `${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} has completed their profile (100% completion) in course ${courseName}.`,
                type: 'profile_completion'
              });

              console.log(`[100% Completion - Dashboard] Notification created for coordinator ${coordinator._id} (${coordinator.email || 'no email'})`);

              emitNotification(coordinator._id.toString(), {
                _id: notification._id,
                title: notification.title,
                content: notification.content,
                type: notification.type,
                isRead: notification.isRead,
                createdAt: notification.createdAt
              });
              emitUnreadCountUpdate(coordinator._id.toString(), await getUnreadCountForUser(coordinator._id));

              // Send email notification to course coordinator
              if (coordinator.email) {
                await sendNotificationEmail(
                  coordinator.email,
                  'Alumni Profile Completed - 100%',
                  `<p>Hello ${coordinator.firstName || 'Course Coordinator'},</p>
                   <p>Great news! ${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} has completed their profile and reached <strong>100% completion</strong> in course ${courseName}.</p>
                   <p>You can now review and verify their profile in your dashboard.</p>
                   <p>Please log in to view the completed profile.</p>`
                ).catch(err => console.error('Error sending course coordinator notification email:', err));
              }
            } catch (coordError) {
              console.error(`[100% Completion - Dashboard] Error notifying coordinator ${coordinator._id}:`, coordError);
              // Continue with other coordinators
            }
          }));
        } else if (courseId) {
          console.log(`[100% Completion - Dashboard] Warning: No active course coordinators found for course ${courseName} (ID: ${courseId})`);
        }

        // Notify all ARU users
        const aruUsers = await User.find({
          role: 'aru',
          isActive: true
        });

        await Promise.all(aruUsers.map(async (aruUser) => {
          try {
            const aruNotification = await Notification.create({
              userId: aruUser._id,
              title: 'Alumni Profile Completed - 100%',
              content: `${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} has completed their profile (100% completion) in course ${courseName}.`,
              type: 'profile_completion'
            });

            emitNotification(aruUser._id.toString(), {
              _id: aruNotification._id,
              title: aruNotification.title,
              content: aruNotification.content,
              type: aruNotification.type,
              isRead: aruNotification.isRead,
              createdAt: aruNotification.createdAt
            });
            emitUnreadCountUpdate(aruUser._id.toString(), await getUnreadCountForUser(aruUser._id));

            // Send email notification to ARU
            if (aruUser.email) {
              await sendNotificationEmail(
                aruUser.email,
                'Alumni Profile Completed - 100%',
                `<p>Hello ${aruUser.firstName || 'ARU'},</p>
                 <p>Great news! ${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} has completed their profile and reached <strong>100% completion</strong> in course ${courseName}.</p>
                 <p>You can now review the completed profile in your dashboard.</p>
                 <p>Please log in to view the completed profile.</p>`
              ).catch(err => console.error('Error sending ARU notification email:', err));
            }
          } catch (notifError) {
            console.error('Error creating/sending notification to ARU user:', aruUser._id, notifError);
            // Don't throw - continue with other ARU users
          }
        }));
      } catch (notifError) {
        console.error('Error sending 100% completion notification to course coordinator or ARU:', notifError);
        // Don't fail the request if notification fails
      }
    }

    res.json({
      user: req.user,
      alumni: alumni,
      progress,
      missingFields
    });
  } catch (error) {
    console.error('get dashboard error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// calculateProfileProgress is now imported from utils/profileProgress.js
// Helper function to get nested object values (kept for backward compatibility if needed elsewhere)
const getNestedValue = (obj, path) => {
  return path.split('.').reduce((current, key) => {
    return current && current[key] !== undefined ? current[key] : null;
  }, obj);
};

// update alumni profile
router.put('/profile', [
  auth,
  requirePermission('update', 'profile', 'own'),
  body('personalInfo.firstName').optional().notEmpty(),
  body('personalInfo.lastName').optional().notEmpty(),
  body('personalInfo.phone').optional().notEmpty(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const updates = req.body;

    // Handle both updates and removals properly
    // Helper function to process nested objects and handle removals
    const processObject = (obj, path = '') => {
      if (typeof obj !== 'object' || obj === null) return obj;

      const processed = {};
      for (const [key, value] of Object.entries(obj)) {
        const currentPath = path ? `${path}.${key}` : key;

        if (value === null || value === undefined || value === '') {
          // Explicitly set to null to remove the field
          processed[key] = null;
        } else if (typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
          const nested = processObject(value, currentPath);
          // Include nested object even if it has null values (for removal)
          processed[key] = nested;
        } else if (Array.isArray(value)) {
          // For arrays, only include if not empty
          if (value.length > 0) {
            processed[key] = value;
          } else {
            processed[key] = null; // Remove empty arrays
          }
        } else {
          processed[key] = value;
        }
      }
      return processed;
    };

    const processedUpdates = processObject(updates);

    // Fetch current alumni record so we can safely apply "add-only" rules
    // for personal information (avoid overwriting existing, non-empty data).
    const existingAlumni = await Alumni.findOne({ userId: req.user._id });

    if (!existingAlumni) {
      return res.status(404).json({ message: 'profile not found' });
    }

    // Helper to determine if a value should be treated as "empty"
    const isEmptyValue = (value) => {
      if (value === null || value === undefined) return true;
      if (typeof value === 'string' && value.trim() === '') return true;
      if (Array.isArray(value) && value.length === 0) return true;
      return false;
    };

    // Allow profile updates - users should be able to edit their profile information
    // The previous restrictive rules were preventing legitimate profile edits
    // All updates from the profile edit page should be saved

    // If major is being updated, find and link the course
    if (processedUpdates.academicInfo?.major) {
      const major = processedUpdates.academicInfo.major;
      const course = await Course.findOne({
        courseName: { $regex: new RegExp(`^${major.trim()}$`, 'i') }
      });
      if (course) {
        processedUpdates.course = course._id;
        // Also update the degree to match the course level for consistency
        // This ensures the degree always matches the course level
        processedUpdates.academicInfo.degree = course.level;
      } else {
        // If no course found, set course to null
        processedUpdates.course = null;
      }
    }

    // Get previous completion status before update
    const previousProgress = calculateProfileProgressUtil(existingAlumni);
    const wasComplete = previousProgress.progress.overall === 100;

    const alumni = await Alumni.findOneAndUpdate(
      { userId: req.user._id },
      { $set: processedUpdates },
      { new: true, runValidators: false } // Disable validators for partial updates
    ).populate('course', 'courseName collegeName');

    // log activity
    await ActivityLog.create({
      alumniId: alumni._id,
      action: 'profile_updated',
      description: 'alumni profile updated',
      metadata: { updatedFields: Object.keys(processedUpdates) },
    });

    const { progress } = calculateProfileProgressUtil(alumni);
    const shouldBeComplete = progress.overall === 100;
    const justReached100 = !wasComplete && shouldBeComplete;

    if (alumni.isProfileComplete !== shouldBeComplete) {
      alumni.isProfileComplete = shouldBeComplete;
      await alumni.save();
    }

    // Notify course coordinator and ARU when profile reaches 100% completion
    if (justReached100) {
      try {
        // Ensure course is populated
        let courseId = null;
        let courseName = 'N/A';
        
        if (alumni.course) {
          if (typeof alumni.course === 'string') {
            // If course is just an ID, populate it
            courseId = alumni.course;
            const course = await Course.findById(courseId);
            if (course) {
              courseName = course.courseName;
            }
          } else {
            // Course is already populated
            courseId = alumni.course._id;
            courseName = alumni.course.courseName || 'N/A';
          }
        }
        
        console.log(`[100% Completion] Alumni ${alumni._id} reached 100%. Course ID: ${courseId}, Course Name: ${courseName}`);
        
        // Find course coordinators for this course (only if course exists)
        // Check both 'course' (single) and 'courses' (array) fields
        let courseCoordinators = [];
        if (courseId) {
          courseCoordinators = await User.find({
            role: 'course-coordinator',
            $or: [
              { course: courseId },
              { courses: courseId }
            ],
            isActive: true
          }).populate('course', 'courseName').populate('courses', 'courseName');
          
          console.log(`[100% Completion] Found ${courseCoordinators.length} course coordinator(s) for course ${courseName} (ID: ${courseId})`);
          if (courseCoordinators.length > 0) {
            courseCoordinators.forEach((cc, idx) => {
              console.log(`[100% Completion] Coordinator ${idx + 1}: ${cc._id} (${cc.email || 'no email'})`);
            });
          }
        } else {
          console.log(`[100% Completion] No course assigned to alumni ${alumni._id}. Skipping course coordinator notifications.`);
        }

        // Notify course coordinators
        if (courseCoordinators.length > 0) {
          await Promise.all(courseCoordinators.map(async (coordinator) => {
            try {
              const notification = await Notification.create({
                userId: coordinator._id,
                title: 'Alumni Profile Completed',
                content: `${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} has completed their profile (100% completion) in course ${courseName}.`,
                type: 'profile_completion'
              });

              console.log(`[100% Completion - Profile Update] Notification created for coordinator ${coordinator._id} (${coordinator.email || 'no email'})`);

              emitNotification(coordinator._id.toString(), {
                _id: notification._id,
                title: notification.title,
                content: notification.content,
                type: notification.type,
                isRead: notification.isRead,
                createdAt: notification.createdAt
              });
              emitUnreadCountUpdate(coordinator._id.toString(), await getUnreadCountForUser(coordinator._id));

              // Send email notification to course coordinator
              if (coordinator.email) {
                await sendNotificationEmail(
                  coordinator.email,
                  'Alumni Profile Completed - 100%',
                  `<p>Hello ${coordinator.firstName || 'Course Coordinator'},</p>
                   <p>Great news! ${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} has completed their profile and reached <strong>100% completion</strong> in course ${courseName}.</p>
                   <p>You can now review and verify their profile in your dashboard.</p>
                   <p>Please log in to view the completed profile.</p>`
                ).catch(err => console.error('Error sending course coordinator notification email:', err));
              }
            } catch (coordError) {
              console.error(`[100% Completion - Profile Update] Error notifying coordinator ${coordinator._id}:`, coordError);
              // Continue with other coordinators
            }
          }));
        } else if (courseId) {
          console.log(`[100% Completion - Profile Update] Warning: No active course coordinators found for course ${courseName} (ID: ${courseId})`);
        }

        // Notify all ARU users
        const aruUsers = await User.find({
          role: 'aru',
          isActive: true
        });

        await Promise.all(aruUsers.map(async (aruUser) => {
          try {
            const aruNotification = await Notification.create({
              userId: aruUser._id,
              title: 'Alumni Profile Completed - 100%',
              content: `${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} has completed their profile (100% completion) in course ${courseName}.`,
              type: 'profile_completion'
            });

            emitNotification(aruUser._id.toString(), {
              _id: aruNotification._id,
              title: aruNotification.title,
              content: aruNotification.content,
              type: aruNotification.type,
              isRead: aruNotification.isRead,
              createdAt: aruNotification.createdAt
            });
            emitUnreadCountUpdate(aruUser._id.toString(), await getUnreadCountForUser(aruUser._id));

            // Send email notification to ARU
            if (aruUser.email) {
              await sendNotificationEmail(
                aruUser.email,
                'Alumni Profile Completed - 100%',
                `<p>Hello ${aruUser.firstName || 'ARU'},</p>
                 <p>Great news! ${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} has completed their profile and reached <strong>100% completion</strong> in course ${courseName}.</p>
                 <p>You can now review the completed profile in your dashboard.</p>
                 <p>Please log in to view the completed profile.</p>`
              ).catch(err => console.error('Error sending ARU notification email:', err));
            }
          } catch (notifError) {
            console.error('Error creating/sending notification to ARU user:', aruUser._id, notifError);
            // Don't throw - continue with other ARU users
          }
        }));
      } catch (notifError) {
        console.error('Error sending 100% completion notification to course coordinator or ARU:', notifError);
        // Don't fail the request if notification fails
      }
    }

    res.json(alumni);
  } catch (error) {
    console.error('update profile error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// upload profile image
router.post('/profile/image', 
  auth,
  authorize(['alumni']),
  (req, res, next) => {
    upload.single('image')(req, res, (err) => {
      if (err) {
        // Handle multer errors
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ message: 'Image is too large. Maximum size is 5MB.' });
          }
          return res.status(400).json({ message: err.message });
        }
        // Handle other errors (like file filter errors)
        return res.status(400).json({ message: err.message || 'File upload error' });
      }
      next();
    });
  },
  async (req, res) => {
    try {
      // Check if Cloudinary is configured
      const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
      const apiKey = process.env.CLOUDINARY_API_KEY;
      const apiSecret = process.env.CLOUDINARY_API_SECRET;
      
      if (!cloudName || !apiKey || !apiSecret) {
        console.error('Cloudinary configuration check failed:');
        console.error(`  CLOUDINARY_CLOUD_NAME: ${cloudName ? 'SET' : 'NOT SET'}`);
        console.error(`  CLOUDINARY_API_KEY: ${apiKey ? 'SET' : 'NOT SET'}`);
        console.error(`  CLOUDINARY_API_SECRET: ${apiSecret ? 'SET' : 'NOT SET'}`);
        return res.status(503).json({ 
          message: 'Image upload service is not configured. Please contact the administrator.',
          error: 'Cloudinary credentials are missing',
          details: 'Please ensure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are set in backend/.env'
        });
      }

      if (!req.file) {
        return res.status(400).json({ message: 'No image file provided' });
      }

      const alumni = await Alumni.findOne({ userId: req.user._id });
      if (!alumni) {
        return res.status(404).json({ message: 'Alumni profile not found' });
      }

      // Delete old image from Cloudinary if exists
      if (alumni.personalInfo?.profileImage) {
        try {
          await deleteImage(alumni.personalInfo.profileImage);
        } catch (error) {
          console.log('Error deleting old image from Cloudinary:', error);
          // Continue with upload even if old image deletion fails
        }
      }

      // Generate unique public_id for the image (using alumni ID)
      // Only pass the alumni ID, folder parameter will handle the folder structure
      const publicId = alumni._id.toString();

      // Upload image to Cloudinary
      const uploadResult = await uploadImage(
        req.file.buffer,
        'alumni-profiles',
        publicId,
        {
          overwrite: true, // Overwrite if image with same public_id exists
        }
      );

      // Update alumni profile with Cloudinary URL
      alumni.personalInfo.profileImage = uploadResult.url;
      await alumni.save();

      // Log activity
      await ActivityLog.create({
        alumniId: alumni._id,
        action: 'profile_image_uploaded',
        description: 'Profile image uploaded',
        metadata: {
          imageUrl: uploadResult.url,
          publicId: uploadResult.public_id,
        },
      });

      res.json({
        message: 'Profile image uploaded successfully',
        imageUrl: uploadResult.url,
        publicId: uploadResult.public_id,
      });
    } catch (error) {
      console.error('Image upload error:', error);
      
      // Provide more specific error messages
      let errorMessage = 'Failed to upload image';
      let statusCode = 500;
      
      if (error.message && error.message.includes('Cloudinary')) {
        errorMessage = 'Cloudinary configuration error. Please check environment variables.';
        console.error('Cloudinary configuration issue:', error);
      } else if (error.message && error.message.includes('credentials')) {
        errorMessage = 'Cloudinary credentials are missing or invalid.';
        statusCode = 503;
      } else if (error.message) {
        errorMessage = `Upload failed: ${error.message}`;
      }
      
      res.status(statusCode).json({ 
        message: errorMessage, 
        error: error.message,
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }
);

// delete profile image
router.delete('/profile/image', 
  auth,
  authorize(['alumni']),
  async (req, res) => {
    try {
      const alumni = await Alumni.findOne({ userId: req.user._id });
      if (!alumni) {
        return res.status(404).json({ message: 'Alumni profile not found' });
      }

      if (!alumni.personalInfo?.profileImage) {
        return res.status(404).json({ message: 'No profile image to delete' });
      }

      const imageUrl = alumni.personalInfo.profileImage;

      // Delete image from Cloudinary
      try {
        await deleteImage(imageUrl);
      } catch (error) {
        console.error('Error deleting image from Cloudinary:', error);
        // Continue with database update even if Cloudinary deletion fails
        // (image might have been manually deleted or URL might be invalid)
      }

      // Update alumni profile
      alumni.personalInfo.profileImage = null;
      await alumni.save();

      // Log activity
      await ActivityLog.create({
        alumniId: alumni._id,
        action: 'profile_image_deleted',
        description: 'Profile image deleted',
      });

      res.json({ message: 'Profile image deleted successfully' });
    } catch (error) {
      console.error('Image delete error:', error);
      res.status(500).json({ message: 'Failed to delete image', error: error.message });
    }
  }
);

// update professional info
router.put('/professional-info', [
  auth,
  authorize(['alumni']),
], async (req, res) => {
  try {
    const { professionalInfo } = req.body;

    // Process professional info to handle both updates and removals
    const processedProfessionalInfo = {};
    if (professionalInfo) {
      for (const [key, value] of Object.entries(professionalInfo)) {
        if (value === null || value === undefined || value === '') {
          // Explicitly set to null to remove the field
          processedProfessionalInfo[key] = null;
        } else if (typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
          const nested = {};
          for (const [nestedKey, nestedValue] of Object.entries(value)) {
            if (nestedValue === null || nestedValue === undefined || nestedValue === '') {
              nested[nestedKey] = null; // Remove field
            } else {
              nested[nestedKey] = nestedValue;
            }
          }
          processedProfessionalInfo[key] = nested;
        } else if (Array.isArray(value)) {
          if (value.length > 0) {
            processedProfessionalInfo[key] = value;
          } else {
            processedProfessionalInfo[key] = null; // Remove empty arrays
          }
        } else {
          processedProfessionalInfo[key] = value;
        }
      }
    }

    const alumni = await Alumni.findOneAndUpdate(
      { userId: req.user._id },
      { $set: { professionalInfo: processedProfessionalInfo } },
      { new: true, runValidators: false } // Disable validators for partial updates
    );

    if (!alumni) {
      return res.status(404).json({ message: 'profile not found' });
    }

    // log activity
    await ActivityLog.create({
      alumniId: alumni._id,
      action: 'employment_updated',
      description: 'professional information updated',
      metadata: { updatedFields: Object.keys(processedProfessionalInfo) },
    });

    res.json(alumni);
  } catch (error) {
    console.error('update professional info error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get activity logs
router.get('/activity-logs', auth, authorize(['alumni']), async (req, res) => {
  try {
    const alumni = await Alumni.findOne({ userId: req.user._id });
    if (!alumni) {
      return res.status(404).json({ message: 'profile not found' });
    }

    const { page = 1, limit = 10 } = req.query;
    const logs = await ActivityLog.find({ alumniId: alumni._id })
      .sort({ timestamp: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await ActivityLog.countDocuments({ alumniId: alumni._id });

    res.json({
      logs,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total,
    });
  } catch (error) {
    console.error('get activity logs error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// update contact preferences
router.put('/contact-preferences', [
  auth,
  authorize(['alumni']),
], async (req, res) => {
  try {
    const { contactPreferences, preferences } = req.body;

    const updatePayload = {};

    if (contactPreferences) {
      const cleanContactPreferences = {};
      Object.entries(contactPreferences).forEach(([key, value]) => {
        if (value !== null && value !== undefined) {
          cleanContactPreferences[key] = value;
        }
      });
      updatePayload.contactPreferences = cleanContactPreferences;
    }

    if (preferences) {
      const cleanPreferences = {};
      Object.entries(preferences).forEach(([key, value]) => {
        if (value !== null && value !== undefined) {
          cleanPreferences[key] = value;
        }
      });
      updatePayload.preferences = cleanPreferences;
    }

    const alumni = await Alumni.findOneAndUpdate(
      { userId: req.user._id },
      { $set: updatePayload },
      { new: true, runValidators: false }
    );

    if (!alumni) {
      return res.status(404).json({ message: 'profile not found' });
    }

    res.json({
      contactPreferences: alumni.contactPreferences,
      preferences: alumni.preferences
    });
  } catch (error) {
    console.error('update contact preferences error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// mark profile as complete
router.put('/complete-profile', auth, authorize(['alumni']), async (req, res) => {
  try {
    const alumni = await Alumni.findOneAndUpdate(
      { userId: req.user._id },
      { isProfileComplete: true },
      { new: true }
    );

    if (!alumni) {
      return res.status(404).json({ message: 'profile not found' });
    }

    res.json({ message: 'profile marked as complete' });
  } catch (error) {
    console.error('complete profile error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get settings data
router.get('/settings', auth, authorize(['alumni']), async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    const alumni = await Alumni.findOne({ userId: req.user._id });

    if (!alumni) {
      return res.status(404).json({ message: 'profile not found' });
    }

    res.json({
      user: {
        email: user.email,
        createdAt: user.createdAt,
      },
      contactPreferences: alumni.contactPreferences || {},
      preferences: alumni.preferences || {}
    });
  } catch (error) {
    console.error('get settings error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// update email address
router.put('/settings/email', [
  auth,
  authorize(['alumni']),
  body('email').isEmail().withMessage('Please provide a valid email address'),
  body('password').notEmpty().withMessage('Password is required to change email'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;
    const user = await User.findById(req.user._id);

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid password' });
    }

    // Check if email is already taken
    const existingUser = await User.findOne({ email });
    if (existingUser && existingUser._id.toString() !== req.user._id.toString()) {
      return res.status(400).json({ message: 'Email address is already in use' });
    }

    // Update email
    user.email = email;
    await user.save();

    res.json({ message: 'Email updated successfully', email: user.email });
  } catch (error) {
    console.error('update email error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// update notification settings
router.put('/settings/notifications', [
  auth,
  authorize(['alumni']),
], async (req, res) => {
  try {
    const { contactPreferences } = req.body;

    const alumni = await Alumni.findOneAndUpdate(
      { userId: req.user._id },
      { $set: { contactPreferences } },
      { new: true }
    );

    if (!alumni) {
      return res.status(404).json({ message: 'profile not found' });
    }

    res.json(alumni.contactPreferences);
  } catch (error) {
    console.error('update notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get all notifications
router.get('/notifications', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;

    const query = {
      userId: req.user._id,
      isArchived: false
    };

    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Notification.countDocuments(query);
    const unreadCount = await Notification.countDocuments({
      userId: req.user._id,
      isRead: false,
      isArchived: false
    });

    res.json({
      notifications,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total,
      unreadCount
    });
  } catch (error) {
    console.error('get notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// mark notification as read/unread
router.put('/notifications/:id/read', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const { id } = req.params;
    const { isRead } = req.body;

    const notification = await Notification.findOne({
      _id: id,
      userId: req.user._id
    });

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    notification.isRead = isRead !== undefined ? isRead : !notification.isRead;
    notification.readAt = notification.isRead ? new Date() : null;
    await notification.save();

    res.json(notification);
  } catch (error) {
    console.error('update notification read status error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// mark all notifications as read
router.put('/notifications/mark-all-read', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const result = await Notification.updateMany(
      {
        userId: req.user._id,
        isRead: false,
        isArchived: false
      },
      {
        $set: {
          isRead: true,
          readAt: new Date()
        }
      }
    );

    res.json({ message: 'All notifications marked as read', count: result.modifiedCount });
  } catch (error) {
    console.error('mark all read error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// archive notification
router.put('/notifications/:id/archive', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const { id } = req.params;

    const notification = await Notification.findOne({
      _id: id,
      userId: req.user._id
    });

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    notification.isArchived = true;
    await notification.save();

    res.json({ message: 'Notification archived', notification });
  } catch (error) {
    console.error('archive notification error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// unarchive notification
router.put('/notifications/:id/unarchive', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const { id } = req.params;

    const notification = await Notification.findOne({
      _id: id,
      userId: req.user._id
    });

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    notification.isArchived = false;
    await notification.save();

    res.json({ message: 'Notification unarchived', notification });
  } catch (error) {
    console.error('unarchive notification error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get archived notifications
router.get('/notifications/archived', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;

    const query = {
      userId: req.user._id,
      isArchived: true
    };

    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Notification.countDocuments(query);

    res.json({
      notifications,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error('get archived notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// archive all notifications
router.put('/notifications/archive-all', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const result = await Notification.updateMany(
      {
        userId: req.user._id,
        isArchived: false
      },
      {
        $set: {
          isArchived: true
        }
      }
    );

    res.json({ message: 'All notifications archived', count: result.modifiedCount });
  } catch (error) {
    console.error('archive all notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// delete notification
router.delete('/notifications/:id', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const { id } = req.params;

    const notification = await Notification.findOne({
      _id: id,
      userId: req.user._id
    });

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    await Notification.deleteOne({ _id: id });
    res.json({ message: 'Notification deleted' });
  } catch (error) {
    console.error('delete notification error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get unread count
router.get('/notifications/unread-count', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const count = await Notification.countDocuments({
      userId: req.user._id,
      isRead: false,
      isArchived: false
    });

    res.json({ unreadCount: count });
  } catch (error) {
    console.error('get unread count error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// delete all notifications
router.delete('/notifications/delete-all', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const query = {
      userId: req.user._id,
      isArchived: false
    };

    const result = await Notification.deleteMany(query);

    res.json({
      message: 'All notifications deleted',
      count: result.deletedCount
    });
  } catch (error) {
    console.error('delete all notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// ===== Document Requests =====

router.get('/document-requests', auth, authorize(['alumni']), async (req, res) => {
  try {
    const alumni = await Alumni.findOne({ userId: req.user._id });
    if (!alumni) {
      return res.status(404).json({ message: 'Alumni profile not found' });
    }

    const requests = await DocumentRequest.find({ alumniId: alumni._id })
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      requests: requests.map(formatDocumentRequest)
    });
  } catch (error) {
    console.error('Error fetching document requests:', error);
    res.status(500).json({ message: 'Failed to fetch document requests', error: error.message });
  }
});

router.post('/document-requests', [
  auth,
  authorize(['alumni']),
  body('documentType')
    .notEmpty()
    .withMessage('Document type is required')
    .isIn(Object.keys(DOCUMENT_TYPE_LABELS))
    .withMessage(`Invalid document type. Must be one of: ${Object.keys(DOCUMENT_TYPE_LABELS).join(', ')}`),
  body('customDocumentName')
    .optional({ nullable: true, checkFalsy: true })
    .custom((value, { req }) => {
      // Only validate if documentType is 'other'
      if (req.body.documentType === 'other') {
        const trimmedValue = value ? value.trim() : '';
        if (!trimmedValue || trimmedValue.length < 3) {
          throw new Error('Custom document name is required and must be at least 3 characters when document type is "other"');
        }
        if (trimmedValue.length > 120) {
          throw new Error('Custom document name must be 120 characters or less');
        }
      }
      return true;
    }),
  body('description')
    .optional({ nullable: true, checkFalsy: true })
    .custom((value) => {
      if (value && value.trim().length > 500) {
        throw new Error('Description must be 500 characters or less');
      }
      return true;
    })
], async (req, res) => {
  try {
    console.log('Document request submission received:', {
      documentType: req.body.documentType,
      customDocumentName: req.body.customDocumentName,
      hasDescription: !!req.body.description,
      userId: req.user?._id
    });
    
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.error('Validation errors:', errors.array());
      console.error('Request body received:', req.body);
      console.error('Expected document types:', Object.keys(DOCUMENT_TYPE_LABELS));
      
      // Format validation errors for better frontend display
      const formattedErrors = errors.array().map(err => ({
        field: err.param,
        message: err.msg,
        value: err.value
      }));
      
      return res.status(400).json({ 
        message: 'Validation failed',
        errors: formattedErrors,
        details: formattedErrors.map(e => `${e.field}: ${e.message}`).join('; ')
      });
    }

    const { documentType, customDocumentName, description } = req.body;
    
    console.log('Looking up alumni for user:', req.user._id);
    const alumni = await Alumni.findOne({ userId: req.user._id })
      .populate('course', 'courseName collegeName')
      .populate('userId', 'email firstName lastName');

    if (!alumni) {
      console.error('Alumni profile not found for user:', req.user._id);
      return res.status(404).json({ message: 'Alumni profile not found' });
    }
    
    console.log('Alumni found:', {
      alumniId: alumni._id,
      name: `${alumni.personalInfo?.firstName} ${alumni.personalInfo?.lastName}`,
      course: alumni.course?.courseName || 'No course assigned'
    });

    if (documentType === 'other' && !customDocumentName?.trim()) {
      return res.status(400).json({ message: 'Custom document name is required for "other" type' });
    }

    const documentName = (customDocumentName && customDocumentName.trim()) || DOCUMENT_TYPE_LABELS[documentType] || 'Document Request';

    console.log('Creating document request in database:', {
      alumniId: alumni._id,
      documentType,
      documentName,
      description: description?.trim() || ''
    });

    const newRequest = await DocumentRequest.create({
      alumniId: alumni._id,
      documentType,
      documentName,
      description: description?.trim() || ''
    });

    console.log('Document request created successfully in database:', {
      requestId: newRequest._id,
      status: newRequest.status,
      documentName: newRequest.documentName,
      createdAt: newRequest.createdAt
    });

    // Notify alumni (confirmation) - both in-app and email
    try {
      const alumniNotification = await Notification.create({
        userId: alumni.userId._id,
        title: 'Document Request Submitted',
        content: `Your request for ${documentName} has been sent to your course coordinator.`,
        type: 'general'
      });

      emitNotification(alumni.userId._id.toString(), {
        _id: alumniNotification._id,
        title: alumniNotification.title,
        content: alumniNotification.content,
        type: alumniNotification.type,
        isRead: alumniNotification.isRead,
        createdAt: alumniNotification.createdAt
      });
      emitUnreadCountUpdate(alumni.userId._id.toString(), await getUnreadCountForUser(alumni.userId._id));

      // Send email notification to alumni (non-blocking)
      if (alumni.userId?.email) {
        sendNotificationEmail(
          alumni.userId.email,
          'Document Request Submitted',
          `<p>Hello ${alumni.personalInfo?.firstName || 'Alumni'},</p>
           <div style="background-color: #d4edda; border-left: 4px solid #28a745; padding: 15px; margin: 20px 0;">
             <p style="margin: 0; color: #155724;"><strong>✅ Request Submitted Successfully</strong></p>
             <p style="margin: 8px 0 0 0; color: #155724;">Your request for <strong>${documentName}</strong> has been sent to your course coordinator.</p>
           </div>
           <p>You will receive email notifications at each stage of the review process:</p>
           <ul style="margin: 15px 0; padding-left: 25px;">
             <li>When your coordinator reviews your request</li>
             <li>When ARU processes your document</li>
             <li>When your document is ready for download</li>
           </ul>
           <p style="margin-top: 20px;">
             <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/alumni/document-requests" 
                style="background-color: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">
               Track Your Request
             </a>
           </p>`
        ).catch(err => {
          console.error('Error sending alumni confirmation email:', err);
          // Don't fail the request if email fails
        });
      }
    } catch (notificationError) {
      console.error('Error creating alumni notification:', notificationError);
      // Continue even if notification fails
    }

    // Notify course coordinators assigned to this course
    if (alumni.course?._id) {
      try {
        const coordinators = await User.find({
          role: 'course-coordinator',
          course: alumni.course._id,
          isActive: true
        });

        await Promise.all(coordinators.map(async (coordinator) => {
          try {
            const notification = await Notification.create({
              userId: coordinator._id,
              title: 'New Document Request',
              content: `${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} requested ${documentName}.`,
              type: 'general'
            });

            emitNotification(coordinator._id.toString(), {
              _id: notification._id,
              title: notification.title,
              content: notification.content,
              type: notification.type,
              isRead: notification.isRead,
              createdAt: notification.createdAt
            });
            emitUnreadCountUpdate(coordinator._id.toString(), await getUnreadCountForUser(coordinator._id));

            // Send email notification (non-blocking)
            if (coordinator.email) {
              sendNotificationEmail(
                coordinator.email,
                'New Document Request',
                `<p>Hello ${coordinator.firstName || 'Coordinator'},</p>
                 <p>You have received a new document request from one of your alumni.</p>
                 <div style="background-color: #f8f9fa; border-left: 4px solid #007bff; padding: 15px; margin: 20px 0;">
                   <p style="margin: 0 0 8px 0;"><strong>Alumni:</strong> ${alumni.personalInfo?.firstName || ''} ${alumni.personalInfo?.lastName || ''}</p>
                   <p style="margin: 0 0 8px 0;"><strong>Document:</strong> ${documentName}</p>
                   ${description ? `<p style="margin: 0;"><strong>Description:</strong> ${description}</p>` : ''}
                 </div>
                 <p>Please log in to your coordinator dashboard to review and respond to this request.</p>
                 <p style="margin-top: 20px;">
                   <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/course-coordinator/document-requests" 
                      style="background-color: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">
                     View Request
                   </a>
                 </p>`
              ).catch(err => {
                console.error('Error sending coordinator notification email:', err);
                // Don't fail the request if email fails
              });
            }
          } catch (coordError) {
            console.error('Error notifying coordinator:', coordError);
            // Continue with other coordinators
          }
        }));
      } catch (coordinatorError) {
        console.error('Error fetching coordinators:', coordinatorError);
        // Continue even if coordinator notification fails
      }
    }

    res.status(201).json({
      success: true,
      message: 'Document request submitted successfully',
      request: formatDocumentRequest(newRequest)
    });
  } catch (error) {
    console.error('Error submitting document request:', error);
    console.error('Error stack:', error.stack);
    console.error('Request body:', req.body);
    console.error('User ID:', req.user?._id);
    
    // Return more detailed error information
    const errorMessage = error.message || 'Failed to submit document request';
    const statusCode = error.statusCode || 500;
    
    res.status(statusCode).json({ 
      message: 'Failed to submit document request', 
      error: errorMessage,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// mute all notifications (mark all as read)
router.put('/notifications/mute-all', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const result = await Notification.updateMany(
      {
        userId: req.user._id,
        isArchived: false
      },
      {
        $set: {
          isRead: true,
          readAt: new Date()
        }
      }
    );

    res.json({
      message: 'All notifications muted (marked as read)',
      count: result.modifiedCount
    });
  } catch (error) {
    console.error('mute all notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// mute/unmute notifications
router.put('/notifications/mute', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const { muted } = req.body;

    let alumni = await Alumni.findOne({ userId: req.user._id });

    if (alumni) {
      if (!alumni.contactPreferences) {
        alumni.contactPreferences = {};
      }

      alumni.contactPreferences.notificationsMuted = muted !== undefined ? muted : false;
      await alumni.save();

      return res.json({
        message: alumni.contactPreferences.notificationsMuted ? 'Notifications muted' : 'Notifications unmuted',
        notificationsMuted: alumni.contactPreferences.notificationsMuted
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.notificationsMuted = muted !== undefined ? muted : false;
    await user.save();

    res.json({
      message: user.notificationsMuted ? 'Notifications muted' : 'Notifications unmuted',
      notificationsMuted: user.notificationsMuted
    });
  } catch (error) {
    console.error('mute notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get notification mute status
router.get('/notifications/mute-status', auth, authorize(['alumni', 'acc', 'course-coordinator']), async (req, res) => {
  try {
    const alumni = await Alumni.findOne({ userId: req.user._id });

    if (!alumni) {
      const user = await User.findById(req.user._id);
      return res.json({ notificationsMuted: user?.notificationsMuted || false });
    }

    res.json({
      notificationsMuted: alumni.contactPreferences?.notificationsMuted || false
    });
  } catch (error) {
    console.error('get mute status error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// ===== Alumni Tracer =====

// Get alumni tracer data
router.get('/tracer', auth, authorize(['alumni']), async (req, res) => {
  try {
    const alumni = await Alumni.findOne({ userId: req.user._id });

    if (!alumni) {
      return res.status(404).json({ message: 'Alumni profile not found' });
    }

    res.json({
      success: true,
      tracer: alumni.tracer || {}
    });
  } catch (error) {
    console.error('Error fetching tracer data:', error);
    res.status(500).json({ message: 'Failed to fetch tracer data', error: error.message });
  }
});

// Update alumni tracer data
router.put('/tracer', auth, authorize(['alumni']), async (req, res) => {
  try {
    const updates = req.body;

    const alumni = await Alumni.findOne({ userId: req.user._id });

    if (!alumni) {
      return res.status(404).json({ message: 'Alumni profile not found' });
    }

    // Allow tracer updates - users should be able to edit their tracer information
    // The previous restrictive rules were preventing legitimate tracer edits
    // All updates from the tracer edit page should be saved
    const existingTracer = alumni.tracer || {};
    
    // Deep merge nested objects, but allow clearing fields by setting them to null
    const mergeTracerData = (existing, updates) => {
      const merged = { ...existing };
      
      for (const [key, value] of Object.entries(updates)) {
        if (value === null) {
          // Explicitly clear the field if null is provided
          merged[key] = null;
        } else if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
          // Recursively merge nested objects
          const existingNested = existing[key] || {};
          merged[key] = mergeTracerData(existingNested, value);
        } else {
          // For arrays and primitives, replace with new value (including empty strings to clear)
          merged[key] = value;
        }
      }
      
      return merged;
    };
    
    // Process updates: convert null to undefined for Mongoose, but keep nested objects as objects
    const processUpdates = (updates) => {
      const processed = {};
      for (const [key, value] of Object.entries(updates)) {
        if (value === null) {
          // Keep null to explicitly clear fields
          processed[key] = null;
        } else if (Array.isArray(value)) {
          // Keep arrays as-is
          processed[key] = value;
        } else if (typeof value === 'object' && value !== null) {
          // Recursively process nested objects
          const nested = processUpdates(value);
          // Always include nested objects, even if empty, to avoid "Cast to Object failed" errors
          processed[key] = nested;
        } else {
          processed[key] = value;
        }
      }
      return processed;
    };

    // Ensure required nested objects exist (even if empty)
    const ensureNestedObjects = (data) => {
      const requiredNestedObjects = ['lawDegree', 'educationalBackground', 'firstJobInfo', 'curriculumImprovement', 'currentEmployment', 'licensure'];
      const ensured = { ...data };
      
      for (const key of requiredNestedObjects) {
        if (!ensured[key] || typeof ensured[key] !== 'object' || Array.isArray(ensured[key])) {
          // If it doesn't exist or isn't an object, set it to an empty object
          ensured[key] = {};
        }
      }
      
      return ensured;
    };

    const processedUpdates = processUpdates(updates);
    const ensuredUpdates = ensureNestedObjects(processedUpdates);
    
    // Merge the updates with existing tracer data
    alumni.tracer = mergeTracerData(existingTracer, ensuredUpdates);
    
    // After merging, clean up null values in nested objects (convert to undefined to remove fields)
    const cleanNullValues = (obj) => {
      if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
        return obj;
      }
      
      const cleaned = {};
      for (const [key, value] of Object.entries(obj)) {
        if (value === null) {
          // Skip null values to remove the field
          continue;
        } else if (typeof value === 'object' && !Array.isArray(value)) {
          const nested = cleanNullValues(value);
          if (Object.keys(nested).length > 0) {
            cleaned[key] = nested;
          }
        } else {
          cleaned[key] = value;
        }
      }
      return cleaned;
    };
    
    // Clean null values to actually remove cleared fields
    alumni.tracer = cleanNullValues(alumni.tracer);
    
    // Ensure nested objects still exist as empty objects if they were in the original structure
    for (const key of ['lawDegree', 'educationalBackground', 'firstJobInfo', 'curriculumImprovement', 'currentEmployment', 'licensure']) {
      if (!alumni.tracer[key] || typeof alumni.tracer[key] !== 'object' || Array.isArray(alumni.tracer[key])) {
        alumni.tracer[key] = {};
      }
    }
    
    // Mark tracer as modified to ensure it gets saved
    alumni.markModified('tracer');
    
    // Save with validation - validate only the fields that are provided
    // Nested objects are now guaranteed to be objects (not undefined), so validation should work
    await alumni.save({ validateBeforeSave: true });

    res.json({
      success: true,
      message: 'Tracer data updated successfully',
      tracer: alumni.tracer
    });
  } catch (error) {
    console.error('Error updating tracer data:', error);
    console.error('Error details:', JSON.stringify(error, null, 2));
    
    // Handle Mongoose validation errors
    if (error.name === 'ValidationError') {
      const validationErrors = {};
      const errorMessages = [];
      
      for (const [field, err] of Object.entries(error.errors)) {
        validationErrors[field] = err.message;
        errorMessages.push(`${field}: ${err.message}`);
      }
      
      return res.status(400).json({ 
        message: 'Validation Error', 
        error: errorMessages.join('; '),
        details: validationErrors,
        fields: Object.keys(validationErrors)
      });
    }
    
    res.status(500).json({ 
      message: 'Failed to update tracer data', 
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

module.exports = router;
