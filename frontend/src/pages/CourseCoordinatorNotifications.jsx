import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import socketService from '../services/socketService'
import DashboardLayout from '../components/DashboardLayout'
import Swal from 'sweetalert2'
import { showAlert, showLoading, hideLoading } from '../utils/alert'
import { useAccountChange } from '../hooks/useAccountChange'
import './CourseCoordinatorNotifications.css'
import '../styles/alerts.css'

const CourseCoordinatorNotifications = () => {
  const navigate = useNavigate()
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [expandedId, setExpandedId] = useState(null)
  const [notificationsMuted, setNotificationsMuted] = useState(false)
  const [user, setUser] = useState(null)
  const pollIntervalRef = useRef(null)
  const [openMenuId, setOpenMenuId] = useState(null)
  const menuRef = useRef(null)
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false)
  const headerMenuRef = useRef(null)

  // Detect account changes and refresh data
  useAccountChange(
    ({ userId, user: newUser }) => {
      // Account changed - clear all state and refetch data
      setUser(null)
      setNotifications([])
      setUnreadCount(0)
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
      setNotificationsMuted(false)
    }
  )

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpenMenuId(null)
      }
      if (headerMenuRef.current && !headerMenuRef.current.contains(event.target)) {
        setHeaderMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  useEffect(() => {
    if (loading) {
      showLoading({ title: 'Loading...', text: 'Loading notifications' })
    }
    fetchUserData()
    fetchNotifications()
    fetchMuteStatus()

    socketService.connect()

    const handleNewNotification = (notification) => {
      setNotifications(prev => {
        const exists = prev.some(n => n._id === notification._id)
        if (exists) return prev
        return [notification, ...prev]
      })

      if (!notification.isRead) {
        setUnreadCount(prev => prev + 1)
      }

      Swal.fire({
        icon: 'info',
        title: 'New Notification',
        text: notification.title,
        confirmButtonColor: '#3b82f6',
        confirmButtonText: 'OK',
        timer: 3000,
        timerProgressBar: true,
        customClass: {
          popup: 'swal-popup',
          title: 'swal-title',
          confirmButton: 'swal-btn swal-btn--primary'
        }
      })
    }

    const handleUnreadCountUpdate = (data) => {
      setUnreadCount(data.unreadCount || 0)
    }

    socketService.on('newNotification', handleNewNotification)
    socketService.on('unreadCountUpdate', handleUnreadCountUpdate)

    pollIntervalRef.current = setInterval(() => {
      fetchNotifications(true)
      fetchMuteStatus()
    }, 60000)

    return () => {
      socketService.off('newNotification', handleNewNotification)
      socketService.off('unreadCountUpdate', handleUnreadCountUpdate)
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current)
      }
    }
  }, [])

  const fetchUserData = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        navigate('/course-coordinator/login')
        return
      }

      const response = await axios.get('http://localhost:5000/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      })

      if (response.data.role !== 'course-coordinator') {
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
  }

  const fetchNotifications = async (silent = false) => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        navigate('/course-coordinator/login')
        return
      }

      if (!silent) {
        setLoading(true)
        showLoading({ title: 'Loading...', text: 'Loading notifications' })
      }

      const response = await axios.get('http://localhost:5000/api/alumni/notifications', {
        headers: { Authorization: `Bearer ${token}` }
      })

      setNotifications(response.data.notifications || [])
      setUnreadCount(response.data.unreadCount || 0)
      setError(null)
    } catch (err) {
      console.error('Error fetching notifications:', err)
      if (err.response?.status === 401) {
        AuthService.logout(navigate)
      } else if (!silent) {
        setError('Failed to load notifications')
      }
    } finally {
      if (!silent) {
        setLoading(false)
        hideLoading()
      }
    }
  }

  const handleMarkAsRead = async (notificationId, currentStatus) => {
    try {
      const token = localStorage.getItem('token')
      await axios.put(
        `http://localhost:5000/api/alumni/notifications/${notificationId}/read`,
        { isRead: !currentStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setNotifications(notifications.map(notif =>
        notif._id === notificationId
          ? { ...notif, isRead: !currentStatus, readAt: !currentStatus ? new Date() : null }
          : notif
      ))

      if (currentStatus) {
        setUnreadCount(prev => prev + 1)
      } else {
        setUnreadCount(prev => Math.max(0, prev - 1))
      }

      showAlert({
        icon: 'success',
        title: 'Notification updated',
        text: `Notification marked as ${!currentStatus ? 'read' : 'unread'}.`
      })
    } catch (err) {
      console.error('Error marking notification:', err)
      const errorMessage = err.response?.data?.message || 'Failed to update notification'
      setError(errorMessage)
      showAlert({
        icon: 'error',
        title: 'Action failed',
        text: errorMessage,
        tone: 'danger'
      })
    }
  }

  const handleMarkAllRead = async () => {
    const result = await Swal.fire({
      title: 'Mark All as Read',
      text: 'Mark all notifications as read?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Mark All Read',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#3b82f6',
      cancelButtonColor: '#6b7280',
      customClass: {
        popup: 'swal-popup',
        title: 'swal-title',
        confirmButton: 'swal-btn swal-btn--primary',
        cancelButton: 'swal-btn swal-btn--secondary'
      }
    })

    if (!result.isConfirmed) {
      return
    }

    try {
      const token = localStorage.getItem('token')
      await axios.put(
        'http://localhost:5000/api/alumni/notifications/mark-all-read',
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setNotifications(notifications.map(notif => ({
        ...notif,
        isRead: true,
        readAt: new Date()
      })))
      setUnreadCount(0)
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

  const handleDelete = async (notificationId) => {
    const result = await Swal.fire({
      title: 'Delete Notification',
      text: 'Are you sure you want to delete this notification?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Delete',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      customClass: {
        popup: 'swal-popup',
        title: 'swal-title',
        confirmButton: 'swal-btn swal-btn--danger',
        cancelButton: 'swal-btn swal-btn--secondary'
      }
    })

    if (!result.isConfirmed) {
      return
    }

    try {
      const token = localStorage.getItem('token')
      await axios.delete(
        `http://localhost:5000/api/alumni/notifications/${notificationId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setNotifications(notifications.filter(notif => notif._id !== notificationId))
      const deleted = notifications.find(n => n._id === notificationId)
      if (deleted && !deleted.isRead) {
        setUnreadCount(prev => Math.max(0, prev - 1))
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
    }
  }

  const handleDeleteAll = async () => {
    const result = await Swal.fire({
      title: 'Delete All Notifications',
      text: 'This will permanently delete all notifications. Continue?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Delete All',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      customClass: {
        popup: 'swal-popup',
        title: 'swal-title',
        confirmButton: 'swal-btn swal-btn--danger',
        cancelButton: 'swal-btn swal-btn--secondary'
      }
    })

    if (!result.isConfirmed) {
      return
    }

    try {
      const token = localStorage.getItem('token')
      const response = await axios.delete(
        'http://localhost:5000/api/alumni/notifications/delete-all',
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setNotifications([])
      setUnreadCount(0)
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

  const handleDeleteUnread = async () => {
    const result = await Swal.fire({
      title: 'Delete Unread Notifications',
      text: `This will permanently delete ${unreadCount} unread notification(s). Continue?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Delete',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      customClass: {
        popup: 'swal-popup',
        title: 'swal-title',
        confirmButton: 'swal-btn swal-btn--danger',
        cancelButton: 'swal-btn swal-btn--secondary'
      }
    })

    if (!result.isConfirmed) {
      return
    }

    try {
      const token = localStorage.getItem('token')
      const unreadNotifications = notifications.filter(n => !n.isRead)
      const deletePromises = unreadNotifications.map(notif =>
        axios.delete(
          `http://localhost:5000/api/alumni/notifications/${notif._id}`,
          { headers: { Authorization: `Bearer ${token}` } }
        )
      )
      await Promise.all(deletePromises)

      setNotifications(notifications.filter(n => n.isRead))
      setUnreadCount(0)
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

  const handleMuteToggle = async () => {
    const result = await showAlert({
      icon: 'question',
      title: notificationsMuted ? 'Unmute Notifications' : 'Mute Notifications',
      text: notificationsMuted
        ? 'Unmute notifications so you receive alerts again?'
        : 'Mute notifications to stop receiving alerts?',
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
        'http://localhost:5000/api/alumni/notifications/mute',
        { muted: newMuteStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setNotificationsMuted(response.data.notificationsMuted)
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

  const fetchMuteStatus = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) return

      const response = await axios.get('http://localhost:5000/api/alumni/notifications/mute-status', {
        headers: { Authorization: `Bearer ${token}` }
      })

      setNotificationsMuted(response.data.notificationsMuted || false)
    } catch (err) {
      console.error('Error fetching mute status:', err)
    }
  }

  const fetchUnreadOnly = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) return

      const response = await axios.get('http://localhost:5000/api/alumni/notifications/unread-count', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setUnreadCount(response.data.unreadCount || 0)
    } catch (err) {
      console.error('Error fetching unread count:', err)
    }
  }

  const toggleExpanded = (notificationId) => {
    setExpandedId(expandedId === notificationId ? null : notificationId)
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

  const handleRefresh = async () => {
    await Promise.all([fetchNotifications(), fetchUnreadOnly(), fetchMuteStatus()])
  }

  const sidebarItems = [
    {
      icon: '📊',
      label: 'Dashboard',
      path: '/course-coordinator/dashboard'
    },
    {
      icon: '👤',
      label: 'Profile',
      path: '/course-coordinator/profile'
    },
    {
      icon: '👥',
      label: 'Alumni Monitoring',
      path: '/course-coordinator/alumni'
    },
    {
      icon: '🔔',
      label: 'Notifications',
      path: '/course-coordinator/notifications',
      badge: unreadCount
    },
    {
      icon: '⚙️',
      label: 'Settings',
      path: '/course-coordinator/settings'
    }
  ]

  if (loading) {
    return (
      <DashboardLayout
        sidebarItems={sidebarItems}
        activeItem="/course-coordinator/notifications"
        headerTitle="BUKSU: Course Coordinator"
        sidebarTitle="Course Coordinator"
        sidebarSubtitle="Alumni Management"
        showProfileButton={false}
        userEmail={user?.email}
        loading={loading}
      >
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout
      sidebarItems={sidebarItems}
      activeItem="/course-coordinator/notifications"
      headerTitle="BUKSU: Course Coordinator"
      sidebarTitle="Course Coordinator"
      sidebarSubtitle="Alumni Management"
      showProfileButton={false}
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
                  {unreadCount > 0 && (
                    <button
                      className="header-menu-item"
                      onClick={() => {
                        setHeaderMenuOpen(false)
                        handleMarkAllRead()
                      }}
                    >
                      Mark all as read
                    </button>
                  )}
                  {unreadCount > 0 && (
                    <button
                      className="header-menu-item"
                      onClick={() => {
                        setHeaderMenuOpen(false)
                        handleDeleteUnread()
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
                        handleDeleteAll()
                      }}
                    >
                      Delete All
                    </button>
                  )}
                </div>
              )}
            </div>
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
                    navigate('/course-coordinator/document-requests')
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
                          {isDocumentRequest && (
                            <button
                              className="menu-item"
                              onClick={(e) => {
                                e.stopPropagation()
                                setOpenMenuId(null)
                                // Navigate to alumni list to view the request
                                // Document requests are handled through the alumni details page
                                showAlert({
                                  icon: 'info',
                                  title: 'View Document Request',
                                  text: 'Please go to Alumni Monitoring to view and manage document requests for this alumni.'
                                })
                                // Optionally navigate to alumni list
                                setTimeout(() => {
                                  navigate('/course-coordinator/alumni')
                                }, 1500)
                              }}
                            >
                              View Request
                            </button>
                          )}
                          <button
                            className="menu-item delete"
                            onClick={async (e) => {
                              e.stopPropagation()
                              setOpenMenuId(null)
                              await handleDelete(notification._id)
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


    </DashboardLayout>
  )
}

export default CourseCoordinatorNotifications



