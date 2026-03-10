import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import { useToast } from '../context/ToastContext'
import Swal from 'sweetalert2'
import { useAccountChange } from '../hooks/useAccountChange'
import { showLoading, hideLoading } from '../utils/alert'
import './Settings.css'
import '../styles/alerts.css'

const Settings = () => {
  const navigate = useNavigate()
  const toast = useToast()
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeModal, setActiveModal] = useState(null)
  const [formData, setFormData] = useState({})
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)

  // Define fetch functions using useCallback
  const fetchSettings = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        navigate('/login')
        return
      }

      const response = await axios.get('http://localhost:5000/api/alumni/settings', {
        headers: { Authorization: `Bearer ${token}` }
      })

      setSettings(response.data)
    } catch (err) {
      console.error('Error fetching settings:', err)
      if (err.response?.status === 401) {
        AuthService.logout(navigate)
      } else {
        setError('Failed to load settings')
      }
    } finally {
      setLoading(false)
      hideLoading()
    }
  }, [navigate])

  const fetchUnreadCount = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) return

      const response = await axios.get('http://localhost:5000/api/alumni/notifications/unread-count', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setUnreadCount(response.data.unreadCount || 0)
    } catch (err) {
      // Silently fail - don't show error for notification count
      console.error('Error fetching unread count:', err)
    }
  }, [])

  // Detect account changes and refresh data
  useAccountChange(
    ({ userId, user: newUser }) => {
      // Account changed - clear all state and refetch data
      setSettings(null)
      setFormData({})
      setError(null)
      setSuccess(null)
      setUnreadCount(0)
      setActiveModal(null)
      setLoading(true)
      showLoading({ title: 'Loading...', text: 'Refreshing settings' })
      // Refetch data for new account
      fetchSettings()
      fetchUnreadCount()
    },
    () => {
      // User logged out - clear state
      setSettings(null)
      setFormData({})
      setActiveModal(null)
      navigate('/login')
    }
  )

  useEffect(() => {
    if (loading) {
      showLoading({ title: 'Loading...', text: 'Loading settings' })
    }
    fetchSettings()
    fetchUnreadCount()

    // Poll for unread count every 30 seconds
    const interval = setInterval(() => {
      fetchUnreadCount()
    }, 30000)

    return () => clearInterval(interval)
  }, [fetchSettings, fetchUnreadCount])


  const handleAddEmail = () => {
    setActiveModal('email')
    setFormData({ email: settings?.user?.email || '', password: '' })
    setError(null)
    setSuccess(null)
  }

  const handleChangePassword = () => {
    setActiveModal('password')
    setFormData({ currentPassword: '', newPassword: '', confirmPassword: '' })
    setError(null)
    setSuccess(null)
  }

  const handleNotificationSettings = () => {
    setActiveModal('notifications')
    setFormData({
      emailNotifications: settings?.contactPreferences?.emailNotifications ?? true
    })
    setError(null)
    setSuccess(null)
  }

  const handleContact = () => {
    setActiveModal('contact')
    setError(null)
    setSuccess(null)
  }

  const handleAbout = () => {
    setActiveModal('about')
    setError(null)
    setSuccess(null)
  }

  const handleLogout = async () => {
    const result = await Swal.fire({
      title: 'Confirm Logout',
      text: 'Are you sure you want to log out?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Logout',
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

    if (result.isConfirmed) {
      AuthService.logout(navigate)
    }
  }

  const handleCloseModal = () => {
    setActiveModal(null)
    setFormData({})
    setError(null)
    setSuccess(null)
  }

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }))
  }

  const handleUpdateEmail = async (e) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    try {
      const token = localStorage.getItem('token')
      const response = await axios.put(
        'http://localhost:5000/api/alumni/settings/email',
        { email: formData.email, password: formData.password },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setSuccess(response.data.message)
      toast.success('Email updated successfully')
      await fetchSettings()
      setTimeout(() => {
        handleCloseModal()
      }, 1500)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update email')
    }
  }

  const handleUpdatePassword = async (e) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    // Validate passwords match
    if (formData.newPassword !== formData.confirmPassword) {
      setError('New passwords do not match')
      return
    }

    // Validate password length
    if (formData.newPassword.length < 6) {
      setError('New password must be at least 6 characters long')
      return
    }

    try {
      const token = localStorage.getItem('token')
      const response = await axios.put(
        'http://localhost:5000/api/auth/change-password',
        {
          currentPassword: formData.currentPassword,
          newPassword: formData.newPassword
        },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setSuccess(response.data.message || 'Password updated successfully')
      toast.success('Password updated successfully')
      setTimeout(() => {
        handleCloseModal()
      }, 1500)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update password')
    }
  }

  const handleUpdateNotifications = async (e) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    try {
      const token = localStorage.getItem('token')
      await axios.put(
        'http://localhost:5000/api/alumni/settings/notifications',
        { contactPreferences: { emailNotifications: formData.emailNotifications } },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setSuccess('Notification settings updated successfully')
      toast.success('Notification settings updated successfully')
      await fetchSettings()
      setTimeout(() => {
        handleCloseModal()
      }, 1500)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update notification settings')
    }
  }

  const handleDashboardClick = () => {
    navigate('/alumni/dashboard')
  }

  const handleProfileClick = () => {
    navigate('/alumni/profile')
  }

  const handleNotificationsClick = () => {
    navigate('/alumni/notifications')
  }

  const handleDocumentRequestsClick = () => {
    navigate('/alumni/dashboard')
  }


  if (loading) {
    return (
      <div className="settings-container">
        <div className="loading">Loading settings...</div>
      </div>
    )
  }

  return (
    <div className="settings-container">
      {/* Sidebar */}
      <div className="sidebar">
        <div className="sidebar-header">
          <div className="logo">
            <div className="logo-shield">
              <div className="shield-blue"></div>
              <div className="shield-yellow"></div>
              <div className="shield-red"></div>
            </div>
          </div>
          <h2>Hello, Achievers!</h2>
          <p>Let's Stay Connected.</p>
        </div>

        <nav className="sidebar-nav">
          <button className="nav-item" onClick={handleDashboardClick}>
            <span className="nav-icon">📊</span>
            Dashboard
          </button>
          <button className="nav-item" onClick={handleProfileClick}>
            <span className="nav-icon">👤</span>
            Profile
          </button>
          <button className="nav-item" onClick={() => navigate('/alumni/tracer')}>
            <span className="nav-icon">📋</span>
            Alumni Tracer
          </button>
          <button className="nav-item" onClick={handleNotificationsClick}>
            <span className="nav-icon">🔔</span>
            Notifications
            {unreadCount > 0 && <span className="badge">{unreadCount}</span>}
          </button>
          <button className="nav-item active">
            <span className="nav-icon">⚙️</span>
            Settings
          </button>
        </nav>

        <div className="sidebar-footer">
          <button className="logout-btn" onClick={handleLogout}>
            <span className="nav-icon">←</span>
            Log out
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="main-content">
        <header className="main-header">
          <div className="header-logo">
            <div className="logo-shield">
              <div className="shield-blue"></div>
              <div className="shield-yellow"></div>
              <div className="shield-red"></div>
            </div>
            <h1>BUKSU: Alumni MS</h1>
          </div>
        </header>

        <div className="settings-content">
          <div className="settings-title-bar">
            <h2>Settings</h2>
          </div>

          <div className="settings-list">
            <button className="settings-item" onClick={handleChangePassword}>
              Change Password
            </button>
            <button className="settings-item" onClick={handleAddEmail}>
              Add New Email Address
            </button>
            <button className="settings-item" onClick={handleNotificationSettings}>
              Notification Settings
            </button>
            <button className="settings-item" onClick={handleContact}>
              Contact
            </button>
            <button className="settings-item" onClick={handleAbout}>
              About
            </button>
            <button className="settings-item" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>
      </div>

      {/* Modals */}
      {activeModal === 'password' && (
        <div className="modal-overlay" onClick={handleCloseModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Change Password</h3>
            {error && <div className="error-message">{error}</div>}
            {success && <div className="success-message">{success}</div>}
            <form onSubmit={handleUpdatePassword}>
              <div className="form-group">
                <label>Current Password</label>
                <input
                  type="password"
                  name="currentPassword"
                  value={formData.currentPassword || ''}
                  onChange={handleInputChange}
                  required
                  placeholder="Enter your current password"
                />
              </div>
              <div className="form-group">
                <label>New Password</label>
                <input
                  type="password"
                  name="newPassword"
                  value={formData.newPassword || ''}
                  onChange={handleInputChange}
                  required
                  minLength={6}
                  placeholder="Enter your new password (min. 6 characters)"
                />
              </div>
              <div className="form-group">
                <label>Confirm New Password</label>
                <input
                  type="password"
                  name="confirmPassword"
                  value={formData.confirmPassword || ''}
                  onChange={handleInputChange}
                  required
                  minLength={6}
                  placeholder="Confirm your new password"
                />
              </div>
              <div className="modal-actions">
                <button type="button" onClick={handleCloseModal}>Cancel</button>
                <button type="submit">Change Password</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeModal === 'email' && (
        <div className="modal-overlay" onClick={handleCloseModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Update Email Address</h3>
            {error && <div className="error-message">{error}</div>}
            {success && <div className="success-message">{success}</div>}
            <form onSubmit={handleUpdateEmail}>
              <div className="form-group">
                <label>New Email Address</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email || ''}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <div className="form-group">
                <label>Current Password</label>
                <input
                  type="password"
                  name="password"
                  value={formData.password || ''}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <div className="modal-actions">
                <button type="button" onClick={handleCloseModal}>Cancel</button>
                <button type="submit">Update Email</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeModal === 'notifications' && (
        <div className="modal-overlay" onClick={handleCloseModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Notification Settings</h3>
            {error && <div className="error-message">{error}</div>}
            {success && <div className="success-message">{success}</div>}
            <form onSubmit={handleUpdateNotifications}>
              <div className="form-group checkbox-group">
                <label>
                  <input
                    type="checkbox"
                    name="emailNotifications"
                    checked={formData.emailNotifications || false}
                    onChange={handleInputChange}
                  />
                  Email Notifications
                </label>
              </div>
              <div className="modal-actions">
                <button type="button" onClick={handleCloseModal}>Cancel</button>
                <button type="submit">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeModal === 'contact' && (
        <div className="modal-overlay" onClick={handleCloseModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Contact Us</h3>
            <div className="contact-info">
              <p><strong>Email:</strong> 2301110373@student.buksu.edu.ph</p>
              <p><strong>Phone:</strong> 09269441179</p>
              <p><strong>Address:</strong> Malaybalay City, Bukidnon, Philippines</p>
              <p>For support inquiries, please contact us through the above channels.</p>
            </div>
            <div className="modal-actions">
              <button type="button" onClick={handleCloseModal}>Close</button>
            </div>
          </div>
        </div>
      )}

      {activeModal === 'about' && (
        <div className="modal-overlay" onClick={handleCloseModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>About BUKSU Alumni MS</h3>
            <div className="about-info">
              <p>BUKSU Alumni Management System is a platform designed to help maintain connections with alumni and manage alumni records.</p>
              <p><strong>Version:</strong> 15.0</p>
              <p><strong>Developed for:</strong> Bukidnon State University</p>
            </div>
            <div className="modal-actions">
              <button type="button" onClick={handleCloseModal}>Close</button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default Settings
