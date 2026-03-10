const express = require('express');
const { body, validationResult } = require('express-validator');
const PDFDocument = require('pdfkit');
const Alumni = require('../models/Alumni');
const User = require('../models/User');
const Course = require('../models/Course');
const Lock = require('../models/Lock');
const DocumentRequest = require('../models/DocumentRequest');
const Notification = require('../models/Notification');
const { auth, authorize, requirePermission } = require('../middleware/auth');
const validateObjectId = require('../middleware/validateId');
const { emitNotification, emitUnreadCountUpdate } = require('../utils/notificationService');
const { sendNotificationEmail } = require('../utils/emailService');

const router = express.Router();

// Helper function to match alumni major to course name (case-insensitive)
// This is a fallback for alumni that don't have a course reference yet
const matchAlumniToCourse = (alumniMajor, courseName) => {
  if (!alumniMajor || !courseName) return false;
  return alumniMajor.toLowerCase().trim() === courseName.toLowerCase().trim();
};

const formatCoordinatorRequest = (request) => ({
  id: request._id,
  documentType: request.documentType,
  documentName: request.documentName,
  description: request.description,
  status: request.status,
  requestedAt: request.requestedAt,
  reviewedAt: request.reviewedAt,
  reviewNotes: request.reviewNotes,
  documentFile: request.documentFile,
  accApprovedAt: request.accApprovedAt,
  aruSentAt: request.aruSentAt,
  aruSentBy: request.aruSentBy,
  accForwardedAt: request.accForwardedAt,
  alumni: request.alumniId ? {
    id: request.alumniId._id,
    firstName: request.alumniId.personalInfo?.firstName,
    lastName: request.alumniId.personalInfo?.lastName,
    studentId: request.alumniId.academicInfo?.studentId,
    email: request.alumniId.userId?.email || null,
    lastLogin: request.alumniId.lastLogin || request.alumniId.userId?.lastLoginAt || null
  } : null
});

const getUnreadCountForUser = async (userId) => {
  return Notification.countDocuments({
    userId,
    isRead: false,
    isArchived: false
  });
};

// ===== Course Coordinator Profile =====

// Get course coordinator profile
router.get('/profile', auth, authorize(['course-coordinator']), async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');

    if (!user || user.role !== 'course-coordinator') {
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
        isActive: user.isActive
      }
    });
  } catch (error) {
    console.error('get course coordinator profile error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Update course coordinator profile
router.put('/profile', [
  auth,
  authorize(['course-coordinator']),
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

    if (!user || user.role !== 'course-coordinator') {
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
        isActive: updatedUser.isActive
      }
    });
  } catch (error) {
    console.error('update course coordinator profile error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Get dashboard statistics for assigned course
// Access Control: Only course coordinators with an assigned course can access
// Each coordinator can only see alumni from their assigned course(s)
router.get('/dashboard', auth, authorize(['acc', 'course-coordinator']), async (req, res) => {
  try {
    const { courseId } = req.query; // Optional filter for specific course

    // Get user with populated courses - verify user is active
    const user = await User.findById(req.user._id)
      .populate('course', 'courseName collegeName level')
      .populate('courses', 'courseName collegeName level');

    // Access Control Check 1: Verify user is a course coordinator
    if (!user || (user.role !== 'course-coordinator' && user.role !== 'acc')) {
      return res.status(403).json({
        message: 'Access denied. Invalid user role.',
        error: 'ACCESS_DENIED'
      });
    }

    // Access Control Check 2: Verify coordinator is active
    if (!user.isActive) {
      return res.status(403).json({
        message: 'Access denied. Your account has been deactivated.',
        error: 'ACCOUNT_DEACTIVATED'
      });
    }

    // Determine assigned courses (use courses array if exists, otherwise fall back to course field)
    const assignedCourses = user.courses && user.courses.length > 0
      ? user.courses
      : user.course ? [user.course] : [];

    // Access Control Check 3: Verify coordinator has at least one course assigned
    if (assignedCourses.length === 0) {
      return res.status(403).json({
        message: 'Access denied. No course assigned to this coordinator.',
        error: 'NO_COURSE_ASSIGNED'
      });
    }

    // If courseId filter is provided and not "all", validate and filter to that course
    let coursesToQuery = assignedCourses;
    if (courseId && courseId !== 'all') {
      const filteredCourse = assignedCourses.find(c => c._id.toString() === courseId);
      if (!filteredCourse) {
        return res.status(403).json({
          message: 'Access denied. Course not assigned to this coordinator.',
          error: 'COURSE_NOT_ASSIGNED'
        });
      }
      coursesToQuery = [filteredCourse];
    }

    // Build query to find alumni from all assigned courses (or filtered course)
    const courseIds = coursesToQuery.map(c => c._id);
    const courseNames = coursesToQuery.map(c => c.courseName);

    // Access Control Check 4: Filter alumni by assigned course(s)
    const allAlumni = await Alumni.find({
      $or: [
        { course: { $in: courseIds } }, // Direct course reference (preferred method)
        ...courseNames.map(courseName => ({ 'academicInfo.major': { $regex: new RegExp(`^${courseName}$`, 'i') } })) // Fallback: match by major
      ]
    }).populate('userId', 'email isActive');

    const courseAlumni = allAlumni;

    // Calculate statistics
    const total = courseAlumni.length;
    const verified = courseAlumni.filter(alumni =>
      alumni.isProfileComplete && alumni.userId?.isActive
    ).length;
    const blocked = courseAlumni.filter(alumni =>
      !alumni.userId?.isActive
    ).length;
    const pending = courseAlumni.filter(alumni =>
      !alumni.isProfileComplete
    ).length;

    res.json({
      success: true,
      course: assignedCourses[0] ? {
        id: assignedCourses[0]._id.toString(),
        courseName: assignedCourses[0].courseName,
        collegeName: assignedCourses[0].collegeName,
        level: assignedCourses[0].level,
      } : null,
      courses: assignedCourses.map(c => ({
        id: c._id.toString(),
        courseName: c.courseName,
        collegeName: c.collegeName,
        level: c.level,
      })),
      statistics: {
        total,
        verified,
        blocked,
        pending,
      },
    });
  } catch (error) {
    console.error('Error fetching course coordinator dashboard:', error);
    res.status(500).json({
      message: 'Failed to fetch dashboard data',
      error: error.message
    });
  }
});

// Get alumni list filtered by assigned course
// Access Control: Only course coordinators with an assigned course can access
// Each coordinator can only see alumni from their assigned course(s)
router.get('/alumni', auth, authorize(['acc', 'course-coordinator']), async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      searchField = 'all',
      statusFilter = 'all',
      sortBy = 'createdAt',
      sortOrder = 'desc',
      courseId // Optional filter for specific course
    } = req.query;

    // Get user with populated courses
    const user = await User.findById(req.user._id)
      .populate('course', 'courseName collegeName level')
      .populate('courses', 'courseName collegeName level');

    // Access Control Check 1: Verify user is a course coordinator
    if (!user || (user.role !== 'course-coordinator' && user.role !== 'acc')) {
      return res.status(403).json({
        message: 'Access denied. Invalid user role.',
        error: 'ACCESS_DENIED'
      });
    }

    // Access Control Check 2: Verify coordinator is active
    if (!user.isActive) {
      return res.status(403).json({
        message: 'Access denied. Your account has been deactivated.',
        error: 'ACCOUNT_DEACTIVATED'
      });
    }

    // Determine assigned courses (use courses array if exists, otherwise fall back to course field)
    const assignedCourses = user.courses && user.courses.length > 0
      ? user.courses
      : user.course ? [user.course] : [];

    // Access Control Check 3: Verify coordinator has at least one course assigned
    if (assignedCourses.length === 0) {
      return res.status(403).json({
        message: 'Access denied. No course assigned to this coordinator.',
        error: 'NO_COURSE_ASSIGNED'
      });
    }

    // If courseId filter is provided and not "all", validate and filter to that course
    let coursesToQuery = assignedCourses;
    if (courseId && courseId !== 'all') {
      const filteredCourse = assignedCourses.find(c => c._id.toString() === courseId);
      if (!filteredCourse) {
        return res.status(403).json({
          message: 'Access denied. Course not assigned to this coordinator.',
          error: 'COURSE_NOT_ASSIGNED'
        });
      }
      coursesToQuery = [filteredCourse];
    }

    // Build base query - filter by course reference(s) or major match
    const courseIds = coursesToQuery.map(c => c._id);
    const courseNames = coursesToQuery.map(c => c.courseName);

    const courseQuery = {
      $or: [
        { course: { $in: courseIds } }, // Direct course reference (preferred)
        ...courseNames.map(courseName => ({ 'academicInfo.major': { $regex: new RegExp(`^${courseName}$`, 'i') } })) // Fallback: match by major
      ]
    };

    // Build search query
    let searchQuery = {};
    if (search) {
      const searchRegex = { $regex: search, $options: 'i' };
      if (searchField === 'all') {
        searchQuery.$or = [
          { 'personalInfo.firstName': searchRegex },
          { 'personalInfo.lastName': searchRegex },
          { 'academicInfo.studentId': searchRegex },
          { 'personalInfo.phone': searchRegex },
        ];
      } else if (searchField === 'name') {
        searchQuery.$or = [
          { 'personalInfo.firstName': searchRegex },
          { 'personalInfo.lastName': searchRegex },
        ];
      } else if (searchField === 'studentId') {
        searchQuery['academicInfo.studentId'] = searchRegex;
      } else if (searchField === 'phone') {
        searchQuery['personalInfo.phone'] = searchRegex;
      }
    }

    // Combine queries
    let query = { ...courseQuery };
    if (Object.keys(searchQuery).length > 0) {
      query.$and = [courseQuery, searchQuery];
    }

    // Get alumni matching course and search criteria
    let courseAlumni = await Alumni.find(query).populate('userId', 'email isActive');

    // Apply status filter
    if (statusFilter !== 'all') {
      if (statusFilter === 'verified') {
        courseAlumni = courseAlumni.filter(alumni =>
          alumni.isProfileComplete && alumni.userId?.isActive
        );
      } else if (statusFilter === 'pending') {
        courseAlumni = courseAlumni.filter(alumni => !alumni.isProfileComplete);
      } else if (statusFilter === 'blocked') {
        courseAlumni = courseAlumni.filter(alumni => !alumni.userId?.isActive);
      } else if (statusFilter === 'archived') {
        courseAlumni = courseAlumni.filter(alumni => alumni.isArchived);
      }
    }

    // Sort alumni
    const sortField = sortBy || 'createdAt';
    const sortDirection = sortOrder === 'asc' ? 1 : -1;

    courseAlumni.sort((a, b) => {
      let aValue, bValue;

      if (sortField === 'name') {
        aValue = `${a.personalInfo?.firstName || ''} ${a.personalInfo?.lastName || ''}`.toLowerCase();
        bValue = `${b.personalInfo?.firstName || ''} ${b.personalInfo?.lastName || ''}`.toLowerCase();
      } else if (sortField === 'email') {
        aValue = a.userId?.email?.toLowerCase() || '';
        bValue = b.userId?.email?.toLowerCase() || '';
      } else {
        aValue = a[sortField] || a.createdAt;
        bValue = b[sortField] || b.createdAt;
      }

      if (aValue < bValue) return -1 * sortDirection;
      if (aValue > bValue) return 1 * sortDirection;
      return 0;
    });

    // Paginate
    const total = courseAlumni.length;
    const totalPages = Math.ceil(total / limit);
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    const paginatedAlumni = courseAlumni.slice(startIndex, endIndex);

    // Import calculateProfileProgress to ensure isProfileComplete is accurate
    const { calculateProfileProgress } = require('../utils/profileProgress');
    
    // Format response and ensure isProfileComplete is accurate based on actual progress
    const alumniList = await Promise.all(paginatedAlumni.map(async (alumni) => {
      // Recalculate progress to ensure accuracy
      const { progress } = calculateProfileProgress(alumni);
      const isActuallyComplete = progress.overall === 100;
      
      // If profile is actually 100% complete but isProfileComplete is false, update it
      if (isActuallyComplete && !alumni.isProfileComplete) {
        alumni.isProfileComplete = true;
        await alumni.save();
      }
      // If profile is NOT actually 100% complete but isProfileComplete is true, update it
      else if (!isActuallyComplete && alumni.isProfileComplete) {
        alumni.isProfileComplete = false;
        await alumni.save();
      }
      
      return {
        id: alumni._id,
        userId: alumni.userId?._id,
        email: alumni.userId?.email,
        firstName: alumni.personalInfo?.firstName,
        lastName: alumni.personalInfo?.lastName,
        studentId: alumni.academicInfo?.studentId,
        phone: alumni.personalInfo?.phone,
        degree: alumni.academicInfo?.degree,
        major: alumni.academicInfo?.major,
        graduationYear: alumni.academicInfo?.graduationYear,
        isProfileComplete: alumni.isProfileComplete,
        isActive: alumni.userId?.isActive,
        isArchived: alumni.isArchived,
        createdAt: alumni.createdAt,
      };
    }));

    res.json({
      success: true,
      alumni: alumniList,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        total,
        limit: parseInt(limit),
      },
      course: assignedCourses[0] ? {
        id: assignedCourses[0]._id.toString(),
        courseName: assignedCourses[0].courseName,
        collegeName: assignedCourses[0].collegeName,
        level: assignedCourses[0].level,
      } : null,
      courses: assignedCourses.map(c => ({
        id: c._id.toString(),
        courseName: c.courseName,
        collegeName: c.collegeName,
        level: c.level,
      })),
    });
  } catch (error) {
    console.error('Error fetching course coordinator alumni:', error);
    res.status(500).json({
      message: 'Failed to fetch alumni data',
      error: error.message
    });
  }
});

