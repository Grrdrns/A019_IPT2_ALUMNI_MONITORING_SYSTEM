/**
 * Notification Service for Socket.io
 * Provides functions to emit notifications via Socket.io to specific users or broadcast to all
 */

/**
 * Emit a notification to a specific user
 * @param {string} userId - The user ID to send the notification to
 * @param {Object} notificationData - The notification data to send
 */
const emitNotification = (userId, notificationData) => {
  try {
    if (!global.io) {
      console.warn('Socket.io is not initialized. Notification not sent via Socket.io.');
      return false;
    }

    // Emit to user-specific room
    global.io.to(`user:${userId}`).emit('newNotification', notificationData);
    console.log(`Notification sent to user ${userId}:`, notificationData.title);
    return true;
  } catch (error) {
    console.error('Error emitting notification to user:', error);
    return false;
  }
};

/**
 * Emit a notification to multiple users
 * @param {string[]} userIds - Array of user IDs to send the notification to
 * @param {Object} notificationData - The notification data to send
 */
const emitNotificationToUsers = (userIds, notificationData) => {
  try {
    if (!global.io) {
      console.warn('Socket.io is not initialized. Notification not sent via Socket.io.');
      return false;
    }

    let sentCount = 0;
    userIds.forEach(userId => {
      global.io.to(`user:${userId}`).emit('newNotification', notificationData);
      sentCount++;
    });

    console.log(`Notification sent to ${sentCount} users:`, notificationData.title);
    return true;
  } catch (error) {
    console.error('Error emitting notification to users:', error);
    return false;
  }
};

/**
 * Emit a notification to all connected users (broadcast)
 * @param {Object} notificationData - The notification data to send
 */
const emitNotificationToAll = (notificationData) => {
  try {
    if (!global.io) {
      console.warn('Socket.io is not initialized. Notification not sent via Socket.io.');
      return false;
    }

    // Broadcast to all connected users
    global.io.emit('newNotification', notificationData);
    console.log(`Notification broadcasted to all users:`, notificationData.title);
    return true;
  } catch (error) {
    console.error('Error broadcasting notification:', error);
    return false;
  }
};

/**
 * Emit unread count update to a specific user
 * @param {string} userId - The user ID to send the update to
 * @param {number} unreadCount - The new unread count
 */
const emitUnreadCountUpdate = (userId, unreadCount) => {
  try {
    if (!global.io) {
      return false;
    }

    global.io.to(`user:${userId}`).emit('unreadCountUpdate', { unreadCount });
    return true;
  } catch (error) {
    console.error('Error emitting unread count update:', error);
    return false;
  }
};

module.exports = {
  emitNotification,
  emitNotificationToUsers,
  emitNotificationToAll,
  emitUnreadCountUpdate
};

