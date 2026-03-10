const express = require('express');
const { body, validationResult } = require('express-validator');
const Alumni = require('../models/Alumni');
const User = require('../models/User');
const Course = require('../models/Course');
const ActivityLog = require('../models/ActivityLog');
const LoginAttempt = require('../models/LoginAttempt');
const DocumentRequest = require('../models/DocumentRequest');
const Notification = require('../models/Notification');
const Lock = require('../models/Lock');
const { auth, authorize, requirePermission } = require('../middleware/auth');
const validateObjectId = require('../middleware/validateId');
const { sendARUInvitation, sendCourseCoordinatorInvitation, sendNotificationEmail } = require('../utils/emailService');
const { generatePassword } = require('../utils/passwordGenerator');
const { getAnalyticsData, getUserEngagementMetrics } = require('../utils/ga4Service');
const { emitNotification, emitUnreadCountUpdate } = require('../utils/notificationService');
const documentUpload = require('../middleware/documentUpload');
const { uploadDocument } = require('../utils/cloudinaryUpload');

const router = express.Router();

const getUnreadCountForUser = async (userId) => {
  return Notification.countDocuments({
    userId,
    isRead: false,
    isArchived: false
  });
};

// get all alumni with pagination
router.get('/alumni', auth, requirePermission('read', 'alumni'), async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      searchField = 'all',
      statusFilter = 'all',
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Build base query - exclude ARU accounts
    // First, get all User IDs that are NOT ARU
    const nonARUUsers = await User.find({ role: { $ne: 'aru' } }).select('_id');
    const nonARUUserIds = nonARUUsers.map(user => user._id);

    // If filtering by blocked status, get the appropriate user IDs
    let allowedUserIds = nonARUUserIds;
    if (statusFilter === 'blocked') {
      const blockedUsers = await User.find({
        role: { $ne: 'aru' },
        isActive: false
      }).select('_id');
      allowedUserIds = blockedUsers.map(user => user._id);
    } else if (statusFilter !== 'all' && statusFilter !== 'blocked') {
      // For verified/pending, exclude blocked users
      const activeUsers = await User.find({
        role: { $ne: 'aru' },
        isActive: { $ne: false }
      }).select('_id');
      allowedUserIds = activeUsers.map(user => user._id);
    }

    let query = { userId: { $in: allowedUserIds } };

    // Apply status filter
    if (statusFilter === 'verified') {
      query.isProfileComplete = true;
      query.isArchived = { $ne: true };
    } else if (statusFilter === 'pending') {
      query.isProfileComplete = { $ne: true };
      query.isArchived = { $ne: true };
    } else if (statusFilter === 'archived') {
      query.isArchived = true;
    } else if (statusFilter === 'all') {
      // For 'all', show all accounts including archived
      // No filter needed
    } else {
      // For other statuses (like blocked), exclude archived
      query.isArchived = { $ne: true };
    }

    // Apply search filter
    if (search) {
      const searchRegex = { $regex: search, $options: 'i' };
      let searchQuery = {};

      if (searchField === 'all') {
        // Search across all fields
        searchQuery = {
          $or: [
            { 'personalInfo.firstName': searchRegex },
            { 'personalInfo.lastName': searchRegex },
            { 'personalInfo.phone': searchRegex },
            { 'academicInfo.studentId': searchRegex },
            { 'academicInfo.degree': searchRegex },
            { 'academicInfo.major': searchRegex },
          ],
        };
      } else if (searchField === 'name') {
        searchQuery = {
          $or: [
            { 'personalInfo.firstName': searchRegex },
            { 'personalInfo.lastName': searchRegex },
          ],
        };
      } else if (searchField === 'email') {
        // Email is in User model, so we'll handle it separately
        searchQuery = {}; // Will be handled after population
      } else if (searchField === 'studentId') {
        searchQuery = { 'academicInfo.studentId': searchRegex };
      } else if (searchField === 'course') {
        // Course is a referenced document; we'll filter by course name after population
        searchQuery = {};
      }

      if (Object.keys(searchQuery).length > 0) {
        query = {
          $and: [
            query,
            searchQuery,
          ],
        };
      }
    }

    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    let alumni = await Alumni.find(query)
      .populate('userId', 'email isActive role')
      .sort(sort)
      .limit(limit * 1)
      .skip((page - 1) * limit);

    // Import calculateProfileProgress to ensure isProfileComplete is accurate
    const { calculateProfileProgress } = require('../utils/profileProgress');
    
    // Filter out any ARU accounts that might have slipped through (extra safety check)
    // Also apply email search if needed, and recalculate progress to ensure accurate status
    let filteredAlumni = await Promise.all(
      alumni
        .filter(alum => {
          if (!alum.userId || alum.userId.role === 'aru') {
            return false;
          }

          // Apply email search if needed
          if (search && searchField === 'email') {
            const emailMatch = alum.userId.email &&
              alum.userId.email.toLowerCase().includes(search.toLowerCase());
            if (!emailMatch) {
              return false;
            }
          }

          // Apply course search if needed
          if (search && searchField === 'course') {
            const courseName = alum.course && alum.course.courseName
              ? alum.course.courseName.toLowerCase()
              : '';
            if (!courseName.includes(search.toLowerCase())) {
              return false;
            }
          }

          return true;
        })
        .map(async (alum) => {
          // Recalculate progress to ensure isProfileComplete is accurate
          const { progress } = calculateProfileProgress(alum);
          const isActuallyComplete = progress.overall === 100;
          
          // If profile is actually 100% complete but isProfileComplete is false, update it
          if (isActuallyComplete && !alum.isProfileComplete) {
            alum.isProfileComplete = true;
            await alum.save();
          }
          // If profile is NOT actually 100% complete but isProfileComplete is true, update it
          else if (!isActuallyComplete && alum.isProfileComplete) {
            alum.isProfileComplete = false;
            await alum.save();
          }
          
          return alum;
        })
    );

    // Get total count with same filters
    let totalQuery = { userId: { $in: allowedUserIds } };

    // Apply status filter for count
    if (statusFilter === 'verified') {
      totalQuery.isProfileComplete = true;
      totalQuery.isArchived = { $ne: true };
    } else if (statusFilter === 'pending') {
      totalQuery.isProfileComplete = { $ne: true };
      totalQuery.isArchived = { $ne: true };
    } else if (statusFilter === 'archived') {
      totalQuery.isArchived = true;
    } else if (statusFilter === 'all') {
      // For 'all', include all accounts
      // No filter needed
    } else {
      // For other statuses (like blocked), exclude archived
      totalQuery.isArchived = { $ne: true };
    }

    // Apply search filter for count
    if (search) {
      const searchRegex = { $regex: search, $options: 'i' };
      let searchQuery = {};

      if (searchField === 'all') {
        searchQuery = {
          $or: [
            { 'personalInfo.firstName': searchRegex },
            { 'personalInfo.lastName': searchRegex },
            { 'personalInfo.phone': searchRegex },
            { 'academicInfo.studentId': searchRegex },
            { 'academicInfo.degree': searchRegex },
            { 'academicInfo.major': searchRegex },
          ],
        };
      } else if (searchField === 'name') {
        searchQuery = {
          $or: [
            { 'personalInfo.firstName': searchRegex },
            { 'personalInfo.lastName': searchRegex },
          ],
        };
      } else if (searchField === 'studentId') {
        searchQuery = { 'academicInfo.studentId': searchRegex };
      } else if (searchField === 'phone') {
        searchQuery = { 'personalInfo.phone': searchRegex };
      } else if (searchField === 'degree') {
        searchQuery = { 'academicInfo.degree': searchRegex };
      } else if (searchField === 'major') {
        searchQuery = { 'academicInfo.major': searchRegex };
      }
      // Note: email search is handled in filter, so count will be approximate

      if (Object.keys(searchQuery).length > 0) {
        totalQuery = {
          $and: [
            totalQuery,
            searchQuery,
          ],
        };
      }
    }

    let total = await Alumni.countDocuments(totalQuery);

    // If email or course search, we need to count filtered results accurately
    if (search && (searchField === 'email' || searchField === 'course')) {
      // Re-fetch all matching alumni to count properly
      const allAlumni = await Alumni.find(query)
        .populate('userId', 'email isActive role')
        .populate('course', 'courseName');

      const allFiltered = allAlumni.filter(alum => {
        if (!alum.userId || alum.userId.role === 'aru') {
          return false;
        }

        if (searchField === 'email') {
          const emailMatch = alum.userId.email &&
            alum.userId.email.toLowerCase().includes(search.toLowerCase());
          return emailMatch;
        }

        if (searchField === 'course') {
          const courseName = alum.course && alum.course.courseName
            ? alum.course.courseName.toLowerCase()
            : '';
          return courseName.includes(search.toLowerCase());
        }

        return true;
      });

      // Update total based on filtered results
      total = allFiltered.length;
    }

    res.json({
      alumni: filteredAlumni,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total,
    });
  } catch (error) {
    console.error('get alumni error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get alumni statistics
router.get('/statistics', authorize(['aru']), async (req, res) => {
  try {
    const totalAlumni = await Alumni.countDocuments();
    const activeAlumni = await Alumni.countDocuments({ isProfileComplete: true });
    const recentRegistrations = await Alumni.countDocuments({
      createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
    });

    // employment statistics
    const employedAlumni = await Alumni.countDocuments({
      'professionalInfo.currentJob.company': { $exists: true, $ne: '' },
    });

    // graduation year distribution
    const graduationStats = await Alumni.aggregate([
      {
        $group: {
          _id: '$academicInfo.graduationYear',
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: -1 } },
    ]);

    // activity statistics
    const activityStats = await ActivityLog.aggregate([
      {
        $match: {
          timestamp: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
        },
      },
      {
        $group: {
          _id: '$action',
          count: { $sum: 1 },
        },
      },
    ]);

    res.json({
      totalAlumni,
      activeAlumni,
      recentRegistrations,
      employedAlumni,
      graduationStats,
      activityStats,
    });
  } catch (error) {
    console.error('get statistics error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get system user and account statistics
router.get('/system-statistics', auth, authorize(['aru']), async (req, res) => {
  try {
    // Get all User IDs that are NOT ARU
    const nonARUUsers = await User.find({ role: { $ne: 'aru' } }).select('_id');
    const nonARUUserIds = nonARUUsers.map(user => user._id);

    // Total users in system (all roles)
    const totalUsers = await User.countDocuments();

    // Total alumni accounts (excluding ARU)
    const totalAlumniAccounts = await Alumni.countDocuments({ userId: { $in: nonARUUserIds } });

    // Total admin accounts
    const totalAdminAccounts = await User.countDocuments({ role: 'admin' });

    // Active users
    const activeUsers = await User.countDocuments({ isActive: true });

    // Inactive users
    const inactiveUsers = await User.countDocuments({ isActive: false });

    // Pending accounts: Alumni accounts that are active but profile is not complete
    const pendingAlumni = await Alumni.find({ userId: { $in: nonARUUserIds }, isProfileComplete: false })
      .populate('userId', 'isActive');
    const pendingAccounts = pendingAlumni.filter(alum => {
      return alum.userId && alum.userId.isActive !== false;
    }).length;

    res.json({
      totalUsers,
      totalAlumniAccounts,
      totalAdminAccounts,
      activeUsers,
      inactiveUsers,
      pendingAccounts
    });
  } catch (error) {
    console.error('get system statistics error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get alumni statistics for ARU dashboard
router.get('/alumni-statistics', auth, authorize(['aru']), async (req, res) => {
  try {
    // Get all User IDs that are alumni only (exclude ARU and course coordinators)
    const alumniUsers = await User.find({ role: 'alumni' }).select('_id');
    const alumniUserIds = alumniUsers.map(user => user._id);

    // Get all alumni with their associated user status
    const alumniWithUsers = await Alumni.find({ userId: { $in: alumniUserIds } })
      .populate('userId', 'isActive role');

    // Filter to ensure only alumni accounts are included (extra safety check)
    const filteredAlumni = alumniWithUsers.filter(alum => {
      return alum.userId && alum.userId.role === 'alumni';
    });

    // Recalculate progress for each alumni to ensure accurate status
    const { calculateProfileProgress } = require('../utils/profileProgress');
    
    // Calculate statistics
    const total = filteredAlumni.length;
    let verified = 0;
    let blocked = 0;
    let pending = 0;

    for (const alumni of filteredAlumni) {
      // Recalculate progress to ensure isProfileComplete is accurate
      const { progress } = calculateProfileProgress(alumni);
      const isActuallyComplete = progress.overall === 100;
      
      // Update isProfileComplete if it doesn't match actual progress
      if (isActuallyComplete && !alumni.isProfileComplete) {
        alumni.isProfileComplete = true;
        await alumni.save();
      } else if (!isActuallyComplete && alumni.isProfileComplete) {
        alumni.isProfileComplete = false;
        await alumni.save();
      }
      
      const user = alumni.userId;
      const isActive = user && user.isActive !== false; // default to true if null
      const isProfileComplete = alumni.isProfileComplete === true;

      if (!isActive) {
        // Blocked accounts
        blocked++;
      } else if (isProfileComplete) {
        // Verified: active and profile complete
        verified++;
      } else {
        // Pending: active but profile not complete
        pending++;
      }
    }

    res.json({
      total,
      verified,
      blocked,
      pending
    });
  } catch (error) {
    console.error('get alumni statistics error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get analytics data for ARU dashboard
router.get('/analytics', auth, requirePermission('read', 'analytics'), async (req, res) => {
  try {
    const { period = '30' } = req.query; // Default to last 30 days
    const days = parseInt(period);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // Get activity statistics
    const activityStats = await ActivityLog.aggregate([
      {
        $match: {
          timestamp: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: '$action',
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      }
    ]);

    // Get all alumni user emails to filter login attempts and signups (alumni only)
    const alumniUsers = await User.find({ role: 'alumni' }).select('email');
    const alumniEmails = alumniUsers.map(user => user.email);

    // Get login statistics from LoginAttempt model (alumni only)
    const loginStats = await LoginAttempt.aggregate([
      {
        $match: {
          timestamp: { $gte: startDate },
          success: true,
          email: { $in: alumniEmails }
        }
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 }
        }
      }
    ]);
    const totalLogins = loginStats.length > 0 ? loginStats[0].count : 0;

    // Calculate specific metrics from ActivityLog
    const profileUpdates = activityStats.find(stat => stat._id === 'profile_updated')?.count || 0;
    const jobApplications = activityStats.find(stat => stat._id === 'job_applied')?.count || 0;
    const eventRegistrations = activityStats.find(stat => stat._id === 'event_registered')?.count || 0;
    const jobPostings = activityStats.find(stat => stat._id === 'job_posted')?.count || 0;

    // Get daily activity for the period
    const dailyActivity = await ActivityLog.aggregate([
      {
        $match: {
          timestamp: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$timestamp' }
          },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    // Get total unique active users (users with activity or login in the period)
    // Get alumni IDs from ActivityLog
    const activeUsersFromActivity = await ActivityLog.distinct('alumniId', {
      timestamp: { $gte: startDate }
    });

    // Get user emails from LoginAttempt (successful logins - alumni only)
    // Reuse alumniEmails from above
    const loggedInUsers = await LoginAttempt.distinct('email', {
      timestamp: { $gte: startDate },
      success: true,
      email: { $in: alumniEmails }
    });

    // Find alumni IDs for logged in users (already filtered to alumni emails)
    const loggedInUserRecords = await User.find({
      email: { $in: loggedInUsers },
      role: 'alumni'
    }).select('_id');

    const loggedInUserIds = loggedInUserRecords.map(u => u._id);
    const alumniForLoggedInUsers = await Alumni.find({
      userId: { $in: loggedInUserIds }
    }).select('_id');

    const loggedInAlumniIds = alumniForLoggedInUsers.map(a => a._id.toString());

    // Combine and get unique alumni IDs
    const allActiveAlumniIds = [...new Set([
      ...activeUsersFromActivity.map(id => id.toString()),
      ...loggedInAlumniIds
    ])];

    const uniqueActiveUsers = allActiveAlumniIds;

    // Get recent signups (from User model - alumni only)
    const recentSignups = await User.countDocuments({
      role: 'alumni',
      createdAt: { $gte: startDate }
    });

    // Get top active users (only include alumni with valid records and alumni users)
    const topActiveUsers = await ActivityLog.aggregate([
      {
        $match: {
          timestamp: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: '$alumniId',
          activityCount: { $sum: 1 }
        }
      },
      {
        $sort: { activityCount: -1 }
      },
      {
        $limit: 10 // Get more to filter out invalid entries
      },
      {
        $lookup: {
          from: 'alumni',
          localField: '_id',
          foreignField: '_id',
          as: 'alumni'
        }
      },
      {
        $unwind: {
          path: '$alumni',
          preserveNullAndEmptyArrays: false // Only include entries with valid alumni records
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: 'alumni.userId',
          foreignField: '_id',
          as: 'user'
        }
      },
      {
        $unwind: {
          path: '$user',
          preserveNullAndEmptyArrays: false // Only include entries with valid user records
        }
      },
      {
        $match: {
          'user.role': 'alumni' // Ensure only alumni users (exclude course coordinators and ARU)
        }
      },
      {
        $project: {
          alumniId: '$_id',
          activityCount: 1,
          firstName: { $ifNull: ['$alumni.personalInfo.firstName', ''] },
          lastName: { $ifNull: ['$alumni.personalInfo.lastName', ''] },
          email: { $ifNull: ['$user.email', ''] }
        }
      },
      {
        $project: {
          alumniId: 1,
          activityCount: 1,
          name: {
            $cond: {
              if: {
                $and: [
                  { $ne: ['$firstName', ''] },
                  { $ne: ['$lastName', ''] }
                ]
              },
              then: { $trim: { input: { $concat: ['$firstName', ' ', '$lastName'] } } },
              else: {
                $cond: {
                  if: { $ne: ['$email', ''] },
                  then: '$email',
                  else: null // Mark as invalid
                }
              }
            }
          }
        }
      },
      {
        $match: {
          name: { $ne: null, $exists: true, $ne: '' } // Filter out entries without valid names
        }
      },
      {
        $sort: { activityCount: -1 } // Re-sort after filtering
      },
      {
        $limit: 5 // Limit to top 5 after filtering
      }
    ]);

    // forGA4: Get Google Analytics data 
    let ga4Data = null;
    let engagementMetrics = null;
    try {
      ga4Data = await getAnalyticsData(startDate, new Date());
      engagementMetrics = await getUserEngagementMetrics(startDate, new Date());
    } catch (error) {
      console.warn('Could not fetch GA4 data:', error.message);
      // Continue without GA4 data - it's optional
    }

    // Get pending document requests count
    const pendingDocumentRequests = await DocumentRequest.countDocuments({
      status: 'pending'
    });

    // Get document requests breakdown by status
    const documentRequestsStats = await DocumentRequest.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get course coordinators count
    const totalCourseCoordinators = await User.countDocuments({ role: 'course-coordinator' });
    const activeCourseCoordinators = await User.countDocuments({
      role: 'course-coordinator',
      isActive: true
    });

    // Get courses count
    const totalCourses = await Course.countDocuments();

    // Get document requests by type
    const documentRequestsByType = await DocumentRequest.aggregate([
      {
        $group: {
          _id: '$documentType',
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      }
    ]);

    res.json({
      period: days,
      metrics: {
        totalLogins,
        profileUpdates,
        jobApplications,
        eventRegistrations,
        jobPostings,
        uniqueActiveUsers: uniqueActiveUsers.length,
        recentSignups,
        totalActivities: activityStats.reduce((sum, stat) => sum + stat.count, 0)
      },
      activityStats,
      dailyActivity,
      topActiveUsers,
      pendingDocumentRequests,
      databaseStats: {
        courseCoordinators: {
          total: totalCourseCoordinators,
          active: activeCourseCoordinators
        },
        courses: {
          total: totalCourses
        },
        documentRequests: {
          pending: pendingDocumentRequests,
          breakdown: documentRequestsStats.reduce((acc, stat) => {
            acc[stat._id] = stat.count;
            return acc;
          }, {}),
          byType: documentRequestsByType
        }
      },
      googleAnalytics: ga4Data ? {
        summary: ga4Data.summary,
        dailyData: ga4Data.dailyData,
        topPages: ga4Data.topPages,
        topEvents: ga4Data.topEvents,
        realtime: ga4Data.realtime,
        engagement: engagementMetrics
      } : null
    });
  } catch (error) {
    console.error('get analytics error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get specific alumni details
router.get('/alumni/:id', auth, authorize(['aru']), validateObjectId('id'), async (req, res) => {
  try {
    const alumni = await Alumni.findById(req.params.id)
      .populate('userId', 'email isActive createdAt');

    if (!alumni) {
      return res.status(404).json({ message: 'alumni not found' });
    }

    // get activity logs for this alumni
    const activityLogs = await ActivityLog.find({ alumniId: alumni._id })
      .sort({ timestamp: -1 })
      .limit(20);

    // Sanitize the alumni object to ensure no sensitive data is exposed
    // This prevents the frontend from using alumni.userId to change authentication
    const alumniData = alumni.toObject();

    // Ensure userId only contains safe fields
    if (alumniData.userId) {
      alumniData.userId = {
        _id: alumniData.userId._id,
        email: alumniData.userId.email,
        isActive: alumniData.userId.isActive,
        createdAt: alumniData.userId.createdAt
      };
    }

    // Remove any sensitive fields that might have leaked through
    delete alumniData.userId?.password;
    delete alumniData.userId?.resetPasswordToken;
    delete alumniData.userId?.resetPasswordExpires;
    delete alumniData.userId?.roles;
    delete alumniData.userId?.role;
    delete alumniData.userId?.course;
    delete alumniData.userId?.requirePasswordChange;
    delete alumniData.userId?.firstLoginCompleted;
    delete alumniData.userId?.removedAt;
    delete alumniData.userId?.removedBy;
    delete alumniData.userId?.lastLoginAt;
    delete alumniData.userId?.notificationsMuted;

    res.json({
      alumni: alumniData,
      activityLogs,
      tracer: alumni.tracer || {},
    });
  } catch (error) {
    console.error('get alumni details error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// update alumni status
router.put('/alumni/:id/status', [
  auth,
  authorize(['aru']),
  validateObjectId('id'),
  body('isActive').isBoolean(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { isActive } = req.body;
    const alumni = await Alumni.findById(req.params.id);

    if (!alumni) {
      return res.status(404).json({ message: 'alumni not found' });
    }

    // update user status
    await User.findByIdAndUpdate(alumni.userId, { isActive });

    res.json({ message: 'alumni status updated successfully' });
  } catch (error) {
    console.error('update alumni status error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// archive/unarchive alumni account
router.put('/alumni/:id/archive', [
  auth,
  authorize(['aru']),
  validateObjectId('id'),
  body('archive').isBoolean(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { archive } = req.body;
    const alumni = await Alumni.findById(req.params.id);

    if (!alumni) {
      return res.status(404).json({ message: 'alumni not found' });
    }

    // Update archive status
    alumni.isArchived = archive;
    if (archive) {
      alumni.archivedAt = new Date();
      alumni.archivedBy = req.user._id;
    } else {
      alumni.archivedAt = null;
      alumni.archivedBy = null;
    }

    await alumni.save();

    // Log activity
    try {
      await ActivityLog.create({
        alumniId: alumni._id,
        userId: req.user._id,
        action: archive ? 'account_archived' : 'account_unarchived',
        description: `${archive ? 'Archived' : 'Unarchived'} account`,
        details: `${archive ? 'Archived' : 'Unarchived'} account for ${alumni.personalInfo?.firstName} ${alumni.personalInfo?.lastName}`,
      });
    } catch (logError) {
      console.error('Error logging archive activity:', logError);
    }

    res.json({
      message: `Account ${archive ? 'archived' : 'unarchived'} successfully`,
      alumni
    });
  } catch (error) {
    console.error('archive alumni error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Update alumni verification status (verified / pending / dominary) - ARU can update without lock
router.put('/alumni/:id/verification-status', [
  auth,
  authorize(['aru']),
  validateObjectId('id'),
  body('status').isIn(['verified', 'pending', 'dominary']).withMessage("Status must be either 'verified', 'pending', or 'dominary'"),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { status } = req.body;
    const userId = req.user._id;

    const alumni = await Alumni.findById(id).populate('userId', 'email isActive').populate('course', 'courseName');
    if (!alumni) {
      return res.status(404).json({ message: 'Alumni not found', error: 'ALUMNI_NOT_FOUND' });
    }

    // Get the ARU user who is making the update
    const aruUser = await User.findById(userId).select('firstName lastName email');
    const aruName = aruUser ? `${aruUser.firstName || ''} ${aruUser.lastName || ''}`.trim() || aruUser.email : 'ARU';

    // Calculate current progress to check if profile is actually 100% complete
    const { calculateProfileProgress } = require('../utils/profileProgress');
    const { progress } = calculateProfileProgress(alumni);
    const isActuallyComplete = progress.overall === 100;
    
    // Handle status update
    if (status === 'dominary') {
      // For dominary status, we'll add a special flag
      alumni.isProfileComplete = true;
      alumni.isDominary = true;
    } else if (status === 'pending') {
      // For pending status, only set isProfileComplete to false if profile is NOT actually 100% complete
      // If profile is 100% complete, keep it as true (they can't manually set it to pending if it's complete)
      if (!isActuallyComplete) {
        alumni.isProfileComplete = false;
      }
      alumni.isDominary = false;
    } else if (status === 'verified') {
      // For verified status, set isProfileComplete to true
      alumni.isProfileComplete = true;
      alumni.isDominary = false;
    }

    try {
      await alumni.save();
    } catch (saveError) {
      console.error('Error saving alumni status:', saveError);
      throw new Error(`Failed to save alumni status: ${saveError.message}`);
    }

    // Reload alumni from database to ensure we have the latest data
    const updatedAlumni = await Alumni.findById(id)
      .populate({
        path: 'userId',
        select: 'email isActive'
      })
      .populate('course', 'courseName');

    if (!updatedAlumni) {
      return res.status(404).json({ message: 'Alumni not found after update', error: 'ALUMNI_NOT_FOUND' });
    }

    // Handle dominary status - notify all alumni in same course, coordinators, and ARU
    if (status === 'dominary') {
      const courseId = updatedAlumni.course?._id;
      const courseName = updatedAlumni.course?.courseName || updatedAlumni.academicInfo?.major;

      // Notify the specific alumni
      if (updatedAlumni.userId && updatedAlumni.userId._id) {
        const alumniNotification = await Notification.create({
          userId: updatedAlumni.userId._id,
          title: 'Profile Marked as Dominary',
          content: `Your profile has been marked as Dominary by ${aruName}. This is a special recognition status.`,
          type: 'profile_update'
        });

        emitNotification(updatedAlumni.userId._id.toString(), {
          _id: alumniNotification._id,
          title: alumniNotification.title,
          content: alumniNotification.content,
          type: alumniNotification.type,
          isRead: alumniNotification.isRead,
          createdAt: alumniNotification.createdAt
        });
        emitUnreadCountUpdate(updatedAlumni.userId._id.toString(), await getUnreadCountForUser(updatedAlumni.userId._id));

        // Send email notification to the specific alumni
        if (updatedAlumni.userId.email) {
          await sendNotificationEmail(
            updatedAlumni.userId.email,
            'Your Profile Has Been Marked as Dominary',
            `<p>Hello ${updatedAlumni.personalInfo?.firstName || 'Alumni'},</p>
             <p>Congratulations! Your profile has been marked as <strong>Dominary</strong> by ${aruName}.</p>
             <p>This is a special recognition status that highlights outstanding achievement.</p>
             <p>Please log in to your account to view your updated status.</p>`
          ).catch(err => console.error('Error sending alumni notification email:', err));
        }
      }

      // Notify all alumni in the same course
      if (courseId || courseName) {
        let courseAlumniQuery = {};
        if (courseId) {
          courseAlumniQuery = { course: courseId, _id: { $ne: alumni._id } };
        } else if (courseName) {
          courseAlumniQuery = { 'academicInfo.major': { $regex: new RegExp(`^${courseName}$`, 'i') }, _id: { $ne: alumni._id } };
        }

        const courseAlumni = await Alumni.find(courseAlumniQuery).populate('userId', 'email isActive');

        await Promise.all(courseAlumni.map(async (courseAlum) => {
          if (courseAlum.userId && courseAlum.userId._id && courseAlum.userId.isActive) {
            const courseAlumniNotification = await Notification.create({
              userId: courseAlum.userId._id,
              title: 'Dominary Profile in Your Course',
              content: `${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} from your course has been marked as Dominary by ${aruName}.`,
              type: 'profile_update'
            });

            emitNotification(courseAlum.userId._id.toString(), {
              _id: courseAlumniNotification._id,
              title: courseAlumniNotification.title,
              content: courseAlumniNotification.content,
              type: courseAlumniNotification.type,
              isRead: courseAlumniNotification.isRead,
              createdAt: courseAlumniNotification.createdAt
            });
            emitUnreadCountUpdate(courseAlum.userId._id.toString(), await getUnreadCountForUser(courseAlum.userId._id));

            // Send email notification
            if (courseAlum.userId.email) {
              await sendNotificationEmail(
                courseAlum.userId.email,
                'Dominary Profile in Your Course',
                `<p>Hello ${courseAlum.personalInfo?.firstName || 'Alumni'},</p>
                 <p>${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} from your course has been marked as <strong>Dominary</strong> by ${aruName}.</p>
                 <p>This is a special recognition status for outstanding achievement.</p>`
              ).catch(err => console.error('Error sending course alumni notification email:', err));
            }
          }
        }));
      }

      // Notify all course coordinators for the same course
      if (courseId) {
        const courseCoordinators = await User.find({
          role: 'course-coordinator',
          course: courseId,
          isActive: true
        });

        await Promise.all(courseCoordinators.map(async (acc) => {
          const accNotification = await Notification.create({
            userId: acc._id,
            title: 'Dominary Profile in Your Course',
            content: `${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} from your course has been marked as Dominary by ${aruName}.`,
            type: 'profile_update'
          });

          emitNotification(acc._id.toString(), {
            _id: accNotification._id,
            title: accNotification.title,
            content: accNotification.content,
            type: accNotification.type,
            isRead: accNotification.isRead,
            createdAt: accNotification.createdAt
          });
          emitUnreadCountUpdate(acc._id.toString(), await getUnreadCountForUser(acc._id));

          // Send email notification
          if (acc.email) {
            await sendNotificationEmail(
              acc.email,
              'Dominary Profile in Your Course',
              `<p>Hello ${acc.firstName || 'Course Coordinator'},</p>
               <p>${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} from your course has been marked as <strong>Dominary</strong> by ${aruName}.</p>
               <p>This is a special recognition status for outstanding achievement.</p>
               <p>Please log in to view the updated profile.</p>`
            ).catch(err => console.error('Error sending ACC notification email:', err));
          }
        }));
      }

      // Notify all other ARU users
      const otherAruUsers = await User.find({
        role: 'aru',
        isActive: true,
        _id: { $ne: userId } // Exclude the ARU making the update
      });

      await Promise.all(otherAruUsers.map(async (aruUser) => {
        const aruNotification = await Notification.create({
          userId: aruUser._id,
          title: 'Alumni Profile Marked as Dominary',
          content: `${updatedAlumni.personalInfo?.firstName || 'An alumni'} ${updatedAlumni.personalInfo?.lastName || ''} has been marked as Dominary by ${aruName} in course ${courseName || 'N/A'}.`,
          type: 'profile_update'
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
            'Alumni Profile Marked as Dominary',
            `<p>Hello ${aruUser.firstName || 'ARU'},</p>
             <p>${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} has been marked as <strong>Dominary</strong> by ${aruName} in course ${courseName || 'N/A'}.</p>
             <p>This is a special recognition status for outstanding achievement.</p>
             <p>Please log in to view the updated profile.</p>`
          ).catch(err => console.error('Error sending ARU notification email:', err));
        }
      }));

      // Convert alumni to plain object for JSON response
      const dominaryAlumniData = updatedAlumni.toObject ? updatedAlumni.toObject() : updatedAlumni;

      return res.json({
        success: true,
        message: `Alumni status updated to dominary. Notifications sent to all course alumni, coordinators, and ARU.`,
        alumni: dominaryAlumniData,
      });
    }

    // Handle regular verified/pending status
    // Notify the alumni
    console.log(`[ARU Status Update] Processing ${status} status update for alumni:`, updatedAlumni._id.toString());

    if (updatedAlumni.userId && updatedAlumni.userId._id) {
      console.log(`[ARU Status Update] Alumni userId found:`, updatedAlumni.userId._id.toString());
      console.log(`[ARU Status Update] Alumni email:`, updatedAlumni.userId.email || 'NOT FOUND');

      try {
        // Create in-app notification
        const alumniNotification = await Notification.create({
          userId: updatedAlumni.userId._id,
          title: 'Profile Status Updated',
          content: `Your profile has been marked as ${status === 'verified' ? 'Verified' : 'Pending Completion'} by ${aruName}.`,
          type: 'profile_update'
        });

        console.log(`[ARU Status Update] In-app notification created successfully. Notification ID:`, alumniNotification._id.toString());

        // Emit real-time notification
        emitNotification(updatedAlumni.userId._id.toString(), {
          _id: alumniNotification._id,
          title: alumniNotification.title,
          content: alumniNotification.content,
          type: alumniNotification.type,
          isRead: alumniNotification.isRead,
          createdAt: alumniNotification.createdAt
        });
        emitUnreadCountUpdate(updatedAlumni.userId._id.toString(), await getUnreadCountForUser(updatedAlumni.userId._id));
        console.log(`[ARU Status Update] Real-time notification emitted to user:`, updatedAlumni.userId._id.toString());

        // Send email notification to alumni
        if (updatedAlumni.userId && updatedAlumni.userId.email) {
          console.log(`[ARU Status Update] Attempting to send email notification to:`, updatedAlumni.userId.email);
          await sendNotificationEmail(
            updatedAlumni.userId.email,
            'Your Profile Status Has Been Updated',
            `<p>Hello ${updatedAlumni.personalInfo?.firstName || 'Alumni'},</p>
             <p>Your profile status has been updated to <strong>${status === 'verified' ? 'Verified' : 'Pending Completion'}</strong> by ${aruName}.</p>
             <p>Please log in to your account to view the changes.</p>`
          )
            .then((emailResult) => {
              if (emailResult.success) {
                console.log(`[ARU Status Update] Email notification sent successfully to:`, updatedAlumni.userId.email, `Message ID:`, emailResult.messageId);
              } else {
                console.error(`[ARU Status Update] Email notification failed for:`, updatedAlumni.userId.email, `Error:`, emailResult.error);
              }
            })
            .catch(err => {
              console.error(`[ARU Status Update] Error sending alumni notification email:`, err);
            });
        } else {
          console.warn(`[ARU Status Update] No email address found for alumni userId:`, updatedAlumni.userId?._id?.toString() || 'unknown');
        }
      } catch (notifError) {
        console.error(`[ARU Status Update] Error creating/sending notification to alumni:`, notifError);
        console.error(`[ARU Status Update] Error stack:`, notifError.stack);
        // Don't throw - the status update was successful, notification failure shouldn't block it
      }
    } else {
      console.warn(`[ARU Status Update] No userId found for alumni:`, updatedAlumni._id.toString());
    }

    // Notify all other ARU users
    const otherAruUsers = await User.find({
      role: 'aru',
      isActive: true,
      _id: { $ne: userId }
    });

    await Promise.all(otherAruUsers.map(async (aruUser) => {
      const aruNotification = await Notification.create({
        userId: aruUser._id,
        title: 'Alumni Profile Status Updated',
        content: `${updatedAlumni.personalInfo?.firstName || 'An alumni'} ${updatedAlumni.personalInfo?.lastName || ''}'s profile has been marked as ${status === 'verified' ? 'Verified' : 'Pending Completion'} by ${aruName}.`,
        type: 'profile_update'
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
          'Alumni Profile Status Updated by ARU',
          `<p>Hello ${aruUser.firstName || 'ARU'},</p>
           <p>The profile status for ${updatedAlumni.personalInfo?.firstName || ''} ${updatedAlumni.personalInfo?.lastName || ''} has been updated to <strong>${status === 'verified' ? 'Verified' : 'Pending Completion'}</strong> by ${aruName}.</p>
           <p>Please log in to view the updated profile.</p>`
        ).catch(err => console.error('Error sending ARU notification email:', err));
      }
    }));

    // Convert alumni to plain object for JSON response
    const alumniData = updatedAlumni.toObject ? updatedAlumni.toObject() : updatedAlumni;

    // Summary log for debugging
    console.log(`[ARU Status Update] Status update completed for alumni ${updatedAlumni._id.toString()}. Status: ${status}`);
    if (updatedAlumni.userId && updatedAlumni.userId.email) {
      console.log(`[ARU Status Update] Email notification should have been sent to: ${updatedAlumni.userId.email}`);
    } else {
      console.warn(`[ARU Status Update] WARNING: No email address available for alumni ${updatedAlumni._id.toString()}`);
    }

    return res.json({
      success: true,
      message: `Alumni status updated to ${status}`,
      alumni: alumniData,
    });
  } catch (error) {
    console.error('Error updating alumni verification status:', error);
    console.error('Error stack:', error.stack);
    return res.status(500).json({
      success: false,
      message: 'Failed to update verification status',
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    });
  }
});

// get all activity logs with filters
router.get('/activity-logs', authorize(['aru']), async (req, res) => {
  try {
    const { page = 1, limit = 20, action, alumniId, startDate, endDate } = req.query;

    let query = {};
    if (action) query.action = action;
    if (alumniId) query.alumniId = alumniId;
    if (startDate || endDate) {
      query.timestamp = {};
      if (startDate) query.timestamp.$gte = new Date(startDate);
      if (endDate) query.timestamp.$lte = new Date(endDate);
    }

    const logs = await ActivityLog.find(query)
      .populate('alumniId', 'personalInfo.firstName personalInfo.lastName')
      .sort({ timestamp: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await ActivityLog.countDocuments(query);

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

// create admin user
router.post('/create-aru', [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 }),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;

    // check if admin already exists
    const existingAdmin = await User.findOne({ email, role: 'admin' });
    if (existingAdmin) {
      return res.status(400).json({ message: 'admin user already exists' });
    }

    const admin = new User({
      email,
      password,
      role: 'admin',
    });

    await admin.save();

    res.status(201).json({ message: 'admin user created successfully' });
  } catch (error) {
    console.error('create admin error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// create ARU user with invitation email
router.post('/create-aru', [
  auth,
  authorize(['aru']),
  body('email').isEmail().normalizeEmail(),
  body('password').optional().isLength({ min: 6 }),
  body('sendEmail').optional().isBoolean(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password, sendEmail = true } = req.body;

    // Check if ARU user already exists
    const existingARU = await User.findOne({ email, role: 'aru' });
    if (existingARU) {
      return res.status(400).json({
        message: 'ARU user already exists with this email',
        user: {
          email: existingARU.email,
          role: existingARU.role,
          isActive: existingARU.isActive,
        }
      });
    }

    // Generate password if not provided
    const aruPassword = password || generatePassword(12);

    // Create ARU user
    const aruUser = new User({
      email,
      password: aruPassword, // Will be hashed automatically by pre-save hook
      role: 'aru',
      roles: ['aru'],
      isActive: true,
      requirePasswordChange: true, // Force password change on first login
      firstLoginCompleted: false,
    });

    await aruUser.save();

    // Send invitation email if requested
    let emailSent = false;
    let emailError = null;

    if (sendEmail) {
      try {
        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
        const emailResult = await sendARUInvitation(email, aruPassword, frontendUrl);

        if (emailResult.success) {
          emailSent = true;
          console.log('ARU invitation email sent successfully to:', email);
        } else {
          emailError = emailResult.error;
          console.error('Failed to send ARU invitation email:', emailResult.error);
        }
      } catch (emailErr) {
        emailError = emailErr.message;
        console.error('Error sending ARU invitation email:', emailErr);
      }
    }

    res.status(201).json({
      success: true,
      message: emailSent
        ? 'ARU account created and invitation email sent successfully. Credentials have been sent to the ARU email address.'
        : emailError
          ? 'ARU account created but email failed to send. Please check email configuration or send credentials manually.'
          : 'ARU account created successfully. Credentials are provided below.',
      confirmation: {
        accountCreated: true,
        emailSent: emailSent,
        credentialsSent: emailSent,
      },
      user: {
        id: aruUser._id,
        email: aruUser.email,
        role: aruUser.role,
        roles: aruUser.roles,
        isActive: aruUser.isActive,
        createdAt: aruUser.createdAt,
      },
      emailSent,
      emailError: emailError || undefined,
      // Only include password in response if email failed or sendEmail is false
      credentials: (!emailSent && !sendEmail) ? {
        email,
        password: aruPassword,
        note: 'Please send these credentials securely to the ARU administrator.',
      } : emailSent ? {
        email,
        note: 'Credentials have been sent via email to the ARU administrator.',
      } : undefined,
    });
  } catch (error) {
    console.error('create ARU error:', error);

    // Handle duplicate email error
    if (error.code === 11000) {
      return res.status(400).json({
        message: 'User with this email already exists',
        error: 'DUPLICATE_EMAIL'
      });
    }

    res.status(500).json({
      message: 'server error',
      error: error.message
    });
  }
});

// get all courses
router.get('/courses', auth, requirePermission('read', 'course'), async (req, res) => {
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

// create new course
router.post('/courses', [
  auth,
  requirePermission('create', 'course'),
  body('courseName').trim().notEmpty().withMessage('Course name is required'),
  body('collegeName').trim().notEmpty().withMessage('College name is required'),
  body('level').optional().isIn(['Undergraduate', 'Postgraduate']).withMessage('Level must be Undergraduate or Postgraduate'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { courseName, collegeName, level = 'Undergraduate' } = req.body;

    // Check if course already exists
    const existingCourse = await Course.findOne({ courseName, collegeName });
    if (existingCourse) {
      return res.status(400).json({
        message: 'Course already exists in this college',
        course: {
          courseName: existingCourse.courseName,
          collegeName: existingCourse.collegeName,
        }
      });
    }

    const course = new Course({
      courseName,
      collegeName,
      level,
    });

    await course.save();

    res.status(201).json({
      success: true,
      message: 'Course created successfully',
      course: {
        id: course._id,
        courseName: course.courseName,
        collegeName: course.collegeName,
        level: course.level,
        createdAt: course.createdAt,
      },
    });
  } catch (error) {
    console.error('create course error:', error);

    // Handle duplicate course error
    if (error.code === 11000) {
      return res.status(400).json({
        message: 'Course already exists in this college',
        error: 'DUPLICATE_COURSE'
      });
    }

    res.status(500).json({
      message: 'server error',
      error: error.message
    });
  }
});

// get all course coordinators with their course assignments
router.get('/course-coordinators', auth, requirePermission('read', 'courseCoordinator'), async (req, res) => {
  try {
    const { search = '', courseId } = req.query;
    const query = { role: 'course-coordinator', removedAt: null };

    if (courseId) {
      query.course = courseId;
    }

    if (search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [
        { firstName: regex },
        { lastName: regex },
        { middleInitial: regex },
        { email: regex }
      ];
    }

    const courseCoordinators = await User.find(query)
      .populate('course', 'courseName collegeName level')
      .populate('courses', 'courseName collegeName level')
      .select('email role isActive createdAt course courses firstName lastName middleInitial')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      courseCoordinators: courseCoordinators.map(cc => {
        // Determine which courses to return (use courses array if exists, otherwise fall back to course)
        const assignedCourses = cc.courses && cc.courses.length > 0
          ? cc.courses
          : cc.course ? [cc.course] : [];

        return {
          id: cc._id,
          email: cc.email,
          role: cc.role,
          isActive: cc.isActive,
          createdAt: cc.createdAt,
          firstName: cc.firstName || '',
          lastName: cc.lastName || '',
          middleInitial: cc.middleInitial || '',
          course: cc.course ? {
            id: cc.course._id,
            courseName: cc.course.courseName,
            collegeName: cc.course.collegeName,
            level: cc.course.level,
          } : null,
          courses: assignedCourses.map(c => ({
            id: c._id,
            courseName: c.courseName,
            collegeName: c.collegeName,
            level: c.level,
          })),
        };
      }),
    });
  } catch (error) {
    console.error('Error fetching course coordinators:', error);
    res.status(500).json({
      message: 'Failed to fetch course coordinators',
      error: error.message
    });
  }
});

// ===== Two-Phase Locking (2PL) for Course Coordinator Editing =====

// Acquire an exclusive lock on a course coordinator record for editing.
// Only one user can hold the lock for a given coordinator at a time.
router.post('/course-coordinators/:id/lock', auth, authorize(['aru']), validateObjectId('id'), async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const coordinator = await User.findById(id);
    if (!coordinator || coordinator.role !== 'course-coordinator') {
      return res.status(404).json({
        message: 'Course coordinator not found',
        error: 'COORDINATOR_NOT_FOUND'
      });
    }

    const now = new Date();
    const ttlMinutes = 15; // Lock expires after 15 minutes
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000);

    // Check for existing non-expired lock - block even if it's the same user (prevents multiple tabs)
    const existing = await Lock.findOne({
      resourceType: 'course-coordinator',
      resourceId: coordinator._id,
      expiresAt: { $gt: now } // Only check non-expired locks
    }).populate('ownerId', 'firstName lastName email');

    if (existing) {
      const ownerName = existing.ownerId.firstName && existing.ownerId.lastName
        ? `${existing.ownerId.firstName} ${existing.ownerId.lastName}`
        : existing.ownerId.email;

      // Check if it's the same user trying to edit in another tab
      if (existing.ownerId._id.toString() === userId.toString()) {
        return res.status(409).json({
          success: false,
          message: 'This record is already being edited in another tab or window. Please close other tabs or wait for the lock to expire.',
          error: 'LOCK_HELD_BY_SAME_USER',
          lock: {
            ownerId: existing.ownerId._id,
            ownerName: ownerName,
            ownerEmail: existing.ownerId.email,
            expiresAt: existing.expiresAt,
          },
        });
      }

      // Different user trying to edit
      return res.status(409).json({
        success: false,
        message: `This record is currently being edited by ${ownerName}`,
        error: 'LOCK_HELD_BY_OTHER',
        lock: {
          ownerId: existing.ownerId._id,
          ownerName: ownerName,
          ownerEmail: existing.ownerId.email,
          expiresAt: existing.expiresAt,
        },
      });
    }

    // No active lock exists - create new one atomically
    // Use try-catch to handle race condition if another request creates lock simultaneously
    try {
      const lock = await Lock.create({
        resourceType: 'course-coordinator',
        resourceId: coordinator._id,
        ownerId: userId,
        acquiredAt: now,
        expiresAt: expiresAt
      });

      await lock.populate('ownerId', 'firstName lastName email');

      const ownerName = lock.ownerId.firstName && lock.ownerId.lastName
        ? `${lock.ownerId.firstName} ${lock.ownerId.lastName}`
        : lock.ownerId.email;

      return res.json({
        success: true,
        message: 'Lock acquired successfully',
        lock: {
          id: lock._id,
          ownerId: lock.ownerId._id,
          ownerName: ownerName,
          ownerEmail: lock.ownerId.email,
          acquiredAt: lock.acquiredAt,
          expiresAt: lock.expiresAt,
        },
      });
    } catch (error) {
      // Handle unique constraint violation (race condition - another request created lock)
      if (error.code === 11000) {
        // Re-check for existing lock
        const raceConditionLock = await Lock.findOne({
          resourceType: 'course-coordinator',
          resourceId: coordinator._id,
          expiresAt: { $gt: now }
        }).populate('ownerId', 'firstName lastName email');

        if (raceConditionLock) {
          const ownerName = raceConditionLock.ownerId.firstName && raceConditionLock.ownerId.lastName
            ? `${raceConditionLock.ownerId.firstName} ${raceConditionLock.ownerId.lastName}`
            : raceConditionLock.ownerId.email;

          if (raceConditionLock.ownerId._id.toString() === userId.toString()) {
            return res.status(409).json({
              success: false,
              message: 'This record is already being edited in another tab or window. Please close other tabs or wait for the lock to expire.',
              error: 'LOCK_HELD_BY_SAME_USER',
              lock: {
                ownerId: raceConditionLock.ownerId._id,
                ownerName: ownerName,
                ownerEmail: raceConditionLock.ownerId.email,
                expiresAt: raceConditionLock.expiresAt,
              },
            });
          }

          return res.status(409).json({
            success: false,
            message: `This record is currently being edited by ${ownerName}`,
            error: 'LOCK_HELD_BY_OTHER',
            lock: {
              ownerId: raceConditionLock.ownerId._id,
              ownerName: ownerName,
              ownerEmail: raceConditionLock.ownerId.email,
              expiresAt: raceConditionLock.expiresAt,
            },
          });
        }
      }

      console.error('Error acquiring course coordinator lock:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to acquire lock',
        error: error.message,
      });
    }
  } catch (error) {
    console.error('Error in lock acquisition route:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to acquire lock',
      error: error.message,
    });
  }
});

// Release a course coordinator lock held by the current user.
router.delete('/course-coordinators/:id/lock', auth, authorize(['aru']), validateObjectId('id'), async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const coordinator = await User.findById(id);
    if (!coordinator || coordinator.role !== 'course-coordinator') {
      return res.status(404).json({
        message: 'Course coordinator not found',
        error: 'COORDINATOR_NOT_FOUND'
      });
    }

    const lock = await Lock.findOne({
      resourceType: 'course-coordinator',
      resourceId: coordinator._id,
    });

    if (!lock) {
      return res.json({ success: true, message: 'No lock to release' });
    }

    if (lock.ownerId.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You do not own this lock',
        error: 'NOT_LOCK_OWNER',
      });
    }

    await Lock.deleteOne({ _id: lock._id });

    return res.json({
      success: true,
      message: 'Lock released successfully',
    });
  } catch (error) {
    console.error('Error releasing course coordinator lock:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to release lock',
      error: error.message,
    });
  }
});

// Check lock status for a course coordinator record.
router.get('/course-coordinators/:id/lock', auth, authorize(['aru']), validateObjectId('id'), async (req, res) => {
  try {
    const { id } = req.params;

    const coordinator = await User.findById(id);
    if (!coordinator || coordinator.role !== 'course-coordinator') {
      return res.status(404).json({
        message: 'Course coordinator not found',
        error: 'COORDINATOR_NOT_FOUND'
      });
    }

    const now = new Date();
    const lock = await Lock.findOne({
      resourceType: 'course-coordinator',
      resourceId: coordinator._id,
      expiresAt: { $gt: now }, // Only return non-expired locks
    }).populate('ownerId', 'firstName lastName email');

    if (!lock) {
      return res.json({
        success: true,
        locked: false,
        message: 'No active lock on this record',
      });
    }

    const ownerName = lock.ownerId.firstName && lock.ownerId.lastName
      ? `${lock.ownerId.firstName} ${lock.ownerId.lastName}`
      : lock.ownerId.email;

    return res.json({
      success: true,
      locked: true,
      lock: {
        ownerId: lock.ownerId._id,
        ownerName: ownerName,
        ownerEmail: lock.ownerId.email,
        acquiredAt: lock.acquiredAt,
        expiresAt: lock.expiresAt,
      },
    });
  } catch (error) {
    console.error('Error checking course coordinator lock:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to check lock status',
      error: error.message,
    });
  }
});

// update course coordinator
router.put('/course-coordinators/:id', [
  auth,
  authorize(['aru']),
  validateObjectId('id'),
  body('email').optional().isEmail().normalizeEmail(),
  body('courseId').optional().isMongoId().withMessage('Invalid course ID'),
  body('courseIds').optional().isArray().withMessage('courseIds must be an array'),
  body('courseIds.*').optional().isMongoId().withMessage('Each course ID must be valid'),
  body('isActive').optional().isBoolean(),
  body('password').optional().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('firstName').optional().trim().notEmpty().withMessage('First name cannot be empty if provided'),
  body('lastName').optional().trim().notEmpty().withMessage('Last name cannot be empty if provided'),
  body('middleInitial').optional().trim().isLength({ max: 1 }).withMessage('Middle initial must be a single character'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { email, courseId, courseIds, isActive, password, firstName, lastName, middleInitial } = req.body;
    const userId = req.user._id;

    // Find the course coordinator
    const coordinator = await User.findById(id);
    if (!coordinator || coordinator.role !== 'course-coordinator') {
      return res.status(404).json({
        message: 'Course coordinator not found',
        error: 'COORDINATOR_NOT_FOUND'
      });
    }

    // Check for active lock (2PL - Two-Phase Locking)
    const now = new Date();
    const lock = await Lock.findOne({
      resourceType: 'course-coordinator',
      resourceId: coordinator._id,
      expiresAt: { $gt: now }, // Only check non-expired locks
    }).populate('ownerId', 'firstName lastName email');

    if (lock && lock.ownerId._id.toString() !== userId.toString()) {
      const ownerName = lock.ownerId.firstName && lock.ownerId.lastName
        ? `${lock.ownerId.firstName} ${lock.ownerId.lastName}`
        : lock.ownerId.email;

      return res.status(409).json({
        message: `This record is currently being edited by ${ownerName}. Please wait until they finish editing.`,
        error: 'LOCK_HELD_BY_OTHER',
        lock: {
          ownerId: lock.ownerId._id,
          ownerName: ownerName,
          ownerEmail: lock.ownerId.email,
          expiresAt: lock.expiresAt,
        },
      });
    }

    // Verify required name fields are provided
    if (firstName !== undefined && (!firstName || !firstName.trim())) {
      return res.status(400).json({
        message: 'First name is required and cannot be empty',
        error: 'INVALID_FIRST_NAME'
      });
    }
    if (lastName !== undefined && (!lastName || !lastName.trim())) {
      return res.status(400).json({
        message: 'Last name is required and cannot be empty',
        error: 'INVALID_LAST_NAME'
      });
    }

    // If email is being updated, normalize and check for duplicates (across ALL users)
    if (email !== undefined) {
      const normalizedEmail = email.trim().toLowerCase();

      if (!normalizedEmail) {
        return res.status(400).json({
          message: 'Email is required and cannot be empty',
          error: 'INVALID_EMAIL'
        });
      }

      if (normalizedEmail !== coordinator.email) {
        const existingUser = await User.findOne({ email: normalizedEmail });
        if (existingUser && existingUser._id.toString() !== id) {
          return res.status(400).json({
            message: 'Email already exists for another user',
            error: 'DUPLICATE_EMAIL'
          });
        }
        coordinator.email = normalizedEmail;
      }
    }

    // If courses are being updated
    if (courseIds !== undefined) {
      // Multiple courses provided
      if (courseIds && courseIds.length > 0) {
        // Validate all courses exist
        const courses = await Course.find({ _id: { $in: courseIds } });
        if (courses.length !== courseIds.length) {
          return res.status(400).json({
            message: 'One or more courses not found',
            error: 'INVALID_COURSE'
          });
        }

        // Validate all courses belong to same collegeName (department)
        const collegeNames = [...new Set(courses.map(c => c.collegeName))];
        if (collegeNames.length > 1) {
          return res.status(400).json({
            message: 'All courses must belong to the same department/college',
            error: 'MIXED_DEPARTMENTS',
            details: {
              colleges: collegeNames,
              message: `Courses from different departments found: ${collegeNames.join(', ')}`
            }
          });
        }

        coordinator.courses = courseIds;
        coordinator.course = courseIds[0]; // First course for backward compatibility
      } else {
        coordinator.courses = [];
        coordinator.course = null;
      }
    } else if (courseId !== undefined) {
      // Single course provided (backward compatibility)
      if (courseId) {
        const course = await Course.findById(courseId);
        if (!course) {
          return res.status(400).json({
            message: 'Course not found',
            error: 'INVALID_COURSE'
          });
        }
        coordinator.course = courseId;
        coordinator.courses = [courseId]; // Update courses array too
      } else {
        coordinator.course = null;
        coordinator.courses = [];
      }
    }

    // Update isActive status
    if (isActive !== undefined) {
      coordinator.isActive = isActive;
    }

    // Update password if provided
    if (password) {
      coordinator.password = password; // Will be hashed by pre-save hook
    }

    // Update name fields if provided
    if (firstName !== undefined) {
      coordinator.firstName = firstName.trim() || null;
    }
    if (lastName !== undefined) {
      coordinator.lastName = lastName.trim() || null;
    }
    if (middleInitial !== undefined) {
      coordinator.middleInitial = middleInitial && middleInitial.trim()
        ? middleInitial.trim().toUpperCase()
        : null;
    }

    // Save to database and verify
    let savedCoordinator;
    try {
      await coordinator.save();

      // Verify save succeeded by checking if document exists and fields were updated
      savedCoordinator = await User.findById(id);
      if (!savedCoordinator) {
        throw new Error('Failed to update course coordinator in database');
      }

      console.log('Course coordinator updated successfully in database:', {
        id: savedCoordinator._id,
        email: savedCoordinator.email,
        firstName: savedCoordinator.firstName,
        lastName: savedCoordinator.lastName,
        middleInitial: savedCoordinator.middleInitial,
        isActive: savedCoordinator.isActive,
        courseId: savedCoordinator.course
      });
    } catch (saveError) {
      console.error('Database update error:', saveError);
      throw new Error(`Failed to update course coordinator: ${saveError.message}`);
    }

    // Populate courses on savedCoordinator for response
    await savedCoordinator.populate('course', 'courseName collegeName level');
    await savedCoordinator.populate('courses', 'courseName collegeName level');

    // Determine which courses to return (use courses array if exists, otherwise fall back to course)
    const assignedCourses = savedCoordinator.courses && savedCoordinator.courses.length > 0
      ? savedCoordinator.courses
      : savedCoordinator.course ? [savedCoordinator.course] : [];

    res.json({
      success: true,
      message: 'Course coordinator updated successfully',
      coordinator: {
        id: savedCoordinator._id,
        email: savedCoordinator.email,
        role: savedCoordinator.role,
        isActive: savedCoordinator.isActive,
        createdAt: savedCoordinator.createdAt,
        firstName: savedCoordinator.firstName || '',
        lastName: savedCoordinator.lastName || '',
        middleInitial: savedCoordinator.middleInitial || '',
        course: savedCoordinator.course ? {
          id: savedCoordinator.course._id,
          courseName: savedCoordinator.course.courseName,
          collegeName: savedCoordinator.course.collegeName,
          level: savedCoordinator.course.level,
        } : null,
        courses: assignedCourses.map(c => ({
          id: c._id,
          courseName: c.courseName,
          collegeName: c.collegeName,
          level: c.level,
        })),
      },
    });
  } catch (error) {
    console.error('Error updating course coordinator:', error);
    res.status(500).json({
      message: 'Failed to update course coordinator',
      error: error.message
    });
  }
});

// remove course coordinator
router.delete('/course-coordinators/:id', [
  auth,
  authorize(['aru']),
  validateObjectId('id'),
], async (req, res) => {
  try {
    const { id } = req.params;

    const coordinator = await User.findById(id);
    if (!coordinator || coordinator.role !== 'course-coordinator') {
      return res.status(404).json({
        message: 'Course coordinator not found',
        error: 'COORDINATOR_NOT_FOUND'
      });
    }

    await coordinator.deleteOne();

    res.json({
      success: true,
      message: 'Course coordinator removed successfully'
    });
  } catch (error) {
    console.error('Error removing course coordinator:', error);
    res.status(500).json({
      message: 'Failed to remove course coordinator',
      error: error.message
    });
  }
});

// create Course Coordinator user (ARU can create CC accounts)
router.post('/create-course-coordinator', [
  auth,
  requirePermission('create', 'courseCoordinator'),
  body('email').isEmail().normalizeEmail(),
  body('password').optional().isLength({ min: 6 }),
  body('sendEmail').optional().isBoolean(),
  body('courseId').optional().isMongoId().withMessage('Invalid course ID'),
  body('courseIds').optional().isArray().withMessage('courseIds must be an array'),
  body('courseIds.*').optional().isMongoId().withMessage('Each course ID must be valid'),
  body('firstName').trim().notEmpty().withMessage('First name is required'),
  body('lastName').trim().notEmpty().withMessage('Last name is required'),
  body('middleInitial').optional().trim().isLength({ max: 1 }).withMessage('Middle initial must be a single character'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password, sendEmail = true, courseId, courseIds, firstName, lastName, middleInitial } = req.body;

    // Determine which courses to assign
    let coursesToAssign = [];
    if (courseIds && courseIds.length > 0) {
      // Multiple courses provided
      coursesToAssign = courseIds;
    } else if (courseId) {
      // Single course provided (backward compatibility)
      coursesToAssign = [courseId];
    } else {
      return res.status(400).json({
        message: 'Either courseId or courseIds is required',
        error: 'COURSE_REQUIRED'
      });
    }

    // Validate all courses exist and belong to same college
    const courses = await Course.find({ _id: { $in: coursesToAssign } });
    if (courses.length !== coursesToAssign.length) {
      return res.status(400).json({
        message: 'One or more courses not found',
        error: 'INVALID_COURSE'
      });
    }

    // Validate all courses belong to same collegeName (department)
    const collegeNames = [...new Set(courses.map(c => c.collegeName))];
    if (collegeNames.length > 1) {
      return res.status(400).json({
        message: 'All courses must belong to the same department/college',
        error: 'MIXED_DEPARTMENTS',
        details: {
          colleges: collegeNames,
          message: `Courses from different departments found: ${collegeNames.join(', ')}`
        }
      });
    }

    const primaryCourse = courses[0];

    // Check if any user already exists with this email (regardless of role)
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      if (existingUser.role === 'course-coordinator' && existingUser.removedAt) {
        await existingUser.deleteOne();
      } else {
        return res.status(400).json({
          message: `A user with the email "${email}" already exists as a ${existingUser.role}. Please use a different email address.`,
          error: 'EMAIL_ALREADY_EXISTS',
          user: {
            email: existingUser.email,
            role: existingUser.role,
            isActive: existingUser.isActive,
          }
        });
      }
    }

    // Generate password if not provided
    const ccPassword = password || generatePassword(12);

    // Verify all required fields are present
    if (!firstName || !firstName.trim()) {
      return res.status(400).json({
        message: 'First name is required',
        error: 'MISSING_FIRST_NAME'
      });
    }
    if (!lastName || !lastName.trim()) {
      return res.status(400).json({
        message: 'Last name is required',
        error: 'MISSING_LAST_NAME'
      });
    }

    // Create Course Coordinator user
    const ccUser = new User({
      email,
      password: ccPassword, // Will be hashed automatically by pre-save hook
      role: 'course-coordinator',
      roles: ['course-coordinator'],
      course: coursesToAssign[0], // First course for backward compatibility
      courses: coursesToAssign, // All courses in array
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      middleInitial: middleInitial ? middleInitial.trim().toUpperCase() : null,
      isActive: true,
      requirePasswordChange: true, // Force password change on first login
      firstLoginCompleted: false,
    });

    // Save to database and verify
    try {
      await ccUser.save();

      // Verify save succeeded by checking if document exists
      const savedUser = await User.findById(ccUser._id);
      if (!savedUser) {
        throw new Error('Failed to save course coordinator to database');
      }

      console.log('Course coordinator saved successfully to database:', {
        id: savedUser._id,
        email: savedUser.email,
        firstName: savedUser.firstName,
        lastName: savedUser.lastName,
        middleInitial: savedUser.middleInitial,
        courseId: savedUser.course
      });
    } catch (saveError) {
      console.error('Database save error:', saveError);
      throw new Error(`Failed to save course coordinator: ${saveError.message}`);
    }

    // Send invitation email if requested
    let emailSent = false;
    let emailError = null;

    if (sendEmail) {
      try {
        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
        // Use course coordinator invitation email template with course assignment
        // For email, use primary course info
        const emailResult = await sendCourseCoordinatorInvitation(
          email,
          ccPassword,
          primaryCourse.courseName,
          primaryCourse.collegeName,
          frontendUrl
        );

        if (emailResult.success) {
          emailSent = true;
          console.log('Course Coordinator invitation email sent successfully to:', email);
        } else {
          emailError = emailResult.error;
          console.error('Failed to send Course Coordinator invitation email:', emailResult.error);
          emailError = emailResult.error;
        }
      } catch (emailErr) {
        emailError = emailErr.message;
        console.error('Error sending Course Coordinator invitation email:', {
          error: emailErr.message,
          stack: emailErr.stack,
          email,
          course: course.courseName
        });
      }
    }

    res.status(201).json({
      success: true,
      message: emailSent
        ? 'Course Coordinator account created and invitation email sent successfully. Credentials have been sent to the Course Coordinator email address.'
        : emailError
          ? 'Course Coordinator account created but email failed to send. Please check email configuration or send credentials manually.'
          : 'Course Coordinator account created successfully. Credentials are provided below.',
      confirmation: {
        accountCreated: true,
        emailSent: emailSent,
        credentialsSent: emailSent,
      },
      user: {
        id: ccUser._id,
        email: ccUser.email,
        role: ccUser.role,
        roles: ccUser.roles,
        firstName: ccUser.firstName || '',
        lastName: ccUser.lastName || '',
        middleInitial: ccUser.middleInitial || '',
        course: {
          id: primaryCourse._id,
          courseName: primaryCourse.courseName,
          collegeName: primaryCourse.collegeName,
        },
        courses: courses.map(c => ({
          id: c._id,
          courseName: c.courseName,
          collegeName: c.collegeName,
          level: c.level,
        })),
        isActive: ccUser.isActive,
        createdAt: ccUser.createdAt,
      },
      emailSent,
      emailError: emailError || undefined,
      // Only include password in response if email failed or sendEmail is false
      credentials: (!emailSent && !sendEmail) ? {
        email,
        password: ccPassword,
        note: 'Please send these credentials securely to the Course Coordinator.',
      } : emailSent ? {
        email,
        note: 'Credentials have been sent via email to the Course Coordinator.',
      } : undefined,
    });
  } catch (error) {
    console.error('create Course Coordinator error:', error);

    // Handle duplicate email error
    if (error.code === 11000) {
      return res.status(400).json({
        message: 'User with this email already exists',
        error: 'DUPLICATE_EMAIL'
      });
    }

    res.status(500).json({
      message: 'server error',
      error: error.message
    });
  }
});

// resend ARU invitation email
router.post('/resend-aru-invitation', [
  auth,
  authorize(['aru']),
  body('email').isEmail().normalizeEmail(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email } = req.body;

    // Find ARU user
    const aruUser = await User.findOne({ email, role: 'aru' });
    if (!aruUser) {
      return res.status(404).json({ message: 'ARU user not found' });
    }

    // Note: We cannot retrieve the original password as it's hashed
    // Options: generate new password or send reset link
    // For now, we'll send a password reset link instead
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

    // Generate password reset token
    const resetToken = aruUser.generatePasswordResetToken();
    await aruUser.save();

    // Use password reset email function instead
    const { sendPasswordResetEmail } = require('../utils/emailService');
    const emailResult = await sendPasswordResetEmail(email, resetToken, frontendUrl);

    if (emailResult.success) {
      res.json({
        success: true,
        message: 'Password reset link sent to ARU user email',
        note: 'The user can reset their password using the link sent to their email',
      });
    } else {
      res.status(500).json({
        success: false,
        message: 'Failed to send email',
        error: emailResult.error,
      });
    }
  } catch (error) {
    console.error('resend ARU invitation error:', error);
    res.status(500).json({ message: 'server error', error: error.message });
  }
});

// Document Request Routes

// get all document requests with filters
router.get('/document-requests', auth, authorize(['aru']), async (req, res) => {
  try {
    const { status, page = 1, limit = 10, search = '' } = req.query;

    let query = {};

    // Filter by status - only apply filter if status is provided and not 'all'
    if (status && status !== 'all' && status !== 'undefined') {
      query.status = status;
    }

    // Search filter
    if (search) {
      query.$or = [
        { documentName: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    const documentRequests = await DocumentRequest.find(query)
      .populate('alumniId', 'personalInfo.firstName personalInfo.lastName personalInfo.email academicInfo.studentId')
      .populate('reviewedBy', 'email')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await DocumentRequest.countDocuments(query);

    res.json({
      documentRequests,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total,
    });
  } catch (error) {
    console.error('get document requests error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// send document to ACC (ARU sends file to coordinator)
router.put('/document-requests/:id/send-to-acc', [
  auth,
  authorize(['aru']),
  validateObjectId('id')
], documentUpload.single('documentFile'), async (req, res) => {
  try {
    const { reviewNotes, documentFile: documentFileUrl } = req.body;

    // Validate review notes if provided
    if (reviewNotes && reviewNotes.length > 500) {
      return res.status(400).json({ message: 'Review notes must be 500 characters or less' });
    }

    let documentFile = documentFileUrl; // Use URL if provided

    // If file is uploaded, upload to Cloudinary
    if (req.file) {
      try {
        const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
        const apiKey = process.env.CLOUDINARY_API_KEY;
        const apiSecret = process.env.CLOUDINARY_API_SECRET;

        if (!cloudName || !apiKey || !apiSecret) {
          return res.status(503).json({
            message: 'File upload service is not configured. Please contact the administrator.',
            error: 'Cloudinary credentials are missing'
          });
        }

        // Extract file extension from original filename
        const originalFilename = req.file.originalname || 'document';
        const fileExtension = originalFilename.match(/\.([^.]+)$/)?.[1]?.toLowerCase() || 'pdf';

        const uploadResult = await uploadDocument(
          req.file.buffer,
          'document-requests',
          `doc-${req.params.id}-${Date.now()}.${fileExtension}`,
          { originalFilename: originalFilename }
        );
        documentFile = uploadResult.url;
      } catch (uploadError) {
        console.error('Error uploading document to Cloudinary:', uploadError);
        return res.status(500).json({
          message: 'Failed to upload document file',
          error: uploadError.message
        });
      }
    }

    if (!documentFile) {
      return res.status(400).json({ message: 'Document file is required (either upload a file or provide a URL)' });
    }
    const documentRequest = await DocumentRequest.findById(req.params.id)
      .populate({
        path: 'alumniId',
        populate: { path: 'userId', select: 'email firstName lastName' }
      })
      .populate('alumniId');

    if (!documentRequest) {
      return res.status(404).json({ message: 'Document request not found' });
    }

    if (documentRequest.status !== 'acc_approved') {
      return res.status(400).json({
        message: 'Document request must be approved by ACC first',
        currentStatus: documentRequest.status
      });
    }

    const alumni = documentRequest.alumniId;

    // Update request status
    documentRequest.status = 'aru_sent';
    documentRequest.documentFile = documentFile;
    documentRequest.aruSentAt = new Date();
    documentRequest.aruSentBy = req.user._id;
    if (reviewNotes) {
      documentRequest.reviewNotes = reviewNotes;
    }
    await documentRequest.save();

    // Find the course coordinator who approved this request
    const coordinator = await User.findById(documentRequest.reviewedBy)
      .populate('course', 'courseName collegeName');

    if (coordinator) {
      // Notify ACC that ARU has sent the file
      const notification = await Notification.create({
        userId: coordinator._id,
        title: 'Document Ready from ARU',
        content: `The document ${documentRequest.documentName} requested by ${alumni.personalInfo?.firstName || ''} ${alumni.personalInfo?.lastName || ''} has been sent by ARU and is ready for you to forward to the alumni.`,
        type: 'general'
      });

      const getUnreadCountForUser = async (userId) => {
        return Notification.countDocuments({
          userId,
          isRead: false,
          isArchived: false
        });
      };

      emitNotification(coordinator._id.toString(), {
        _id: notification._id,
        title: notification.title,
        content: notification.content,
        type: notification.type,
        isRead: notification.isRead,
        createdAt: notification.createdAt
      });
      emitUnreadCountUpdate(coordinator._id.toString(), await getUnreadCountForUser(coordinator._id));

      if (coordinator.email) {
        await sendNotificationEmail(
          coordinator.email,
          'Document Ready from ARU',
          `<p>Hello ${coordinator.firstName || 'Coordinator'},</p>
           <p>The document <strong>${documentRequest.documentName}</strong> requested by ${alumni.personalInfo?.firstName || ''} ${alumni.personalInfo?.lastName || ''} has been sent by ARU.</p>
           <p>Please log in to your coordinator dashboard to forward it to the alumni.</p>`
        ).catch(err => console.error('Error sending coordinator notification email:', err));
      }
    }

    // Log activity
    await ActivityLog.create({
      alumniId: documentRequest.alumniId,
      action: 'document_sent_to_acc',
      description: `Document "${documentRequest.documentName}" sent to ACC by ARU`,
      metadata: { documentRequestId: documentRequest._id, documentType: documentRequest.documentType },
    });

    res.json({
      success: true,
      message: 'Document sent to ACC successfully',
      documentRequest
    });
  } catch (error) {
    console.error('send document to ACC error:', error);
    res.status(500).json({
      message: error.message || 'Server error occurred',
      error: error.message
    });
  }
});

// approve document request (ARU approves pending requests - sets to acc_approved)
router.put('/document-requests/:id/approve', auth, authorize(['aru']), validateObjectId('id'), async (req, res) => {
  try {
    const { reviewNotes } = req.body;
    const documentRequest = await DocumentRequest.findById(req.params.id)
      .populate({
        path: 'alumniId',
        populate: { path: 'userId', select: 'email firstName lastName' }
      });

    if (!documentRequest) {
      return res.status(404).json({ message: 'Document request not found' });
    }

    // Only allow approving pending requests
    if (documentRequest.status !== 'pending') {
      return res.status(400).json({
        message: 'Only pending document requests can be approved',
        currentStatus: documentRequest.status
      });
    }

    documentRequest.status = 'acc_approved';
    documentRequest.accApprovedAt = new Date();
    documentRequest.reviewedAt = new Date();
    documentRequest.reviewedBy = req.user._id;
    if (reviewNotes) {
      documentRequest.reviewNotes = reviewNotes;
    }

    await documentRequest.save();

    // Log activity (non-blocking - don't fail if this fails)
    try {
      await ActivityLog.create({
        alumniId: documentRequest.alumniId,
        action: 'document_approved',
        description: `Document request "${documentRequest.documentName}" approved by ARU`,
        metadata: { documentRequestId: documentRequest._id, documentType: documentRequest.documentType },
      });
    } catch (logError) {
      console.error('Error creating activity log (non-blocking):', logError);
      // Continue even if activity log fails
    }

    res.json({ message: 'Document request approved successfully', documentRequest });
  } catch (error) {
    console.error('approve document request error:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({
      message: error.message || 'Server error occurred',
      error: error.message
    });
  }
});

// block/decline document request
router.put('/document-requests/:id/block', auth, authorize(['aru']), validateObjectId('id'), async (req, res) => {
  try {
    const { reviewNotes } = req.body;
    const documentRequest = await DocumentRequest.findById(req.params.id)
      .populate({
        path: 'alumniId',
        populate: { path: 'userId', select: 'email firstName lastName' }
      });

    if (!documentRequest) {
      return res.status(404).json({ message: 'Document request not found' });
    }

    documentRequest.status = 'blocked';
    documentRequest.reviewedAt = new Date();
    documentRequest.reviewedBy = req.user._id;
    if (reviewNotes) {
      documentRequest.reviewNotes = reviewNotes;
    }

    await documentRequest.save();

    // Log activity
    await ActivityLog.create({
      alumniId: documentRequest.alumniId,
      action: 'document_blocked',
      description: `Document request "${documentRequest.documentName}" declined`,
      metadata: { documentRequestId: documentRequest._id, documentType: documentRequest.documentType },
    });

    // Notify alumni that request was declined
    const alumni = documentRequest.alumniId;
    if (alumni && alumni.userId) {
      const notification = await Notification.create({
        userId: alumni.userId._id,
        title: 'Document Request Declined',
        content: `Your document request for "${documentRequest.documentName}" has been declined by ARU.${reviewNotes ? ` Reason: ${reviewNotes}` : ''}`,
        type: 'general'
      });

      const getUnreadCountForUser = async (userId) => {
        return Notification.countDocuments({
          userId,
          isRead: false,
          isArchived: false
        });
      };

      emitNotification(alumni.userId._id.toString(), {
        _id: notification._id,
        title: notification.title,
        content: notification.content,
        type: notification.type,
        isRead: notification.isRead,
        createdAt: notification.createdAt
      });
      emitUnreadCountUpdate(alumni.userId._id.toString(), await getUnreadCountForUser(alumni.userId._id));

      // Send email notification
      if (alumni.userId.email) {
        await sendNotificationEmail(
          alumni.userId.email,
          'Document Request Declined',
          `<p>Hello ${alumni.personalInfo?.firstName || 'Alumni'},</p>
           <p>We regret to inform you that your document request for <strong>${documentRequest.documentName}</strong> has been declined by ARU.</p>
           ${reviewNotes ? `<p><strong>Reason:</strong> ${reviewNotes}</p>` : ''}
           <p>If you have any questions, please contact the ARU office.</p>`
        ).catch(err => console.error('Error sending decline notification email:', err));
      }
    }

    res.json({ message: 'Document request declined successfully', documentRequest });
  } catch (error) {
    console.error('decline document request error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// delete document request
router.delete('/document-requests/:id', auth, authorize(['aru']), validateObjectId('id'), async (req, res) => {
  try {
    const documentRequest = await DocumentRequest.findById(req.params.id);

    if (!documentRequest) {
      return res.status(404).json({ message: 'Document request not found' });
    }

    // Mark as deleted instead of actually deleting
    documentRequest.status = 'deleted';
    documentRequest.reviewedAt = new Date();
    documentRequest.reviewedBy = req.user._id;

    await documentRequest.save();

    // Log activity
    await ActivityLog.create({
      alumniId: documentRequest.alumniId,
      action: 'document_deleted',
      description: `Document request "${documentRequest.documentName}" deleted`,
      metadata: { documentRequestId: documentRequest._id, documentType: documentRequest.documentType },
    });

    res.json({ message: 'Document request deleted successfully' });
  } catch (error) {
    console.error('delete document request error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Generate PDF for approved document request - REMOVED (pdfkit dependency removed)
router.get('/document-requests/:id/pdf', auth, authorize(['aru', 'alumni']), validateObjectId('id'), async (req, res) => {
  try {
    return res.status(501).json({ message: 'PDF generation is not available. pdfkit has been removed.' });
  } catch (error) {
    console.error('Error generating PDF:', error);
    res.status(500).json({ message: 'Failed to generate PDF', error: error.message });
  }
});

// Generate alumni report PDF - REMOVED (pdfkit dependency removed)
router.get('/alumni-report/pdf', auth, authorize(['aru']), async (req, res) => {
  try {
    return res.status(501).json({ message: 'PDF generation is not available. pdfkit has been removed.' });
  } catch (error) {
    console.error('Error generating alumni report:', error);
    res.status(500).json({ message: 'Failed to generate report', error: error.message });
  }
});

// Generate dashboard statistics PDF - REMOVED (pdfkit dependency removed)
router.get('/dashboard-statistics/pdf', auth, authorize(['aru']), async (req, res) => {
  try {
    return res.status(501).json({ message: 'PDF generation is not available. pdfkit has been removed.' });
  } catch (error) {
    console.error('Error generating dashboard statistics PDF:', error);
    res.status(500).json({ message: 'Failed to generate report', error: error.message });
  }
});

// ========== ARU NOTIFICATIONS ENDPOINTS ==========

// get all notifications for ARU
router.get('/aru/notifications', auth, authorize(['aru']), async (req, res) => {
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
    console.error('get ARU notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// mark notification as read/unread for ARU
router.put('/aru/notifications/:id/read', auth, authorize(['aru']), async (req, res) => {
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
    console.error('update ARU notification read status error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// mark all notifications as read for ARU
router.put('/aru/notifications/mark-all-read', auth, authorize(['aru']), async (req, res) => {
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
    console.error('mark all ARU notifications read error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// archive notification for ARU
router.put('/aru/notifications/:id/archive', auth, authorize(['aru']), async (req, res) => {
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
    console.error('archive ARU notification error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// unarchive notification for ARU
router.put('/aru/notifications/:id/unarchive', auth, authorize(['aru']), async (req, res) => {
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
    console.error('unarchive ARU notification error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get archived notifications for ARU
router.get('/aru/notifications/archived', auth, authorize(['aru']), async (req, res) => {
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
    console.error('get archived ARU notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// archive all notifications for ARU
router.put('/aru/notifications/archive-all', auth, authorize(['aru']), async (req, res) => {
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
    console.error('archive all ARU notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// delete/archive notification for ARU (kept for backward compatibility)
router.delete('/aru/notifications/:id', auth, authorize(['aru']), async (req, res) => {
  try {
    const { id } = req.params;
    const { archive = false } = req.query;

    const notification = await Notification.findOne({
      _id: id,
      userId: req.user._id
    });

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    if (archive === 'true') {
      notification.isArchived = true;
      await notification.save();
      res.json({ message: 'Notification archived', notification });
    } else {
      await Notification.deleteOne({ _id: id });
      res.json({ message: 'Notification deleted' });
    }
  } catch (error) {
    console.error('delete ARU notification error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get unread count for ARU
router.get('/aru/notifications/unread-count', auth, authorize(['aru']), async (req, res) => {
  try {
    const count = await Notification.countDocuments({
      userId: req.user._id,
      isRead: false,
      isArchived: false
    });

    res.json({ unreadCount: count });
  } catch (error) {
    console.error('get ARU unread count error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// delete all notifications for ARU
router.delete('/aru/notifications/delete-all', auth, authorize(['aru']), async (req, res) => {
  try {
    const { archived = false } = req.query;

    const query = {
      userId: req.user._id,
      isArchived: archived === 'true'
    };

    const result = await Notification.deleteMany(query);

    res.json({
      message: `All ${archived === 'true' ? 'archived' : 'active'} notifications deleted`,
      count: result.deletedCount
    });
  } catch (error) {
    console.error('delete all ARU notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// mute all notifications (mark all as read) for ARU
router.put('/aru/notifications/mute-all', auth, authorize(['aru']), async (req, res) => {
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
    console.error('mute all ARU notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// mute/unmute notifications for ARU (stored in User model)
router.put('/aru/notifications/mute', auth, authorize(['aru']), async (req, res) => {
  try {
    const { muted } = req.body;

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.notificationsMuted = muted !== undefined ? muted : false;
    await user.save();

    res.json({
      message: muted ? 'Notifications muted' : 'Notifications unmuted',
      notificationsMuted: user.notificationsMuted
    });
  } catch (error) {
    console.error('mute ARU notifications error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get notification mute status for ARU
router.get('/aru/notifications/mute-status', auth, authorize(['aru']), async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.json({ notificationsMuted: false });
    }

    res.json({
      notificationsMuted: user.notificationsMuted || false
    });
  } catch (error) {
    console.error('get ARU mute status error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// ========== ARU SETTINGS ENDPOINTS ==========

// get settings data for ARU
router.get('/aru/settings', auth, authorize(['aru']), async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');

    res.json({
      user: {
        email: user.email,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error('get ARU settings error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// update email address for ARU
router.put('/aru/settings/email', [
  auth,
  authorize(['aru']),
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
    console.error('update ARU email error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get ARU profile
router.get('/aru/profile', auth, authorize(['aru']), async (req, res) => {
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
    console.error('get ARU profile error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// update ARU profile
router.put('/aru/profile', [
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
        return res.status(400).json({ message: 'Email address is already in use' });
      }
      user.email = email.trim().toLowerCase();
    }

    await user.save();

    const updatedUser = await User.findById(req.user._id).select('-password');

    res.json({
      success: true,
      message: 'Profile updated successfully',
      profile: {
        email: updatedUser.email,
        firstName: updatedUser.firstName || '',
        lastName: updatedUser.lastName || '',
        middleInitial: updatedUser.middleInitial || '',
        createdAt: updatedUser.createdAt,
        lastLoginAt: updatedUser.lastLoginAt,
        isActive: updatedUser.isActive,
      },
    });
  } catch (error) {
    console.error('update ARU profile error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

module.exports = router;