// Generate alumni report PDF for course coordinator's assigned course (new endpoint)
// Endpoint: /api/course-coordinator/alumni/pdf
// NOTE: This route must come before /alumni/:id to avoid route conflict
router.get('/alumni/pdf', auth, authorize(['acc', 'course-coordinator']), async (req, res) => {
  try {
    const { search } = req.query;

    // Get user and their assigned courses
    const user = await User.findById(req.user._id)
      .populate('course', 'courseName collegeName level')
      .populate('courses', 'courseName collegeName level');

    if (!user || (user.role !== 'course-coordinator' && user.role !== 'acc')) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const assignedCourses = user.courses && user.courses.length > 0
      ? user.courses
      : user.course ? [user.course] : [];

    if (assignedCourses.length === 0) {
      return res.status(403).json({ message: 'No course assigned' });
    }

    const courseIds = assignedCourses.map(c => c._id);
    const courseNames = assignedCourses.map(c => c.courseName);

    // Build query
    const courseQuery = {
      $or: [
        { course: { $in: courseIds } },
        ...courseNames.map(courseName => ({ 'academicInfo.major': { $regex: new RegExp(`^${courseName}$`, 'i') } }))
      ]
    };

    // Add search filter if provided
    if (search) {
      const searchRegex = { $regex: search, $options: 'i' };
      courseQuery.$and = [
        {
          $or: [
            { 'personalInfo.firstName': searchRegex },
            { 'personalInfo.lastName': searchRegex },
            { 'academicInfo.studentId': searchRegex },
            { 'personalInfo.phone': searchRegex }
          ]
        }
      ];
    }

    const alumni = await Alumni.find(courseQuery)
      .populate('userId', 'email isActive')
      .sort({ 'personalInfo.lastName': 1, 'personalInfo.firstName': 1 });

    // Generate Tracking/Reference Code: Time + Random Number
    const timestamp = Date.now();
    const randomNum = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    const trackingCode = `${timestamp}-${randomNum}`;

    // Log for debugging
    console.log(`Generating PDF for ${alumni.length} alumni records using PDFKit`);

    // Create PDF document with A4 size
    const doc = new PDFDocument({
      size: 'A4',
      margins: {
        top: 50,
        bottom: 80,
        left: 50,
        right: 50
      },
      bufferPages: true // Enable page buffering to allow footer updates
    });

    // Helper function to add footer to current page
    const addFooter = (pageNum, totalPages) => {
      const savedY = doc.y;
      doc.fontSize(8);
      doc.fillColor('black');

      // A4 paper dimensions in points (always use A4)
      // A4: 595.28 x 841.89 points (210mm x 297mm)
      const A4_HEIGHT = 841.89;
      const A4_WIDTH = 595.28;
      const FOOTER_OFFSET = 90; // Distance from bottom edge - positioned at bottom of page

      // Calculate footer Y position - place at the very bottom of the page
      // Bottom margin is 80, so footer should be in that area, near the bottom edge
      const footerY = A4_HEIGHT - FOOTER_OFFSET; // Bottom of the page

      // Left side: Tracking Code (aligned to left margin)
      doc.text(
        `Tracking / Reference Code: ${trackingCode}`,
        50, // Left margin
        footerY
      );

      // Right side: Page number (aligned to right margin)
      const pageText = `Page ${pageNum} of ${totalPages}`;
      const pageTextWidth = doc.widthOfString(pageText);
      doc.text(
        pageText,
        A4_WIDTH - 50 - pageTextWidth, // Right margin minus text width
        footerY
      );

      doc.y = savedY;
    };

    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="alumni-report-${trackingCode}.pdf"`);

    // Pipe PDF to response
    doc.pipe(res);

    // Add header content
    doc.fontSize(16).font('Helvetica-Bold').text('Alumni Report', { align: 'center' });
    doc.moveDown(1);

    doc.fontSize(12).font('Helvetica');
    doc.text(`Course(s): ${assignedCourses.map(c => c.courseName).join(', ')}`);
    doc.moveDown(0.5);
    doc.text(`Generated: ${new Date().toLocaleString()}`);
    doc.moveDown(2);

    // Table configuration
    const rowHeight = 20;
    const headerHeight = 25;
    const cellPadding = 5;
    const pageHeight = doc.page.height - 80; // Account for footer

    // Column widths (A4 width = 595, margins = 100, so usable = 495)
    const colWidths = {
      no: 40,
      name: 150,
      studentId: 100,
      email: 130,
      phone: 75
    };

    // Helper function to check if we need a new page
    const checkPageBreak = (requiredHeight) => {
      if (doc.y + requiredHeight > pageHeight) {
        doc.addPage();
        return true;
      }
      return false;
    };

    // Draw table header
    checkPageBreak(headerHeight);

    const headerY = doc.y;

    // Header background
    doc.rect(50, headerY, 495, headerHeight).fill('#f5f5f5');

    // Header text
    doc.fontSize(10).font('Helvetica-Bold');
    doc.fillColor('black');
    doc.text('No.', 50 + cellPadding, headerY + cellPadding);
    doc.text('Name', 50 + colWidths.no + cellPadding, headerY + cellPadding);
    doc.text('Student ID', 50 + colWidths.no + colWidths.name + cellPadding, headerY + cellPadding);
    doc.text('Email', 50 + colWidths.no + colWidths.name + colWidths.studentId + cellPadding, headerY + cellPadding);
    doc.text('Phone', 50 + colWidths.no + colWidths.name + colWidths.studentId + colWidths.email + cellPadding, headerY + cellPadding);

    // Header border
    doc.rect(50, headerY, 495, headerHeight).stroke();
    doc.y += headerHeight;

    // Draw table rows
    doc.fontSize(9).font('Helvetica');

    if (alumni.length === 0) {
      checkPageBreak(rowHeight);
      doc.text('No alumni records found for the selected criteria.', { align: 'center', width: 495 });
      doc.y += rowHeight;
    } else {
      alumni.forEach((alum, index) => {
        // Check if we need a new page
        checkPageBreak(rowHeight);

        const rowY = doc.y;
        const name = `${alum.personalInfo?.firstName || ''} ${alum.personalInfo?.lastName || ''}`.trim() || 'N/A';
        const studentId = alum.academicInfo?.studentId || 'N/A';
        const email = alum.userId?.email || 'N/A';
        const phone = alum.personalInfo?.phone || 'N/A';

        // Draw row border
        doc.rect(50, rowY, 495, rowHeight).stroke();

        // Draw cell content
        doc.text((index + 1).toString(), 50 + cellPadding, rowY + cellPadding, {
          width: colWidths.no - cellPadding * 2
        });
        doc.text(name, 50 + colWidths.no + cellPadding, rowY + cellPadding, {
          width: colWidths.name - cellPadding * 2,
          ellipsis: true
        });
        doc.text(studentId, 50 + colWidths.no + colWidths.name + cellPadding, rowY + cellPadding, {
          width: colWidths.studentId - cellPadding * 2,
          ellipsis: true
        });
        doc.text(email, 50 + colWidths.no + colWidths.name + colWidths.studentId + cellPadding, rowY + cellPadding, {
          width: colWidths.email - cellPadding * 2,
          ellipsis: true
        });
        doc.text(phone, 50 + colWidths.no + colWidths.name + colWidths.studentId + colWidths.email + cellPadding, rowY + cellPadding, {
          width: colWidths.phone - cellPadding * 2,
          ellipsis: true
        });

        doc.y += rowHeight;
      });
    }

    // Get total page count
    const totalPages = doc.bufferedPageRange().count;

    // Add footer to all pages
    for (let i = 0; i < totalPages; i++) {
      doc.switchToPage(i);
      addFooter(i + 1, totalPages);
    }

    // Flush pages and finalize PDF
    doc.flushPages();
    doc.end();
  } catch (error) {
    console.error('Error generating course coordinator alumni report:', error);
    res.status(500).json({ message: 'Failed to generate report', error: error.message });
  }
});

// Get specific alumni profile (only if from assigned course)
// Access Control: Only course coordinators with an assigned course can access
// Each coordinator can only access alumni profiles from their assigned course
router.get('/alumni/:id', auth, authorize(['acc', 'course-coordinator']), validateObjectId('id'), async (req, res) => {
  try {
    const { id } = req.params;

    // Get user with populated courses
    const user = await User.findById(req.user._id)
      .populate('course', 'courseName collegeName level')
      .populate('courses', 'courseName collegeName level');

    // Access Control Check 1: Verify user is a course coordinator
    if (!user || (user.role !== 'course-coordinator' && user.role !== 'acc')) {
      return res.status(403).json({
        message: 'Access denied. Invalid user role.',
        error: 'ACCESS_DENIED'
      });
    }

    // Access Control Check 2: Verify coordinator is active
    if (!user.isActive) {
      return res.status(403).json({
        message: 'Access denied. Your account has been deactivated.',
        error: 'ACCOUNT_DEACTIVATED'
      });
    }

    // Determine assigned courses (use courses array if exists, otherwise fall back to course field)
    const assignedCourses = user.courses && user.courses.length > 0
      ? user.courses
      : user.course ? [user.course] : [];

    // Access Control Check 3: Verify coordinator has at least one course assigned
    if (assignedCourses.length === 0) {
      return res.status(403).json({
        message: 'Access denied. No course assigned to this coordinator.',
        error: 'NO_COURSE_ASSIGNED'
      });
    }

    // Find alumni
    const alumni = await Alumni.findById(id).populate('userId', 'email isActive');

    if (!alumni) {
      return res.status(404).json({
        message: 'Alumni not found',
        error: 'ALUMNI_NOT_FOUND'
      });
    }

    // Verify alumni belongs to any of coordinator's assigned courses
    // Check both direct course reference and major match (for backward compatibility)
    const courseIds = assignedCourses.map(c => c._id.toString());
    const courseNames = assignedCourses.map(c => c.courseName);

    const belongsToCourse = (alumni.course && courseIds.includes(alumni.course.toString())) ||
      courseNames.some(courseName => matchAlumniToCourse(alumni.academicInfo?.major, courseName));

    if (!belongsToCourse) {
      return res.status(403).json({
        message: 'Access denied. This alumni does not belong to your assigned course.',
        error: 'ACCESS_DENIED'
      });
    }

    // Optional: include current lock holder so UI can show "locked by X"
    let lockInfo = null;
    try {
      const now = new Date();
      const lock = await Lock.findOne({
        resourceType: 'alumni',
        resourceId: alumni._id,
        expiresAt: { $gt: now },
      }).populate('ownerId', 'email firstName lastName');

      if (lock) {
        lockInfo = {
          ownerId: lock.ownerId?._id,
          ownerName: lock.ownerId
            ? `${lock.ownerId.firstName || ''} ${lock.ownerId.lastName || ''}`.trim() || lock.ownerId.email
            : null,
          ownerEmail: lock.ownerId?.email,
          expiresAt: lock.expiresAt,
        };
      }
    } catch (lockError) {
      console.error('Error fetching alumni lock info:', lockError);
    }

    // Sanitize the alumni object to ensure no sensitive data is exposed
    // This prevents the frontend from using alumni.userId to change authentication
    const alumniData = alumni.toObject();

    // Ensure userId only contains safe fields (even though populate should handle this)
    if (alumniData.userId) {
      alumniData.userId = {
        _id: alumniData.userId._id,
        email: alumniData.userId.email,
        isActive: alumniData.userId.isActive
      };
    }

    // Remove any sensitive fields that might have leaked through
    // This is a security measure to prevent session hijacking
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
    delete alumniData.userId?.createdAt;

    res.json({
      success: true,
      alumni: alumniData,
      course: assignedCourses[0] ? {
        id: assignedCourses[0]._id.toString(),
        courseName: assignedCourses[0].courseName,
        collegeName: assignedCourses[0].collegeName,
        level: assignedCourses[0].level,
      } : null,
      courses: assignedCourses.map(c => ({
        id: c._id.toString(),
        courseName: c.courseName,
        collegeName: c.collegeName,
        level: c.level,
      })),
      lock: lockInfo,
      tracer: alumni.tracer || {},
    });
  } catch (error) {
    console.error('Error fetching alumni profile:', error);
    res.status(500).json({
      message: 'Failed to fetch alumni profile',
      error: error.message
    });
  }
});

// Generate PDF for individual alumni profile
router.get('/alumni/:id/pdf', auth, authorize(['acc', 'course-coordinator']), validateObjectId('id'), async (req, res) => {
  try {
    const { id } = req.params;

    // Get user and their assigned courses
    const user = await User.findById(req.user._id)
      .populate('course', 'courseName collegeName level')
      .populate('courses', 'courseName collegeName level');

    if (!user || (user.role !== 'course-coordinator' && user.role !== 'acc')) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const assignedCourses = user.courses && user.courses.length > 0
      ? user.courses
      : user.course ? [user.course] : [];

    if (assignedCourses.length === 0) {
      return res.status(403).json({ message: 'No course assigned' });
    }

    // Find alumni
    const alumni = await Alumni.findById(id)
      .populate('userId', 'email isActive')
      .populate('course', 'courseName collegeName level');

    if (!alumni) {
      return res.status(404).json({ message: 'Alumni not found' });
    }

    // Verify alumni belongs to coordinator's assigned course
    const courseIds = assignedCourses.map(c => c._id.toString());
    const courseNames = assignedCourses.map(c => c.courseName);
    const belongsToCourse = (alumni.course && courseIds.includes(alumni.course.toString())) ||
      courseNames.some(courseName => matchAlumniToCourse(alumni.academicInfo?.major, courseName));

    if (!belongsToCourse) {
      return res.status(403).json({ message: 'Access denied. This alumni does not belong to your assigned course.' });
    }

    // Generate Tracking/Reference Code
    const timestamp = Date.now();
    const randomNum = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    const trackingCode = `${timestamp}-${randomNum}`;

    // Create PDF document with A4 size
    const doc = new PDFDocument({
      size: 'A4',
      margins: {
        top: 50,
        bottom: 80,
        left: 50,
        right: 50
      },
      bufferPages: true
    });

    // Helper function to add footer
    const addFooter = (pageNum, totalPages) => {
      const savedY = doc.y;
      doc.fontSize(8);
      doc.fillColor('black');
      const A4_HEIGHT = 841.89;
      const A4_WIDTH = 595.28;
      const FOOTER_OFFSET = 90;
      const footerY = A4_HEIGHT - FOOTER_OFFSET;

      doc.text(`Tracking / Reference Code: ${trackingCode}`, 50, footerY);
      const pageText = `Page ${pageNum} of ${totalPages}`;
      const pageTextWidth = doc.widthOfString(pageText);
      doc.text(pageText, A4_WIDTH - 50 - pageTextWidth, footerY);
      doc.y = savedY;
    };

    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="alumni-profile-${alumni.academicInfo?.studentId || id}-${trackingCode}.pdf"`);

    doc.pipe(res);

    // Header
    doc.fontSize(18).font('Helvetica-Bold').text('Alumni Profile', { align: 'center' });
    doc.moveDown(1);

    // Personal Information Section
    doc.fontSize(14).font('Helvetica-Bold').text('Personal Information', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(11).font('Helvetica');

    const personalInfo = [
      ['Name', `${alumni.personalInfo?.firstName || ''} ${alumni.personalInfo?.lastName || ''}`.trim() || 'N/A'],
      ['Student ID', alumni.academicInfo?.studentId || 'N/A'],
      ['Email', alumni.userId?.email || 'N/A'],
      ['Phone', alumni.personalInfo?.phone || 'N/A'],
      ['Date of Birth', alumni.personalInfo?.dateOfBirth ? new Date(alumni.personalInfo.dateOfBirth).toLocaleDateString() : 'N/A'],
      ['Gender', alumni.personalInfo?.gender || 'N/A'],
      ['Address', alumni.personalInfo?.address || 'N/A'],
    ];

    personalInfo.forEach(([label, value]) => {
      doc.text(`${label}: ${value}`);
      doc.moveDown(0.3);
    });

    doc.moveDown(1);

    // Academic Information Section
    doc.fontSize(14).font('Helvetica-Bold').text('Academic Information', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(11).font('Helvetica');

    const course = assignedCourses.find(c =>
      (alumni.course && c._id.toString() === alumni.course.toString()) ||
      matchAlumniToCourse(alumni.academicInfo?.major, c.courseName)
    );

    const academicInfo = [
      ['Course', course?.courseName || alumni.academicInfo?.major || 'N/A'],
      ['Degree', alumni.academicInfo?.degree || 'N/A'],
      ['Major', alumni.academicInfo?.major || 'N/A'],
      ['Graduation Year', alumni.academicInfo?.graduationYear || 'N/A'],
      ['GPA', alumni.academicInfo?.gpa || 'N/A'],
    ];

    academicInfo.forEach(([label, value]) => {
      doc.text(`${label}: ${value}`);
      doc.moveDown(0.3);
    });

    doc.moveDown(1);

    // Professional Information Section (if available)
    if (alumni.professionalInfo) {
      doc.fontSize(14).font('Helvetica-Bold').text('Professional Information', { underline: true });
      doc.moveDown(0.5);
      doc.fontSize(11).font('Helvetica');

      const professionalInfo = [
        ['Current Position', alumni.professionalInfo?.currentPosition || 'N/A'],
        ['Company', alumni.professionalInfo?.company || 'N/A'],
        ['Industry', alumni.professionalInfo?.industry || 'N/A'],
      ];

      professionalInfo.forEach(([label, value]) => {
        doc.text(`${label}: ${value}`);
        doc.moveDown(0.3);
      });

      doc.moveDown(1);
    }

    // Status Information
    doc.fontSize(14).font('Helvetica-Bold').text('Status Information', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(11).font('Helvetica');
    doc.text(`Profile Status: ${alumni.isProfileComplete ? 'Complete' : 'Incomplete'}`);
    doc.moveDown(0.3);
    doc.text(`Account Status: ${alumni.userId?.isActive ? 'Active' : 'Inactive'}`);
    doc.moveDown(0.3);
    doc.text(`Verification Status: ${alumni.isProfileComplete && alumni.userId?.isActive ? 'Verified' : 'Pending'}`);

    doc.moveDown(1);
    doc.fontSize(10).font('Helvetica');
    doc.text(`Generated: ${new Date().toLocaleString()}`, { align: 'right' });

    // Get total page count and add footer to all pages
    const totalPages = doc.bufferedPageRange().count;
    for (let i = 0; i < totalPages; i++) {
      doc.switchToPage(i);
      addFooter(i + 1, totalPages);
    }

    doc.flushPages();
    doc.end();
  } catch (error) {
    console.error('Error generating alumni profile PDF:', error);
    res.status(500).json({ message: 'Failed to generate PDF', error: error.message });
  }
});

// ===== Simple 2PL-style locking for alumni GPA editing =====

// Acquire an exclusive lock on an alumni record for GPA editing.
// Only one coordinator can hold the lock for a given alumni at a time.
router.post('/alumni/:id/lock', auth, authorize(['acc', 'course-coordinator']), validateObjectId('id'), async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const alumni = await Alumni.findById(id);
    if (!alumni) {
      return res.status(404).json({ message: 'Alumni not found', error: 'ALUMNI_NOT_FOUND' });
    }

    const now = new Date();
    const ttlMinutes = 10;

    // Check for existing non-expired lock
    const existing = await Lock.findOne({
      resourceType: 'alumni',
      resourceId: alumni._id,
    });

    if (existing && existing.expiresAt > now && existing.ownerId.toString() !== userId.toString()) {
      return res.status(409).json({
        success: false,
        message: 'Record is currently locked by another user',
        error: 'LOCK_HELD_BY_OTHER',
        ownerId: existing.ownerId,
        expiresAt: existing.expiresAt,
      });
    }

    const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000);

    const lock = await Lock.findOneAndUpdate(
      { resourceType: 'alumni', resourceId: alumni._id },
      { ownerId: userId, acquiredAt: now, expiresAt, lastHeartbeat: now },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // Get user info for notification
    const owner = await User.findById(userId).select('firstName lastName email');
    const ownerName = owner
      ? `${owner.firstName || ''} ${owner.lastName || ''}`.trim() || owner.email
      : 'Unknown user';

    // Emit lock notification to all users viewing this alumni record
    if (global.io) {
      global.io.to(`alumni:${alumni._id}`).emit('lockAcquired', {
        alumniId: alumni._id.toString(),
        lock: {
          id: lock._id,
          ownerId: lock.ownerId.toString(),
          ownerName: ownerName,
          ownerEmail: owner?.email,
          acquiredAt: lock.acquiredAt,
          expiresAt: lock.expiresAt,
        },
        message: `${ownerName} is currently editing this record`
      });
    }

    return res.json({
      success: true,
      lock: {
        id: lock._id,
        ownerId: lock.ownerId,
        ownerName: ownerName,
        ownerEmail: owner?.email,
        acquiredAt: lock.acquiredAt,
        expiresAt: lock.expiresAt,
      },
    });
  } catch (error) {
    console.error('Error acquiring alumni lock:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to acquire lock',
      error: error.message,
    });
  }
});

