import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import DashboardLayout from '../components/DashboardLayout'
import Swal from 'sweetalert2'
import { useAccountChange } from '../hooks/useAccountChange'
import { showLoading, hideLoading } from '../utils/alert'
import './Settings.css'
import '../styles/alerts.css'

const CourseCoordinatorSettings = () => {
  const navigate = useNavigate()
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeModal, setActiveModal] = useState(null)
  const [formData, setFormData] = useState({})
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [user, setUser] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)

  // Detect account changes and refresh data
  useAccountChange(
    ({ userId, user: newUser }) => {
      // Account changed - clear all state and refetch data
      setUser(null)
      setSettings(null)
      setFormData({})
      setError(null)
      setSuccess(null)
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
    }
  )

  useEffect(() => {
    if (loading) {
      showLoading({ title: 'Loading...', text: 'Loading settings' })
    }
    fetchUserData()
    fetchSettings()
    fetchUnreadCount()

    const interval = setInterval(() => {
      fetchUnreadCount()
    }, 30000)

    return () => clearInterval(interval)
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

  const fetchSettings = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        navigate('/course-coordinator/login')
        return
      }

      const response = await axios.get('http://localhost:5000/api/course-coordinator/settings', {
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
  }

  const fetchUnreadCount = async () => {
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

  const handleChangePassword = () => {
    setActiveModal('password')
    setFormData({ currentPassword: '', newPassword: '', confirmPassword: '' })
    setError(null)
    setSuccess(null)
  }

  const handleUpdateEmailClick = () => {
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
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const handleUpdatePassword = async (e) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    if (formData.newPassword !== formData.confirmPassword) {
      setError('New passwords do not match')
      return
    }

    if ((formData.newPassword || '').length < 6) {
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
      await Swal.fire({
        icon: 'success',
        title: 'Success',
        text: 'Password updated successfully',
        confirmButtonColor: '#10b981',
        confirmButtonText: 'OK',
        customClass: {
          popup: 'swal-popup',
          title: 'swal-title',
          confirmButton: 'swal-btn swal-btn--primary'
        }
      })
      setTimeout(() => {
        handleCloseModal()
      }, 500)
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
        'http://localhost:5000/api/course-coordinator/settings/email',
        { email: formData.email, password: formData.password },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setSuccess(response.data.message || 'Email updated successfully')
      await Swal.fire({
        icon: 'success',
        title: 'Success',
        text: 'Email updated successfully',
        confirmButtonColor: '#10b981',
        confirmButtonText: 'OK',
        customClass: {
          popup: 'swal-popup',
          title: 'swal-title',
          confirmButton: 'swal-btn swal-btn--primary'
        }
      })
      await fetchSettings()
      setTimeout(() => {
        handleCloseModal()
      }, 500)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update email')
    }
  }

  const handleRefresh = async () => {
    await Promise.all([fetchUserData(), fetchSettings(), fetchUnreadCount()])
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
        activeItem="/course-coordinator/settings"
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
      activeItem="/course-coordinator/settings"
      headerTitle="BUKSU: Course Coordinator"
      sidebarTitle="Course Coordinator"
      sidebarSubtitle="Alumni Management"
      showProfileButton={false}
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
            <button className="settings-item" onClick={handleUpdateEmailClick}>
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
              <h3>About This Portal</h3>
              <p>
                Manage course-specific alumni, track verification progress, and stay updated with announcements
                from the Alumni Relations Unit. For assistance, please reach out to the system administrator.
              </p>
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

export default CourseCoordinatorSettings


