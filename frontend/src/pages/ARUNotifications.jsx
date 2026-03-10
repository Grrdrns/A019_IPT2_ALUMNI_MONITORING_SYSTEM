import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import socketService from '../services/socketService'
import DashboardLayout from '../components/DashboardLayout'
import { useToast } from '../context/ToastContext'
import ConfirmDialog from '../components/ConfirmDialog'
import { showAlert, showLoading, hideLoading } from '../utils/alert'
import { useAccountChange } from '../hooks/useAccountChange'
import './ARUNotifications.css'
import '../styles/alerts.css'

const ARUNotifications = () => {
  const navigate = useNavigate()
  const toast = useToast()
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [activeNotificationsCount, setActiveNotificationsCount] = useState(0)
  const [expandedId, setExpandedId] = useState(null)
  const [notificationsMuted, setNotificationsMuted] = useState(false)
  const [user, setUser] = useState(null)
  const [activeTab, setActiveTab] = useState('active') // 'active' or 'archived'
  const pollIntervalRef = useRef(null)
  // Confirm dialog states
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [deleteAllConfirm, setDeleteAllConfirm] = useState(false)
  const [deleteUnreadConfirm, setDeleteUnreadConfirm] = useState(false)
  const [markAllReadConfirm, setMarkAllReadConfirm] = useState(false)
  const [archiveConfirm, setArchiveConfirm] = useState(null)
  const [archiveAllConfirm, setArchiveAllConfirm] = useState(false)
  const [openMenuId, setOpenMenuId] = useState(null)
  const menuRef = useRef(null)
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false)
  const headerMenuRef = useRef(null)

  // Define fetch functions using useCallback
  const fetchUserData = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        navigate('/aru/login')
        return
      }

      const response = await axios.get('http://localhost:5000/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      })

      // Verify user is ARU
      if (response.data.role !== 'aru') {
        navigate('/unauthorized')
        return
      }

      setUser(response.data)
    } catch (err) {
      console.error('Error fetching user data:', err)
      if (err.response?.status === 401) {
        AuthService.logout(navigate)
      }
    }
  }, [navigate])

  const fetchNotifications = useCallback(async (silent = false, tab = 'active') => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        navigate('/aru/login')
        return
      }

      if (!silent) {
        setLoading(true)
        showLoading({ title: 'Loading...', text: 'Loading notifications' })
      }

      const endpoint = tab === 'archived'
        ? 'http://localhost:5000/api/admin/aru/notifications/archived'
        : 'http://localhost:5000/api/admin/aru/notifications'

      const response = await axios.get(endpoint, {
        headers: { Authorization: `Bearer ${token}` }
      })

      setNotifications(response.data.notifications || [])
      if (tab === 'active') {
        setUnreadCount(response.data.unreadCount || 0)
        setActiveNotificationsCount(response.data.total || response.data.notifications?.length || 0)
      }
      setError(null)
    } catch (err) {
      console.error('Error fetching notifications:', err)
      if (err.response?.status === 401) {
        AuthService.logout(navigate)
      } else {
        if (!silent) {
          setError('Failed to load notifications')
        }
      }
    } finally {
      if (!silent) {
        setLoading(false)
        hideLoading()
      }
    }
  }, [navigate])

  const fetchMuteStatus = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) return

      const response = await axios.get('http://localhost:5000/api/admin/aru/notifications/mute-status', {
        headers: { Authorization: `Bearer ${token}` }
      })

      setNotificationsMuted(response.data.notificationsMuted || false)
    } catch (err) {
      console.error('Error fetching mute status:', err)
    }
  }, [])

  const fetchActiveNotificationsCount = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) return

      const response = await axios.get('http://localhost:5000/api/admin/aru/notifications?page=1&limit=1', {
        headers: { Authorization: `Bearer ${token}` }
      })

      setActiveNotificationsCount(response.data.total || 0)
      setUnreadCount(response.data.unreadCount || 0)
    } catch (err) {
      console.error('Error fetching active notifications count:', err)
    }
  }, [])

  // Detect account changes and refresh data
  useAccountChange(
    ({ userId, user: newUser }) => {
      // Account changed - clear all state and refetch data
      setUser(null)
      setNotifications([])
      setUnreadCount(0)
      setActiveNotificationsCount(0)
      setNotificationsMuted(false)
      setExpandedId(null)
      setError(null)
      setLoading(true)
      showLoading({ title: 'Loading...', text: 'Refreshing notifications' })
      // Refetch data for new account
      fetchUserData()
      fetchNotifications()
      fetchMuteStatus()
    },
    () => {
      // User logged out - clear state
      setUser(null)
      setNotifications([])
      setUnreadCount(0)
      setActiveNotificationsCount(0)
      setNotificationsMuted(false)
      navigate('/aru/login')
    }
  )

  useEffect(() => {
    fetchUserData()
    fetchNotifications(false, activeTab)
    fetchMuteStatus()

    // Connect to Socket.io for real-time notifications
    socketService.connect()

    // Listen for new notifications
    const handleNewNotification = (notification) => {
      // Only add if not already in the list and matches current filter
      if (activeTab === 'active' && !notification.isArchived) {
        setNotifications(prevNotifications => {
          const exists = prevNotifications.some(n => n._id === notification._id)
          if (exists) {
            return prevNotifications
          }
          return [notification, ...prevNotifications]
        })
        setActiveNotificationsCount(prev => prev + 1)
      }

      // Update unread count if notification is unread
      if (!notification.isRead && !notification.isArchived) {
        setUnreadCount(prev => prev + 1)
      }

      // Show toast notification
      toast.success(`New notification: ${notification.title}`)
    }

    // Listen for unread count updates
    const handleUnreadCountUpdate = (data) => {
      setUnreadCount(data.unreadCount || 0)
    }

    // Register Socket.io event listeners
    socketService.on('newNotification', handleNewNotification)
    socketService.on('unreadCountUpdate', handleUnreadCountUpdate)

    // Fallback: Set up reduced polling as backup (every 60 seconds instead of 30)
    // This ensures we still get updates even if Socket.io fails
    pollIntervalRef.current = setInterval(() => {
      if (activeTab === 'active') {
        fetchNotifications(true, 'active') // silent fetch
      }
      fetchMuteStatus()
    }, 60000)

    return () => {
      // Cleanup: Remove Socket.io listeners
      socketService.off('newNotification', handleNewNotification)
      socketService.off('unreadCountUpdate', handleUnreadCountUpdate)

      // Cleanup: Clear polling interval
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current)
      }
    }
  }, [toast, fetchUserData, fetchNotifications, fetchMuteStatus])

  // Handle tab changes
  useEffect(() => {
    fetchNotifications(false, activeTab)
    // When switching to archived, fetch active count to keep it updated
    if (activeTab === 'archived') {
      fetchActiveNotificationsCount()
    }
  }, [activeTab, fetchNotifications, fetchActiveNotificationsCount])


  const handleMarkAsRead = async (notificationId, currentStatus) => {
    try {
      const token = localStorage.getItem('token')
      await axios.put(
        `http://localhost:5000/api/admin/aru/notifications/${notificationId}/read`,
        { isRead: !currentStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      // Update local state
      setNotifications(notifications.map(notif =>
        notif._id === notificationId
          ? { ...notif, isRead: !currentStatus, readAt: !currentStatus ? new Date() : null }
          : notif
      ))

      // Update unread count
      if (currentStatus) {
        setUnreadCount(prev => prev + 1)
      } else {
        setUnreadCount(prev => Math.max(0, prev - 1))
      }

      toast.success(`Notification marked as ${!currentStatus ? 'read' : 'unread'}`)

      // If marking as read from active tab, update active count
      if (activeTab === 'active' && !currentStatus) {
        setActiveNotificationsCount(prev => Math.max(0, prev - 1))
      }
    } catch (err) {
      console.error('Error marking notification:', err)
      const errorMessage = err.response?.data?.message || 'Failed to update notification'
      setError(errorMessage)
      toast.error(errorMessage)
    }
  }

  const handleMarkAllAsRead = async () => {
    try {
      const token = localStorage.getItem('token')
      await axios.put(
        'http://localhost:5000/api/admin/aru/notifications/mark-all-read',
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      )

      // Update local state
      setNotifications(notifications.map(notif => ({
        ...notif,
        isRead: true,
        readAt: new Date()
      })))
      setUnreadCount(0)
    } catch (err) {
      console.error('Error marking all as read:', err)
      setError(err.response?.data?.message || 'Failed to mark all as read')
    }
  }

  const handleArchive = async (notificationId) => {
    setArchiveConfirm({ notificationId })
  }

  const confirmArchive = async () => {
    const { notificationId } = archiveConfirm

    try {
      const token = localStorage.getItem('token')
      await axios.put(
        `http://localhost:5000/api/admin/aru/notifications/${notificationId}/archive`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      )

      // Remove from local state if viewing active, or update if viewing archived
      if (activeTab === 'active') {
        setNotifications(notifications.filter(notif => notif._id !== notificationId))
        // Update unread count if it was unread
        const archivedNotif = notifications.find(n => n._id === notificationId)
        if (archivedNotif && !archivedNotif.isRead) {
          setUnreadCount(prev => Math.max(0, prev - 1))
        }
        setActiveNotificationsCount(prev => Math.max(0, prev - 1))
      } else {
        setNotifications(notifications.map(notif =>
          notif._id === notificationId ? { ...notif, isArchived: true } : notif
        ))
      }

      showAlert({
        icon: 'success',
        title: 'Notification archived',
        text: 'The notification has been moved to archived.'
      })
    } catch (err) {
      console.error('Error archiving notification:', err)
      setError(err.response?.data?.message || 'Failed to archive notification')
      showAlert({
        icon: 'error',
        title: 'Archive failed',
        text: err.response?.data?.message || 'Failed to archive notification',
        tone: 'danger'
      })
    } finally {
      setArchiveConfirm(null)
    }
  }

  const handleUnarchive = async (notificationId) => {
    try {
      const token = localStorage.getItem('token')
      await axios.put(
        `http://localhost:5000/api/admin/aru/notifications/${notificationId}/unarchive`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      )

      // Remove from archived view
      setNotifications(notifications.filter(notif => notif._id !== notificationId))
      setActiveNotificationsCount(prev => prev + 1)

      showAlert({
        icon: 'success',
        title: 'Notification unarchived',
        text: 'The notification has been moved back to active notifications.'
      })

      // Refresh active notifications if needed
      if (activeTab === 'active') {
        fetchNotifications(true, 'active')
      }
    } catch (err) {
      console.error('Error unarchiving notification:', err)
      setError(err.response?.data?.message || 'Failed to unarchive notification')
      showAlert({
        icon: 'error',
        title: 'Unarchive failed',
        text: err.response?.data?.message || 'Failed to unarchive notification',
        tone: 'danger'
      })
    }
  }

  const handleArchiveAll = async () => {
    setArchiveAllConfirm(true)
  }

  const confirmArchiveAll = async () => {
    setArchiveAllConfirm(false)

    try {
      const token = localStorage.getItem('token')
      const response = await axios.put(
        'http://localhost:5000/api/admin/aru/notifications/archive-all',
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setNotifications([])
      setUnreadCount(0)
      setActiveNotificationsCount(0)
      setError(null)
      showAlert({
        icon: 'success',
        title: 'Notifications archived',
        text: `${response.data.count} notification(s) archived successfully.`
      })
    } catch (err) {
      console.error('Error archiving all notifications:', err)
      setError(err.response?.data?.message || 'Failed to archive all notifications')
      showAlert({
        icon: 'error',
        title: 'Archive failed',
        text: err.response?.data?.message || 'Failed to archive all notifications',
        tone: 'danger'
      })
    }
  }

  const handleDelete = async (notificationId) => {
    setDeleteConfirm({ notificationId })
  }

  const confirmDelete = async () => {
    const { notificationId } = deleteConfirm

    try {
      const token = localStorage.getItem('token')
      await axios.delete(
        `http://localhost:5000/api/admin/aru/notifications/${notificationId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      )

      // Remove from local state
      setNotifications(notifications.filter(notif => notif._id !== notificationId))

      // Update unread count if it was unread
      const deletedNotif = notifications.find(n => n._id === notificationId)
      if (deletedNotif && !deletedNotif.isRead) {
        setUnreadCount(prev => Math.max(0, prev - 1))
      }

      // Update active count if deleting from active tab
      if (activeTab === 'active') {
        setActiveNotificationsCount(prev => Math.max(0, prev - 1))
      }

      showAlert({
        icon: 'success',
        title: 'Notification deleted',
        text: 'The notification was removed successfully.'
      })
    } catch (err) {
      console.error('Error deleting notification:', err)
      setError(err.response?.data?.message || 'Failed to delete notification')
      showAlert({
        icon: 'error',
        title: 'Delete failed',
        text: err.response?.data?.message || 'Failed to delete notification',
        tone: 'danger'
      })
    } finally {
      setDeleteConfirm(null)
    }
  }

  const handleDeleteAll = async () => {
    setDeleteAllConfirm(true)
  }

  const confirmDeleteUnread = async () => {
    setDeleteUnreadConfirm(false)
    try {
      const token = localStorage.getItem('token')
      const unreadNotifications = notifications.filter(n => !n.isRead)
      const deletePromises = unreadNotifications.map(notif =>
        axios.delete(
          `http://localhost:5000/api/admin/aru/notifications/${notif._id}`,
          { headers: { Authorization: `Bearer ${token}` } }
        )
      )
      await Promise.all(deletePromises)

      setNotifications(notifications.filter(n => n.isRead))
      setUnreadCount(0)
      setActiveNotificationsCount(prev => Math.max(0, prev - unreadNotifications.length))
      showAlert({
        icon: 'success',
        title: 'Unread notifications deleted',
        text: `${unreadNotifications.length} unread notification(s) deleted successfully.`
      })
    } catch (err) {
      console.error('Error deleting unread notifications:', err)
      setError(err.response?.data?.message || 'Failed to delete unread notifications')
      showAlert({
        icon: 'error',
        title: 'Delete failed',
        text: err.response?.data?.message || 'Failed to delete unread notifications',
        tone: 'danger'
      })
    }
  }

  const confirmDeleteAll = async () => {
    setDeleteAllConfirm(false)

    try {
      const token = localStorage.getItem('token')
      const response = await axios.delete(
        'http://localhost:5000/api/admin/aru/notifications/delete-all',
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setNotifications([])
      setUnreadCount(0)
      if (activeTab === 'active') {
        setActiveNotificationsCount(0)
      }
      setError(null)
      showAlert({
        icon: 'success',
        title: 'Notifications deleted',
        text: `${response.data.count} notification(s) deleted successfully.`
      })
    } catch (err) {
      console.error('Error deleting all notifications:', err)
      setError(err.response?.data?.message || 'Failed to delete all notifications')
      showAlert({
        icon: 'error',
        title: 'Delete failed',
        text: err.response?.data?.message || 'Failed to delete all notifications',
        tone: 'danger'
      })
    }
  }

  const handleMarkAllRead = async () => {
    setMarkAllReadConfirm(true)
  }

  const confirmMarkAllRead = async () => {
    setMarkAllReadConfirm(false)

    try {
      const token = localStorage.getItem('token')
      await axios.put(
        'http://localhost:5000/api/admin/aru/notifications/mute-all',
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      )

      // Update local state
      setNotifications(notifications.map(notif => ({
        ...notif,
        isRead: true,
        readAt: new Date()
      })))
      setUnreadCount(0)
      setError(null)
      showAlert({
        icon: 'success',
        title: 'Marked as read',
        text: 'All notifications have been marked as read.'
      })
    } catch (err) {
      console.error('Error marking notifications as read:', err)
      setError(err.response?.data?.message || 'Failed to mark all notifications as read')
      showAlert({
        icon: 'error',
        title: 'Action failed',
        text: err.response?.data?.message || 'Failed to mark all notifications as read',
        tone: 'danger'
      })
    }
  }

  const handleMuteToggle = async () => {
    const result = await showAlert({
      icon: 'question',
      title: notificationsMuted ? 'Unmute Notifications' : 'Mute Notifications',
      text: notificationsMuted
        ? 'You will start receiving notification alerts again.'
        : 'You will stop receiving notification alerts until you unmute.',
      showCancel: true,
      confirmText: notificationsMuted ? 'Unmute' : 'Mute',
      cancelText: 'Cancel',
      tone: 'primary'
    })

    if (!result.isConfirmed) {
      return
    }

    const newMuteStatus = !notificationsMuted

    try {
      const token = localStorage.getItem('token')
      const response = await axios.put(
        'http://localhost:5000/api/admin/aru/notifications/mute',
        { muted: newMuteStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setNotificationsMuted(response.data.notificationsMuted)
      setError(null)
      showAlert({
        icon: 'success',
        title: notificationsMuted ? 'Notifications unmuted' : 'Notifications muted',
        text: response.data.message
      })
    } catch (err) {
      console.error('Error toggling mute:', err)
      setError(err.response?.data?.message || 'Failed to update mute status')
      showAlert({
        icon: 'error',
        title: 'Update failed',
        text: err.response?.data?.message || 'Failed to update mute status',
        tone: 'danger'
      })
    }
  }


  const formatTimestamp = (date) => {
    if (!date) return ''
    const now = new Date()
    const notifDate = new Date(date)
    const diffInSeconds = Math.floor((now - notifDate) / 1000)

    if (diffInSeconds < 60) {
      return 'Just now'
    } else if (diffInSeconds < 3600) {
      const minutes = Math.floor(diffInSeconds / 60)
      return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`
    } else if (diffInSeconds < 86400) {
      const hours = Math.floor(diffInSeconds / 3600)
      return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
    } else if (diffInSeconds < 604800) {
      const days = Math.floor(diffInSeconds / 86400)
      return `${days} ${days === 1 ? 'day' : 'days'} ago`
    } else {
      return notifDate.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    }
  }

  const formatFullTimestamp = (date) => {
    if (!date) return ''
    const d = new Date(date)
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const day = String(d.getDate()).padStart(2, '0')
    const month = months[d.getMonth()]
    const year = d.getFullYear()
    let hours = d.getHours()
    const minutes = String(d.getMinutes()).padStart(2, '0')
    const ampm = hours >= 12 ? 'PM' : 'AM'
    hours = hours % 12
    hours = hours ? hours : 12
    const formattedHours = String(hours).padStart(2, '0')
    return `${day}-${month}-${year} ${formattedHours}:${minutes} ${ampm}`
  }

  const toggleExpanded = (notificationId) => {
    setExpandedId(expandedId === notificationId ? null : notificationId)
  }

  const handleRefresh = async () => {
    await Promise.all([
      fetchNotifications(),
      fetchUnreadCount(),
      fetchMuteStatus()
    ])
  }

  // ARU Sidebar Menu Items
  const sidebarItems = [
    {
      icon: '📊',
      label: 'Dashboard',
      path: '/aru/dashboard'
    },
    {
      icon: '👤',
      label: 'Profile',
      path: '/aru/profile'
    },
    {
      icon: '👥',
      label: 'Alumni Accounts & Profile',
      path: '/aru/alumni-accounts'
    },
    {
      icon: '👨‍🏫',
      label: 'Course Coordinator Account Management',
      path: '/aru/course-coordinators'
    },
    {
      icon: '🔐',
      label: 'User Management (RBAC)',
      path: '/aru/users'
    },
    {
      icon: '🔑',
      label: 'Permission Management',
      path: '/aru/permissions'
    },
    {
      icon: '🔔',
      label: 'Notifications',
      path: '/aru/notifications',
      badge: unreadCount
    },
    {
      icon: '⚙️',
      label: 'Settings',
      path: '/aru/settings'
    }
  ]


  return (
    <DashboardLayout
      sidebarItems={sidebarItems}
      activeItem="/aru/notifications"
      headerTitle="BUKSU: ARU"
      sidebarTitle="Alumni Coordination Hub"
      sidebarSubtitle="Administrative Dashboard"
      userEmail={user?.email}
      loading={loading}
    >
      <div className="notifications-container">
        <div className="notifications-content">
          <div className="notifications-title-bar">
            <div>
              <h2>Notifications</h2>
              {notificationsMuted && (
                <p className="blocked-indicator">Notifications are currently muted</p>
              )}
            </div>
            <div className="notifications-actions" ref={headerMenuRef}>
              <button
                className="hamburger-menu-btn"
                onClick={() => setHeaderMenuOpen(!headerMenuOpen)}
                title="Options"
              >
                <span className="hamburger-icon">☰</span>
              </button>
              {headerMenuOpen && (
                <div className="header-menu-dropdown">
                  {activeTab === 'active' && unreadCount > 0 && (
                    <button
                      className="header-menu-item"
                      onClick={() => {
                        setHeaderMenuOpen(false)
                        setMarkAllReadConfirm(true)
                      }}
                    >
                      Mark all as read
                    </button>
                  )}
                  {activeTab === 'active' && unreadCount > 0 && (
                    <button
                      className="header-menu-item"
                      onClick={() => {
                        setHeaderMenuOpen(false)
                        setDeleteUnreadConfirm(true)
                      }}
                    >
                      Delete
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      className="header-menu-item"
                      onClick={() => {
                        setHeaderMenuOpen(false)
                        setDeleteAllConfirm(true)
                      }}
                    >
                      Delete All
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="notifications-tabs">
            <button
              className={`tab-button ${activeTab === 'active' ? 'active' : ''}`}
              onClick={() => setActiveTab('active')}
            >
              Active ({activeNotificationsCount})
            </button>
            <button
              className={`tab-button ${activeTab === 'archived' ? 'active' : ''}`}
              onClick={() => setActiveTab('archived')}
            >
              Archived
            </button>
          </div>

          {error && (
            <div className="error-message">{error}</div>
          )}

          <div className="notifications-list">
            {notifications.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">🔔</div>
                <p>No notifications</p>
              </div>
            ) : (
              notifications.map((notification) => {
                const message = notification.message || notification.content || ''
                const isDocumentRequest = notification.title?.toLowerCase().includes('document request')

                const handleNotificationClick = async (e) => {
                  // Don't navigate if clicking on the menu button or dropdown
                  if (e.target.closest('.notification-menu-container') || e.target.closest('.notification-menu-dropdown')) {
                    return
                  }

                  // Mark as read if unread
                  if (!notification.isRead) {
                    await handleMarkAsRead(notification._id, false)
                  }

                  // If it's a document request notification, navigate to document requests page
                  if (isDocumentRequest) {
                    navigate('/aru/approval-documents')
                  }
                }

                return (
                  <div
                    key={notification._id}
                    className={`notification-item ${!notification.isRead ? 'unread' : ''} ${expandedId === notification._id ? 'expanded' : ''} ${isDocumentRequest ? 'clickable' : ''}`}
                    onClick={handleNotificationClick}
                  >
                    <div className="notification-main">
                      <div className="notification-avatar">
                        <span className="avatar-dot"></span>
                      </div>
                      <div className="notification-content">
                        <div className="notification-header">
                          <h3 className="notification-title">{notification.title}</h3>
                          <span className="notification-time">{formatTimestamp(notification.createdAt)}</span>
                        </div>
                        <p className="notification-text">
                          {expandedId === notification._id || message.length <= 200
                            ? message
                            : `${message.substring(0, 200)}...`}
                        </p>
                        {expandedId === notification._id && (
                          <div className="notification-details">
                            <p className="notification-full-time">
                              {formatFullTimestamp(notification.createdAt)}
                            </p>
                            {notification.readAt && (
                              <p className="notification-read-time">
                                Read: {formatFullTimestamp(notification.readAt)}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="notification-menu-container" ref={menuRef}>
                      <button
                        className="notification-menu-btn"
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenMenuId(openMenuId === notification._id ? null : notification._id)
                        }}
                        title="More options"
                      >
                        <span className="menu-dots">⋯</span>
                      </button>
                      {openMenuId === notification._id && (
                        <div className="notification-menu-dropdown">
                          <button
                            className="menu-item"
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleExpanded(notification._id)
                              setOpenMenuId(null)
                            }}
                          >
                            {expandedId === notification._id ? 'Hide Details' : 'Show Details'}
                          </button>
                          <button
                            className="menu-item"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleMarkAsRead(notification._id, notification.isRead)
                              setOpenMenuId(null)
                            }}
                          >
                            {notification.isRead ? 'Mark as Unread' : 'Mark as Read'}
                          </button>
                          {activeTab === 'active' ? (
                            <button
                              className="menu-item"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleArchive(notification._id)
                                setOpenMenuId(null)
                              }}
                            >
                              Archive
                            </button>
                          ) : (
                            <button
                              className="menu-item"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleUnarchive(notification._id)
                                setOpenMenuId(null)
                              }}
                            >
                              Unarchive
                            </button>
                          )}
                          {isDocumentRequest && (
                            <button
                              className="menu-item"
                              onClick={(e) => {
                                e.stopPropagation()
                                navigate('/aru/approval-documents')
                                setOpenMenuId(null)
                              }}
                            >
                              View Request
                            </button>
                          )}
                          <button
                            className="menu-item delete"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDelete(notification._id)
                              setOpenMenuId(null)
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* Confirm Dialogs */}
      {deleteConfirm && (
        <ConfirmDialog
          isOpen={true}
          title="Delete Notification"
          message="Are you sure you want to delete this notification permanently?"
          confirmText="Delete"
          cancelText="Cancel"
          type="danger"
          onConfirm={confirmDelete}
          onCancel={() => setDeleteConfirm(null)}
        />
      )}

      <ConfirmDialog
        isOpen={deleteAllConfirm}
        title="Delete All Notifications"
        message="Are you sure you want to permanently delete all notifications? This action cannot be undone."
        confirmText="Delete All"
        cancelText="Cancel"
        type="danger"
        onConfirm={confirmDeleteAll}
        onCancel={() => setDeleteAllConfirm(false)}
      />

      <ConfirmDialog
        isOpen={markAllReadConfirm}
        title="Mark All as Read"
        message="Are you sure you want to mark all notifications as read?"
        confirmText="Mark All as Read"
        cancelText="Cancel"
        type="warning"
        onConfirm={confirmMarkAllRead}
        onCancel={() => setMarkAllReadConfirm(false)}
      />

      {archiveConfirm && (
        <ConfirmDialog
          isOpen={true}
          title="Archive Notification"
          message="Are you sure you want to archive this notification? You can unarchive it later from the Archived tab."
          confirmText="Archive"
          cancelText="Cancel"
          type="primary"
          onConfirm={confirmArchive}
          onCancel={() => setArchiveConfirm(null)}
        />
      )}

      <ConfirmDialog
        isOpen={archiveAllConfirm}
        title="Archive All Notifications"
        message="Are you sure you want to archive all notifications? You can unarchive them later from the Archived tab."
        confirmText="Archive All"
        cancelText="Cancel"
        type="primary"
        onConfirm={confirmArchiveAll}
        onCancel={() => setArchiveAllConfirm(false)}
      />


    </DashboardLayout>
  )
}

export default ARUNotifications