// Heartbeat endpoint: Update last heartbeat timestamp to keep lock alive
router.post('/alumni/:id/lock/heartbeat', auth, authorize(['acc', 'course-coordinator']), validateObjectId('id'), async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const alumni = await Alumni.findById(id);
    if (!alumni) {
      return res.status(404).json({ message: 'Alumni not found', error: 'ALUMNI_NOT_FOUND' });
    }

    const lock = await Lock.findOne({
      resourceType: 'alumni',
      resourceId: alumni._id,
    });

    if (!lock) {
      return res.status(404).json({
        success: false,
        message: 'Lock not found',
        error: 'LOCK_NOT_FOUND'
      });
    }

    // Verify user owns the lock
    if (lock.ownerId.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You do not own this lock',
        error: 'NOT_LOCK_OWNER',
      });
    }

    // Update heartbeat timestamp
    lock.lastHeartbeat = new Date();
    await lock.save();

    return res.json({
      success: true,
      message: 'Heartbeat updated',
      lastHeartbeat: lock.lastHeartbeat,
    });
  } catch (error) {
    console.error('Error updating lock heartbeat:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update heartbeat',
      error: error.message,
    });
  }
});

// Release an alumni lock held by the current coordinator.
router.delete('/alumni/:id/lock', auth, authorize(['acc', 'course-coordinator']), validateObjectId('id'), async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const alumni = await Alumni.findById(id);
    if (!alumni) {
      return res.status(404).json({ message: 'Alumni not found', error: 'ALUMNI_NOT_FOUND' });
    }

    const lock = await Lock.findOne({
      resourceType: 'alumni',
      resourceId: alumni._id,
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

    // Emit lock release notification to all users viewing this alumni record
    if (global.io) {
      global.io.to(`alumni:${alumni._id}`).emit('lockReleased', {
        alumniId: alumni._id.toString(),
        message: 'Record is now available for editing'
      });
    }

    return res.json({
      success: true,
      message: 'Lock released',
    });
  } catch (error) {
    console.error('Error releasing alumni lock:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to release lock',
      error: error.message,
    });
  }
});

