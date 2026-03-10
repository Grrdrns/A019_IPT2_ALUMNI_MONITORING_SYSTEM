import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import DashboardLayout from '../components/DashboardLayout'
import { useToast } from '../context/ToastContext'
import Swal from 'sweetalert2'
import { useAccountChange } from '../hooks/useAccountChange'
import { showLoading, hideLoading } from '../utils/alert'
import './Settings.css'
import '../styles/alerts.css'

const ARUSettings = () => {
  const navigate = useNavigate()
  const toast = useToast()
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeModal, setActiveModal] = useState(null)
  const [formData, setFormData] = useState({})
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [user, setUser] = useState(null)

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

  const fetchSettings = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        navigate('/aru/login')
        return
      }

      const response = await axios.get('http://localhost:5000/api/admin/aru/settings', {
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

      const response = await axios.get('http://localhost:5000/api/admin/aru/notifications/unread-count', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setUnreadCount(response.data.unreadCount || 0)
    } catch (err) {
      console.error('Error fetching unread count:', err)
    }
  }, [])

  // Detect account changes and refresh data
  useAccountChange(
    ({ userId, user: newUser }) => {
      // Account changed - clear all state and refetch data
      setUser(null)
      setSettings(null)
      setFormData({})
      setError(null)
      setSuccess(null)
      setUnreadCount(0)
      setActiveModal(null)
      setLoading(true)
      showLoading({ title: 'Loading...', text: 'Refreshing settings' })
      // Refetch data for new account
      fetchUserData()
      fetchSettings()
      fetchUnreadCount()
    },
    () => {
      // User logged out - clear state
      setUser(null)
      setSettings(null)
      setFormData({})
      setActiveModal(null)
      navigate('/aru/login')
    }
  )

  useEffect(() => {
    if (loading) {
      showLoading({ title: 'Loading...', text: 'Loading settings' })
    }
    fetchUserData()
    fetchSettings()
    fetchUnreadCount()

    // Poll for unread count every 30 seconds
    const interval = setInterval(() => {
      fetchUnreadCount()
    }, 30000)

    return () => clearInterval(interval)
  }, [fetchUserData, fetchSettings, fetchUnreadCount])


  const handleChangePassword = () => {
    setActiveModal('password')
    setFormData({ currentPassword: '', newPassword: '', confirmPassword: '' })
    setError(null)
    setSuccess(null)
  }

  const handleAddEmail = () => {
    setActiveModal('email')
    setFormData({ email: settings?.user?.email || '', password: '' })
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

  const handleUpdateEmail = async (e) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    try {
      const token = localStorage.getItem('token')
      const response = await axios.put(
        'http://localhost:5000/api/admin/aru/settings/email',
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


  const handleRefresh = async () => {
    await Promise.all([
      fetchUserData(),
      fetchSettings(),
      fetchUnreadCount()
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
      activeItem="/aru/settings"
      headerTitle="BUKSU: ARU"
      sidebarTitle="Alumni Coordination Hub"
      sidebarSubtitle="Administrative Dashboard"
      userEmail={user?.email}
      loading={loading}
    >
      <div className="settings-container">
        <div className="settings-content">
          <div className="settings-title-bar">
            <h2>Settings</h2>
          </div>

          <div className="settings-list">
            <button className="settings-item" onClick={handleChangePassword}>
              Change Password
            </button>
            <button className="settings-item" onClick={handleAddEmail}>
              Update Email Address
            </button>
            <button className="settings-item" onClick={handleAbout}>
              About
            </button>
            <button className="settings-item" onClick={handleLogout}>
              Logout
            </button>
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
    </DashboardLayout>
  )
}

export default ARUSettings

