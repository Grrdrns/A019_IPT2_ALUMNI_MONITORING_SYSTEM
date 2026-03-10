/**
 * Helper script to create sample notifications
 * Usage: node create-notification.js <userId> <title> <content> [type]
 * Example: node create-notification.js 507f1f77bcf86cd799439011 "Announcement: Annual Alumni Homecoming" "Event will be held on 25-Nov-2025"
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Notification = require('./models/Notification');
const { emitNotification, emitNotificationToUsers } = require('./utils/notificationService');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/alumni-monitoring');
    console.log('MongoDB connected');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

const createNotification = async () => {
  const userId = process.argv[2];
  const title = process.argv[3];
  const content = process.argv[4];
  const type = process.argv[5] || 'announcement';

  if (!userId || !title || !content) {
    console.error('Usage: node create-notification.js <userId> <title> <content> [type]');
    console.error('Example: node create-notification.js 507f1f77bcf86cd799439011 "Announcement: Annual Alumni Homecoming" "Event will be held on 25-Nov-2025"');
    process.exit(1);
  }

  try {
    await connectDB();

    const notification = new Notification({
      userId,
      title,
      content,
      type,
      isRead: false,
      isArchived: false,
    });

    await notification.save();
    console.log('Notification created successfully:', notification);

    // Emit notification via Socket.io if server is running
    try {
      const notificationData = {
        _id: notification._id,
        userId: notification.userId,
        title: notification.title,
        content: notification.content,
        type: notification.type,
        isRead: notification.isRead,
        isArchived: notification.isArchived,
        createdAt: notification.createdAt
      };
      emitNotification(userId, notificationData);
    } catch (socketError) {
      // Socket.io might not be available in script context, which is okay
      console.log('Note: Socket.io emission skipped (server may not be running)');
    }

    process.exit(0);
  } catch (error) {
    console.error('Error creating notification:', error);
    process.exit(1);
  }
};

// Create notification for all users if userId is 'all'
const createNotificationForAll = async () => {
  const User = require('./models/User');
  const title = process.argv[3];
  const content = process.argv[4];
  const type = process.argv[5] || 'announcement';

  if (!title || !content) {
    console.error('Usage: node create-notification.js all <title> <content> [type]');
    process.exit(1);
  }

  try {
    await connectDB();
    const users = await User.find({ isActive: true, role: 'alumni' });

    console.log(`Creating notifications for ${users.length} users...`);

    const notifications = users.map(user => ({
      userId: user._id,
      title,
      content,
      type,
      isRead: false,
      isArchived: false,
    }));

    await Notification.insertMany(notifications);
    console.log(`Successfully created ${notifications.length} notifications`);

    // Emit notifications via Socket.io if server is running
    try {
      const userIds = users.map(user => user._id.toString());
      notifications.forEach((notification, index) => {
        const notificationData = {
          _id: notification.userId, // Will be replaced with actual _id from inserted document
          userId: notification.userId,
          title: notification.title,
          content: notification.content,
          type: notification.type,
          isRead: notification.isRead,
          isArchived: notification.isArchived,
          createdAt: notification.createdAt || new Date()
        };
        // Emit to each user individually
        emitNotification(userIds[index], notificationData);
      });
      console.log('Socket.io notifications emitted to connected users');
    } catch (socketError) {
      // Socket.io might not be available in script context, which is okay
      console.log('Note: Socket.io emission skipped (server may not be running)');
    }

    process.exit(0);
  } catch (error) {
    console.error('Error creating notifications:', error);
    process.exit(1);
  }
};

const userId = process.argv[2];
if (userId === 'all') {
  createNotificationForAll();
} else {
  createNotification();
}