// Update alumni verification status (verified / pending / dominary) – requires holding the lock.
router.put('/alumni/:id/verification-status', auth, authorize(['acc', 'course-coordinator']), validateObjectId('id'), async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const userId = req.user._id;

    if (status !== 'verified' && status !== 'pending' && status !== 'dominary') {
      return res.status(400).json({
        success: false,
        message: "Status must be either 'verified', 'pending', or 'dominary'",
        error: 'INVALID_STATUS',
      });
    }

    const alumni = await Alumni.findById(id).populate('userId', 'email isActive').populate('course', 'courseName');
    if (!alumni) {
      return res.status(404).json({ message: 'Alumni not found', error: 'ALUMNI_NOT_FOUND' });
    }

    const now = new Date();
    const lock = await Lock.findOne({
      resourceType: 'alumni',
      resourceId: alumni._id,
      ownerId: userId,
      expiresAt: { $gt: now },
    });

    if (!lock) {
      return res.status(409).json({
        success: false,
        message: 'You do not hold the lock for this record, or the lock has expired',
        error: 'LOCK_NOT_HELD',
      });
    }

    // Get the coordinator who is making the update
    const coordinator = await User.findById(userId).select('firstName lastName email');
    const coordinatorName = coordinator ? `${coordinator.firstName || ''} ${coordinator.lastName || ''}`.trim() || coordinator.email : 'Course Coordinator';

    // Calculate current progress to check if profile is actually 100% complete
    const { calculateProfileProgress } = require('../utils/profileProgress');
    const { progress } = calculateProfileProgress(alumni);
    const isActuallyComplete = progress.overall === 100;
    
    // Handle status update
    if (status === 'dominary') {
      // For dominary status, we'll add a special flag
      alumni.isProfileComplete = true;
      alumni.isDominary = true; // Add a new field to track dominary status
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

    // Handle dominary status - notify all alumni in same course, ACC, and ARU
    if (status === 'dominary') {
      const courseId = updatedAlumni.course?._id;
      const courseName = updatedAlumni.course?.courseName || updatedAlumni.academicInfo?.major;

      // Notify the specific alumni
      if (updatedAlumni.userId && updatedAlumni.userId._id) {
        const alumniNotification = await Notification.create({
          userId: updatedAlumni.userId._id,
          title: 'Profile Marked as Dominary',
          content: `Your profile has been marked as Dominary by ${coordinatorName}. This is a special recognition status.`,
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
             <p>Congratulations! Your profile has been marked as <strong>Dominary</strong> by ${coordinatorName}.</p>
             <p>This is a special recognition status that highlights outstanding achievement.</p>
             <p>Please log in to your account to view your updated status.</p>`
          ).catch(err => console.error('Error sending alumni notification email:', err));
        }
      }

      // Notify all alumni in the same course
      if (courseId || courseName) {
        let courseAlumniQuery = {};
        if (courseId) {
          courseAlumniQuery = { course: courseId, _id: { $ne: updatedAlumni._id } };
        } else if (courseName) {
          courseAlumniQuery = { 'academicInfo.major': { $regex: new RegExp(`^${courseName}$`, 'i') }, _id: { $ne: updatedAlumni._id } };
        }

        const courseAlumni = await Alumni.find(courseAlumniQuery).populate('userId', 'email isActive');

        await Promise.all(courseAlumni.map(async (courseAlum) => {
          if (courseAlum.userId && courseAlum.userId._id && courseAlum.userId.isActive) {
            const courseAlumniNotification = await Notification.create({
              userId: courseAlum.userId._id,
              title: 'Dominary Profile in Your Course',
              content: `${updatedAlumni.personalInfo?.firstName || 'An alumni'} ${updatedAlumni.personalInfo?.lastName || ''} from your course has been marked as Dominary by ${coordinatorName}.`,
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
                 <p>${updatedAlumni.personalInfo?.firstName || 'An alumni'} ${updatedAlumni.personalInfo?.lastName || ''} from your course has been marked as <strong>Dominary</strong> by ${coordinatorName}.</p>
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
          isActive: true,
          _id: { $ne: userId } // Exclude the coordinator making the update
        });

        await Promise.all(courseCoordinators.map(async (acc) => {
          const accNotification = await Notification.create({
            userId: acc._id,
            title: 'Dominary Profile in Your Course',
            content: `${updatedAlumni.personalInfo?.firstName || 'An alumni'} ${updatedAlumni.personalInfo?.lastName || ''} from your course has been marked as Dominary by ${coordinatorName}.`,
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
               <p>${updatedAlumni.personalInfo?.firstName || 'An alumni'} ${updatedAlumni.personalInfo?.lastName || ''} from your course has been marked as <strong>Dominary</strong> by ${coordinatorName}.</p>
               <p>This is a special recognition status for outstanding achievement.</p>
               <p>Please log in to view the updated profile.</p>`
            ).catch(err => console.error('Error sending ACC notification email:', err));
          }
        }));
      }

      // Notify all ARU users
      const aruUsers = await User.find({
        role: 'aru',
        isActive: true
      });

      await Promise.all(aruUsers.map(async (aruUser) => {
        const aruNotification = await Notification.create({
          userId: aruUser._id,
          title: 'Alumni Profile Marked as Dominary',
          content: `${updatedAlumni.personalInfo?.firstName || 'An alumni'} ${updatedAlumni.personalInfo?.lastName || ''} has been marked as Dominary by Course Coordinator ${coordinatorName} in course ${courseName || 'N/A'}.`,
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
             <p>${updatedAlumni.personalInfo?.firstName || 'An alumni'} ${updatedAlumni.personalInfo?.lastName || ''} has been marked as <strong>Dominary</strong> by Course Coordinator ${coordinatorName} in course ${courseName || 'N/A'}.</p>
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
    console.log(`[Course Coordinator Status Update] Processing ${status} status update for alumni:`, updatedAlumni._id.toString());

    if (updatedAlumni.userId && updatedAlumni.userId._id) {
      console.log(`[Course Coordinator Status Update] Alumni userId found:`, updatedAlumni.userId._id.toString());
      console.log(`[Course Coordinator Status Update] Alumni email:`, updatedAlumni.userId.email || 'NOT FOUND');

      try {
        // Create in-app notification
        const alumniNotification = await Notification.create({
          userId: updatedAlumni.userId._id,
          title: 'Profile Status Updated',
          content: `Your profile has been marked as ${status === 'verified' ? 'Verified' : 'Pending Completion'} by ${coordinatorName}.`,
          type: 'profile_update'
        });

        console.log(`[Course Coordinator Status Update] In-app notification created successfully. Notification ID:`, alumniNotification._id.toString());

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
        console.log(`[Course Coordinator Status Update] Real-time notification emitted to user:`, updatedAlumni.userId._id.toString());

        // Send email notification to alumni
        if (updatedAlumni.userId && updatedAlumni.userId.email) {
          console.log(`[Course Coordinator Status Update] Attempting to send email notification to:`, updatedAlumni.userId.email);
          await sendNotificationEmail(
            updatedAlumni.userId.email,
            'Your Profile Status Has Been Updated',
            `<p>Hello ${updatedAlumni.personalInfo?.firstName || 'Alumni'},</p>
             <p>Your profile status has been updated to <strong>${status === 'verified' ? 'Verified' : 'Pending Completion'}</strong> by ${coordinatorName}.</p>
             <p>Please log in to your account to view the changes.</p>`
          )
            .then((emailResult) => {
              if (emailResult.success) {
                console.log(`[Course Coordinator Status Update] Email notification sent successfully to:`, updatedAlumni.userId.email, `Message ID:`, emailResult.messageId);
              } else {
                console.error(`[Course Coordinator Status Update] Email notification failed for:`, updatedAlumni.userId.email, `Error:`, emailResult.error);
              }
            })
            .catch(err => {
              console.error(`[Course Coordinator Status Update] Error sending alumni notification email:`, err);
            });
        } else {
          console.warn(`[Course Coordinator Status Update] No email address found for alumni userId:`, updatedAlumni.userId?._id?.toString() || 'unknown');
        }
      } catch (notifError) {
        console.error(`[Course Coordinator Status Update] Error creating/sending notification to alumni:`, notifError);
        console.error(`[Course Coordinator Status Update] Error stack:`, notifError.stack);
        // Don't throw - the status update was successful, notification failure shouldn't block it
      }
    } else {
      console.warn(`[Course Coordinator Status Update] No userId found for alumni:`, updatedAlumni._id.toString());
    }

    // Notify all ARU users
    try {
      const aruUsers = await User.find({
        role: 'aru',
        isActive: true
      });

      await Promise.all(aruUsers.map(async (aruUser) => {
        try {
          const aruNotification = await Notification.create({
            userId: aruUser._id,
            title: 'Alumni Profile Status Updated',
            content: `${updatedAlumni.personalInfo?.firstName || 'An alumni'} ${updatedAlumni.personalInfo?.lastName || ''}'s profile has been marked as ${status === 'verified' ? 'Verified' : 'Pending Completion'} by Course Coordinator ${coordinatorName}.`,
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
              'Alumni Profile Status Updated by Course Coordinator',
              `<p>Hello ${aruUser.firstName || 'ARU'},</p>
               <p>The profile status for ${updatedAlumni.personalInfo?.firstName || ''} ${updatedAlumni.personalInfo?.lastName || ''} has been updated to <strong>${status === 'verified' ? 'Verified' : 'Pending Completion'}</strong> by Course Coordinator ${coordinatorName}.</p>
               <p>Please log in to view the updated profile.</p>`
            ).catch(err => console.error('Error sending ARU notification email:', err));
          }
        } catch (notifError) {
          console.error('Error creating/sending notification to ARU user:', aruUser._id, notifError);
          // Don't throw - continue with other ARU users
        }
      }));
    } catch (aruNotifError) {
      console.error('Error in ARU notification process:', aruNotifError);
      // Don't throw - the status update was successful, notification failure shouldn't block it
    }

    // Convert alumni to plain object for JSON response
    const alumniData = updatedAlumni.toObject ? updatedAlumni.toObject() : updatedAlumni;

    // Summary log for debugging
    console.log(`[Course Coordinator Status Update] Status update completed for alumni ${updatedAlumni._id.toString()}. Status: ${status}`);
    if (updatedAlumni.userId && updatedAlumni.userId.email) {
      console.log(`[Course Coordinator Status Update] Email notification should have been sent to: ${updatedAlumni.userId.email}`);
    } else {
      console.warn(`[Course Coordinator Status Update] WARNING: No email address available for alumni ${updatedAlumni._id.toString()}`);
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

// ===== Document Requests Workflow =====

router.get('/document-requests', auth, authorize(['acc']), async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .populate('course', 'courseName collegeName')
      .populate('courses', 'courseName collegeName');

    if (!user || (user.role !== 'course-coordinator' && user.role !== 'acc')) {
      return res.status(403).json({ message: 'Access denied. Invalid user role.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Access denied. Account inactive.' });
    }

    // Determine assigned courses (use courses array if exists, otherwise fall back to course field)
    const assignedCourses = user.courses && user.courses.length > 0
      ? user.courses
      : user.course ? [user.course] : [];

    if (assignedCourses.length === 0) {
      return res.status(403).json({ message: 'Access denied. No course assigned.' });
    }

    const courseIds = assignedCourses.map(c => c._id);
    const courseNames = assignedCourses.map(c => c.courseName);

    const alumniFilter = {
      $or: [
        { course: { $in: courseIds } },
        ...courseNames.map(courseName => ({ 'academicInfo.major': { $regex: new RegExp(`^${courseName}$`, 'i') } }))
      ]
    };

    const alumniInCourse = await Alumni.find(alumniFilter)
      .select('_id personalInfo academicInfo userId');

    if (!alumniInCourse.length) {
      return res.json({ success: true, requests: [] });
    }

    const alumniIds = alumniInCourse.map(alumni => alumni._id);
    const statusFilter = req.query.status;

    const query = { alumniId: { $in: alumniIds } };
    if (statusFilter && statusFilter !== 'all') {
      query.status = statusFilter;
    }

    const requests = await DocumentRequest.find(query)
      .sort({ createdAt: -1 })
      .populate({
        path: 'alumniId',
        select: 'personalInfo academicInfo userId course lastLogin'
      })
      .populate({
        path: 'alumniId.userId',
        select: 'email lastLoginAt'
      });

    res.json({
      success: true,
      requests: requests.map(formatCoordinatorRequest)
    });
  } catch (error) {
    console.error('Error fetching coordinator document requests:', error);
    res.status(500).json({ message: 'Failed to fetch document requests', error: error.message });
  }
});

router.put('/document-requests/:id/status', [
  auth,
  authorize(['acc']),
  validateObjectId('id'),
  body('status')
    .isIn(['pending', 'acc_approved', 'approved', 'blocked'])
    .withMessage('Status must be pending, acc_approved, approved, or blocked'),
  body('reviewNotes').optional().isLength({ max: 500 }).withMessage('Review notes must be 500 characters or less'),
  body('documentFile').optional().isString().withMessage('Document file must be a valid string URL')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const coordinator = await User.findById(req.user._id)
      .populate('course', 'courseName collegeName')
      .populate('courses', 'courseName collegeName');

    if (!coordinator || coordinator.role !== 'course-coordinator') {
      return res.status(403).json({ message: 'Access denied. Invalid user role.' });
    }

    // Determine assigned courses (use courses array if exists, otherwise fall back to course field)
    const assignedCourses = coordinator.courses && coordinator.courses.length > 0
      ? coordinator.courses
      : coordinator.course ? [coordinator.course] : [];

    if (assignedCourses.length === 0) {
      return res.status(403).json({ message: 'Access denied. No course assigned.' });
    }

    const { status, reviewNotes, documentFile } = req.body;
    const request = await DocumentRequest.findById(req.params.id).populate({
      path: 'alumniId',
      populate: { path: 'userId', select: 'email firstName lastName' }
    });

    if (!request) {
      return res.status(404).json({ message: 'Document request not found' });
    }

    const alumni = request.alumniId;
    const courseIds = assignedCourses.map(c => c._id.toString());
    const courseNames = assignedCourses.map(c => c.courseName);

    const belongsToCourse = (alumni.course && courseIds.includes(alumni.course.toString())) ||
      courseNames.some(courseName => matchAlumniToCourse(alumni.academicInfo?.major, courseName));

    if (!belongsToCourse) {
      return res.status(403).json({ message: 'You are not authorized to update this request.' });
    }

    // Handle different status transitions
    if (status === 'acc_approved') {
      // ACC approves and forwards to ARU
      request.status = 'acc_approved';
      request.accApprovedAt = new Date();
      request.reviewedAt = new Date();
      request.reviewedBy = req.user._id;
      request.reviewNotes = reviewNotes || '';

      // Notify all ARU users
      const aruUsers = await User.find({
        role: 'aru',
        isActive: true
      });

      await Promise.all(aruUsers.map(async (aruUser) => {
        const notification = await Notification.create({
          userId: aruUser._id,
          title: 'New Document Request Approved by Coordinator',
          content: `${alumni.personalInfo?.firstName || 'An alumni'} ${alumni.personalInfo?.lastName || ''} requested ${request.documentName}. Course Coordinator has approved and forwarded to ARU for processing.`,
          type: 'general'
        });

        emitNotification(aruUser._id.toString(), {
          _id: notification._id,
          title: notification.title,
          content: notification.content,
          type: notification.type,
          isRead: notification.isRead,
          createdAt: notification.createdAt
        });
        emitUnreadCountUpdate(aruUser._id.toString(), await getUnreadCountForUser(aruUser._id));

        if (aruUser.email) {
          await sendNotificationEmail(
            aruUser.email,
            'New Document Request Requires ARU Action',
            `<p>Hello ${aruUser.firstName || 'ARU'},</p>
             <p>A document request for <strong>${request.documentName}</strong> from ${alumni.personalInfo?.firstName || ''} ${alumni.personalInfo?.lastName || ''} has been approved by Course Coordinator and requires your action.</p>
             <p>Please log in to the ARU dashboard to process this request.</p>`
          ).catch(err => console.error('Error sending ARU notification email:', err));
        }
      }));

      // Notify alumni that request was approved by coordinator - both in-app and email
      if (alumni.userId) {
        const alumniNotification = await Notification.create({
          userId: alumni.userId._id,
          title: 'Document Request Approved by Coordinator',
          content: `Your request for ${request.documentName} has been approved by your course coordinator and forwarded to ARU for processing.`,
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

        // Send email notification to alumni
        if (alumni.userId.email) {
          await sendNotificationEmail(
            alumni.userId.email,
            'Document Request Approved by Coordinator',
            `<p>Hello ${alumni.personalInfo?.firstName || 'Alumni'},</p>
             <p>Your request for <strong>${request.documentName}</strong> has been approved by your course coordinator and forwarded to ARU for processing.</p>
             <p>You will be notified once ARU processes your request.</p>
             <p>Please log in to your alumni portal to track the status.</p>`
          ).catch(err => console.error('Error sending alumni notification email:', err));
        }
      }
    } else if (status === 'approved') {
      // ACC forwards file to Alumni (after receiving from ARU)
      request.status = 'approved';
      request.accForwardedAt = new Date();
      if (documentFile !== undefined) {
        request.documentFile = documentFile;
      }
      request.reviewNotes = reviewNotes || '';

      // Notify alumni that file is ready
      if (alumni.userId) {
        const notification = await Notification.create({
          userId: alumni.userId._id,
          title: 'Document Request Completed',
          content: `Your request for ${request.documentName} has been processed. The document is now available.`,
          type: 'general'
        });

        emitNotification(alumni.userId._id.toString(), {
          _id: notification._id,
          title: notification.title,
          content: notification.content,
          type: notification.type,
          isRead: notification.isRead,
          createdAt: notification.createdAt
        });
        emitUnreadCountUpdate(alumni.userId._id.toString(), await getUnreadCountForUser(alumni.userId._id));

        if (alumni.userId.email) {
          await sendNotificationEmail(
            alumni.userId.email,
            'Document Request Completed',
            `<p>Hello ${alumni.personalInfo?.firstName || 'Alumni'},</p>
             <p>Your request for <strong>${request.documentName}</strong> has been completed.</p>
             ${request.documentFile ? `<p>You can access the file here: <a href="${request.documentFile}">${request.documentFile}</a></p>` : ''}
             <p>Please log in to your alumni portal to download the document.</p>`
          ).catch(err => console.error('Error sending alumni notification email:', err));
        }
      }
    } else if (status === 'blocked') {
      // ACC blocks the request
      request.status = 'blocked';
      request.reviewNotes = reviewNotes || '';
      request.reviewedAt = new Date();
      request.reviewedBy = req.user._id;

      // Notify alumni
      if (alumni.userId) {
        const notification = await Notification.create({
          userId: alumni.userId._id,
          title: 'Document Request Declined',
          content: `Your request for ${request.documentName} has been declined by your course coordinator.`,
          type: 'general'
        });

        emitNotification(alumni.userId._id.toString(), {
          _id: notification._id,
          title: notification.title,
          content: notification.content,
          type: notification.type,
          isRead: notification.isRead,
          createdAt: notification.createdAt
        });
        emitUnreadCountUpdate(alumni.userId._id.toString(), await getUnreadCountForUser(alumni.userId._id));

        if (alumni.userId.email) {
          await sendNotificationEmail(
            alumni.userId.email,
            'Document Request Declined',
            `<p>Hello ${alumni.personalInfo?.firstName || 'Alumni'},</p>
             <p>Your request for <strong>${request.documentName}</strong> has been declined by your course coordinator.</p>
             ${reviewNotes ? `<p><strong>Reason:</strong> ${reviewNotes}</p>` : ''}
             <p>Please log in to your alumni portal for more details.</p>`
          ).catch(err => console.error('Error sending alumni notification email:', err));
        }
      }
    }

    await request.save();

    res.json({
      success: true,
      message: 'Document request updated successfully',
      request: formatCoordinatorRequest(request)
    });
  } catch (error) {
    console.error('Error updating document request status:', error);
    res.status(500).json({ message: 'Failed to update document request', error: error.message });
  }
});

// Generate alumni report PDF for course coordinator's assigned course
router.get('/alumni-report/pdf', auth, authorize(['acc', 'course-coordinator']), async (req, res) => {
  try {
    const { search } = req.query;

    // Get user and their assigned courses
    const user = await User.findById(req.user._id)
      .populate('course', 'courseName collegeName level')
      .populate('courses', 'courseName collegeName level');

    if (!user || (user.role !== 'course-coordinator' && user.role !== 'acc')) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const assignedCourses = user.courses && user.courses.length > 0
      ? user.courses
      : user.course ? [user.course] : [];

    if (assignedCourses.length === 0) {
      return res.status(403).json({ message: 'No course assigned' });
    }

    const courseIds = assignedCourses.map(c => c._id);
    const courseNames = assignedCourses.map(c => c.courseName);

    // Build query
    const courseQuery = {
      $or: [
        { course: { $in: courseIds } },
        ...courseNames.map(courseName => ({ 'academicInfo.major': { $regex: new RegExp(`^${courseName}$`, 'i') } }))
      ]
    };

    // Add search filter if provided
    if (search) {
      const searchRegex = { $regex: search, $options: 'i' };
      courseQuery.$and = [
        {
          $or: [
            { 'personalInfo.firstName': searchRegex },
            { 'personalInfo.lastName': searchRegex },
            { 'academicInfo.studentId': searchRegex },
            { 'personalInfo.phone': searchRegex }
          ]
        }
      ];
    }

    const alumni = await Alumni.find(courseQuery)
      .populate('userId', 'email isActive')
      .sort({ 'personalInfo.lastName': 1, 'personalInfo.firstName': 1 });

    // Generate Tracking/Reference Code: Time + Random Number
    const timestamp = Date.now();
    const randomNum = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    const trackingCode = `${timestamp}-${randomNum}`;

    // Log for debugging
    console.log(`Generating PDF for ${alumni.length} alumni records using PDFKit`);

    // Create PDF document with A4 size
    const doc = new PDFDocument({
      size: 'A4',
      margins: {
        top: 50,
        bottom: 80,
        left: 50,
        right: 50
      },
      bufferPages: true // Enable page buffering to allow footer updates
    });

    // Helper function to add footer to current page
    const addFooter = (pageNum, totalPages) => {
      const savedY = doc.y;
      doc.fontSize(8);
      doc.fillColor('black');

      // A4 paper dimensions in points (always use A4)
      // A4: 595.28 x 841.89 points (210mm x 297mm)
      const A4_HEIGHT = 841.89;
      const A4_WIDTH = 595.28;
      const FOOTER_OFFSET = 90; // Distance from bottom edge - very bottom of page

      // Calculate footer Y position - place at the very bottom of the page
      const footerY = A4_HEIGHT - FOOTER_OFFSET; // Very bottom of the page

      // Left side: Tracking Code (aligned to left margin)
      doc.text(
        `Tracking / Reference Code: ${trackingCode}`,
        50, // Left margin
        footerY
      );

      // Right side: Page number (aligned to right margin)
      const pageText = `Page ${pageNum} of ${totalPages}`;
      const pageTextWidth = doc.widthOfString(pageText);
      doc.text(
        pageText,
        A4_WIDTH - 50 - pageTextWidth, // Right margin minus text width
        footerY
      );

      doc.y = savedY;
    };

    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="alumni-report-${trackingCode}.pdf"`);

    // Pipe PDF to response
    doc.pipe(res);

    // Add header content
    doc.fontSize(16).font('Helvetica-Bold').text('Alumni Report', { align: 'center' });
    doc.moveDown(1);

    doc.fontSize(12).font('Helvetica');
    doc.text(`Course(s): ${assignedCourses.map(c => c.courseName).join(', ')}`);
    doc.moveDown(0.5);
    doc.text(`Generated: ${new Date().toLocaleString()}`);
    doc.moveDown(2);

    // Table configuration
    const rowHeight = 20;
    const headerHeight = 25;
    const cellPadding = 5;
    const pageHeight = doc.page.height - 80; // Account for footer

    // Column widths (A4 width = 595, margins = 100, so usable = 495)
    const colWidths = {
      no: 40,
      name: 150,
      studentId: 100,
      email: 130,
      phone: 75
    };

    // Helper function to check if we need a new page
    const checkPageBreak = (requiredHeight) => {
      if (doc.y + requiredHeight > pageHeight) {
        doc.addPage();
        return true;
      }
      return false;
    };

    // Draw table header
    checkPageBreak(headerHeight);

    const headerY = doc.y;

    // Header background
    doc.rect(50, headerY, 495, headerHeight).fill('#f5f5f5');

    // Header text
    doc.fontSize(10).font('Helvetica-Bold');
    doc.fillColor('black');
    doc.text('No.', 50 + cellPadding, headerY + cellPadding);
    doc.text('Name', 50 + colWidths.no + cellPadding, headerY + cellPadding);
    doc.text('Student ID', 50 + colWidths.no + colWidths.name + cellPadding, headerY + cellPadding);
    doc.text('Email', 50 + colWidths.no + colWidths.name + colWidths.studentId + cellPadding, headerY + cellPadding);
    doc.text('Phone', 50 + colWidths.no + colWidths.name + colWidths.studentId + colWidths.email + cellPadding, headerY + cellPadding);

    // Header border
    doc.rect(50, headerY, 495, headerHeight).stroke();
    doc.y += headerHeight;

    // Draw table rows
    doc.fontSize(9).font('Helvetica');

    if (alumni.length === 0) {
      checkPageBreak(rowHeight);
      doc.text('No alumni records found for the selected criteria.', { align: 'center', width: 495 });
      doc.y += rowHeight;
    } else {
      alumni.forEach((alum, index) => {
        // Check if we need a new page
        checkPageBreak(rowHeight);

        const rowY = doc.y;
        const name = `${alum.personalInfo?.firstName || ''} ${alum.personalInfo?.lastName || ''}`.trim() || 'N/A';
        const studentId = alum.academicInfo?.studentId || 'N/A';
        const email = alum.userId?.email || 'N/A';
        const phone = alum.personalInfo?.phone || 'N/A';

        // Draw row border
        doc.rect(50, rowY, 495, rowHeight).stroke();

        // Draw cell content
        doc.text((index + 1).toString(), 50 + cellPadding, rowY + cellPadding, {
          width: colWidths.no - cellPadding * 2,
          ellipsis: true
        });
        doc.text(name, 50 + colWidths.no + cellPadding, rowY + cellPadding, {
          width: colWidths.name - cellPadding * 2,
          ellipsis: true
        });
        doc.text(studentId, 50 + colWidths.no + colWidths.name + cellPadding, rowY + cellPadding, {
          width: colWidths.studentId - cellPadding * 2,
          ellipsis: true
        });
        doc.text(email, 50 + colWidths.no + colWidths.name + colWidths.studentId + cellPadding, rowY + cellPadding, {
          width: colWidths.email - cellPadding * 2,
          ellipsis: true
        });
        doc.text(phone, 50 + colWidths.no + colWidths.name + colWidths.studentId + colWidths.email + cellPadding, rowY + cellPadding, {
          width: colWidths.phone - cellPadding * 2,
          ellipsis: true
        });

        doc.y += rowHeight;
      });
    }

    // Draw bottom border if we have rows
    if (alumni.length > 0) {
      doc.rect(50, doc.y - rowHeight, 495, rowHeight).stroke();
    }

    // Get total page count
    const totalPages = doc.bufferedPageRange().count;

    // Add footer to all pages
    for (let i = 0; i < totalPages; i++) {
      doc.switchToPage(i);
      addFooter(i + 1, totalPages);
    }

    // Flush pages and finalize PDF
    doc.flushPages();
    doc.end();
  } catch (error) {
    console.error('Error generating course coordinator alumni report:', error);
    res.status(500).json({ message: 'Failed to generate report', error: error.message });
  }
});

// Get course coordinator profile
router.get('/profile', auth, authorize(['course-coordinator']), async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('-password')
      .populate('course', 'courseName collegeName level')
      .populate('courses', 'courseName collegeName level');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Determine assigned courses (use courses array if exists, otherwise fall back to course field)
    const assignedCourses = user.courses && user.courses.length > 0
      ? user.courses
      : user.course ? [user.course] : [];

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
        course: assignedCourses[0] ? {
          id: assignedCourses[0]._id,
          courseName: assignedCourses[0].courseName,
          collegeName: assignedCourses[0].collegeName,
          level: assignedCourses[0].level
        } : null,
        courses: assignedCourses.map(c => ({
          id: c._id,
          courseName: c.courseName,
          collegeName: c.collegeName,
          level: c.level
        }))
      },
    });
  } catch (error) {
    console.error('get course coordinator profile error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Update course coordinator profile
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
    const user = await User.findById(req.user._id)
      .populate('course', 'courseName collegeName level')
      .populate('courses', 'courseName collegeName level');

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

    const updatedUser = await User.findById(req.user._id)
      .select('-password')
      .populate('course', 'courseName collegeName level')
      .populate('courses', 'courseName collegeName level');

    // Determine assigned courses (use courses array if exists, otherwise fall back to course field)
    const assignedCourses = updatedUser.courses && updatedUser.courses.length > 0
      ? updatedUser.courses
      : updatedUser.course ? [updatedUser.course] : [];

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
        course: assignedCourses[0] ? {
          id: assignedCourses[0]._id,
          courseName: assignedCourses[0].courseName,
          collegeName: assignedCourses[0].collegeName,
          level: assignedCourses[0].level
        } : null,
        courses: assignedCourses.map(c => ({
          id: c._id,
          courseName: c.courseName,
          collegeName: c.collegeName,
          level: c.level
        }))
      },
    });
  } catch (error) {
    console.error('update course coordinator profile error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Get settings data for course coordinator
router.get('/settings', auth, authorize(['course-coordinator']), async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      user: {
        email: user.email,
        createdAt: user.createdAt,
        notificationsMuted: user.notificationsMuted || false
      }
    });
  } catch (error) {
    console.error('get course coordinator settings error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// Update email address for course coordinator
router.put('/settings/email', [
  auth,
  authorize(['acc']),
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

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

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

    user.email = email.trim().toLowerCase();
    await user.save();

    res.json({ message: 'Email updated successfully', email: user.email });
  } catch (error) {
    console.error('update course coordinator email error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

module.exports = router;

