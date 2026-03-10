import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import DashboardLayout from '../components/DashboardLayout'
import { useToast } from '../context/ToastContext'
import { validateEmail } from '../utils/emailValidator'
import { useAccountChange } from '../hooks/useAccountChange'
import { showLoading, hideLoading } from '../utils/alert'
import './Profile.css'
import '../styles/alerts.css'

const ARUProfile = () => {
  const navigate = useNavigate()
  const toast = useToast()
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [isEditing, setIsEditing] = useState(false)
  const [saveEnabled, setSaveEnabled] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [formData, setFormData] = useState({
    email: '',
    firstName: '',
    lastName: '',
    middleInitial: ''
  })
  const [originalData, setOriginalData] = useState(null)
  const [formErrors, setFormErrors] = useState({})
  const [saveLoading, setSaveLoading] = useState(false)

  // Define fetch functions using useCallback
  const fetchUserData = useCallback(async (skipErrorHandling = false) => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        navigate('/aru/login')
        return
      }

      // Fetch user data
      const userResponse = await axios.get('http://localhost:5000/api/auth/me', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      // Verify user is ARU
      if (userResponse.data.role !== 'aru') {
        navigate('/unauthorized')
        return
      }

      // Fetch ARU profile data
      const profileResponse = await axios.get('http://localhost:5000/api/admin/aru/profile', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      setUser(userResponse.data)
      setProfile(profileResponse.data.profile)

      // Populate form data
      if (profileResponse.data.profile) {
        const profileData = profileResponse.data.profile
        setFormData({
          email: profileData.email || '',
          firstName: profileData.firstName || '',
          lastName: profileData.lastName || '',
          middleInitial: profileData.middleInitial || ''
        })
        setOriginalData({
          email: profileData.email || '',
          firstName: profileData.firstName || '',
          lastName: profileData.lastName || '',
          middleInitial: profileData.middleInitial || ''
        })
      }
    } catch (err) {
      console.error('Error fetching user data:', err)
      // Only handle errors if not called from a successful save operation
      if (!skipErrorHandling) {
        if (err.response?.status === 401) {
          AuthService.logout(navigate)
          return
        } else if (err.response?.data?.message) {
          setError(err.response.data.message)
        } else {
          setError('Failed to load profile data. Please try again.')
        }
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
      setProfile(null)
      setFormData({ email: '', firstName: '', lastName: '', middleInitial: '' })
      setOriginalData(null)
      setIsEditing(false)
      setSaveEnabled(false)
      setUnreadCount(0)
      setError(null)
      setLoading(true)
      showLoading({ title: 'Loading...', text: 'Refreshing profile data' })
      // Refetch data for new account
      fetchUserData()
      fetchUnreadCount()
    },
    () => {
      // User logged out - clear state
      setUser(null)
      setProfile(null)
      setFormData({ email: '', firstName: '', lastName: '', middleInitial: '' })
      setIsEditing(false)
      navigate('/aru/login')
    }
  )

  useEffect(() => {
    if (loading) {
      showLoading({ title: 'Loading...', text: 'Loading profile data' })
    }
    fetchUserData()
    fetchUnreadCount()

    // Poll for unread count every 30 seconds
    const interval = setInterval(() => {
      fetchUnreadCount()
    }, 30000)

    return () => clearInterval(interval)
  }, [fetchUserData, fetchUnreadCount])


  const handleRefresh = async () => {
    await Promise.all([
      fetchUserData(),
      fetchUnreadCount()
    ])
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    let processedValue = value

    // Handle middle initial - uppercase and limit to 1 character
    if (name === 'middleInitial') {
      processedValue = value.toUpperCase().slice(0, 1)
    }

    setFormData(prev => ({
      ...prev,
      [name]: processedValue
    }))

    // Clear error for this field
    if (formErrors[name]) {
      setFormErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors[name]
        return newErrors
      })
    }

    // Enable save button if data has changed
    const updated = { ...formData, [name]: processedValue }
    if (JSON.stringify(updated) !== JSON.stringify(originalData)) {
      setSaveEnabled(true)
    } else {
      setSaveEnabled(false)
    }
  }

  const handleEditToggle = () => {
    if (isEditing) {
      // If cancelling, restore original data
      setFormData(originalData)
      setFormErrors({})
      setError(null)
      setIsEditing(false)
      setSaveEnabled(false)
    } else {
      // If starting to edit, store current data as original
      setOriginalData({ ...formData })
      setIsEditing(true)
      setSaveEnabled(false)
      setError(null)
    }
  }

  const validateForm = () => {
    const errors = {}

    // Required fields validation
    if (!formData.firstName?.trim()) {
      errors.firstName = 'First name is required'
    }
    if (!formData.lastName?.trim()) {
      errors.lastName = 'Last name is required'
    }
    if (!formData.email?.trim()) {
      errors.email = 'Email is required'
    }

    // Email validation
    if (formData.email && formData.email.trim()) {
      const emailValidation = validateEmail(formData.email)
      if (!emailValidation.isValid) {
        errors.email = emailValidation.error
      }
    }

    // Middle initial validation
    if (formData.middleInitial && formData.middleInitial.length > 1) {
      errors.middleInitial = 'Middle initial must be a single character'
    }

    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSave = async () => {
    if (!validateForm()) {
      return
    }

    setSaveLoading(true)
    setSaveSuccess(false)
    setError(null)
    setFormErrors({})

    try {
      const token = localStorage.getItem('token')

      // Normalize email to lowercase before saving
      const normalizedEmail = formData.email ? formData.email.trim().toLowerCase() : formData.email

      const updateData = {
        email: normalizedEmail,
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        middleInitial: formData.middleInitial ? formData.middleInitial.trim().toUpperCase() : ''
      }

      const response = await axios.put('http://localhost:5000/api/admin/aru/profile', updateData, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      // Refresh data without error handling - profile save was successful
      await fetchUserData(true)

      // Ensure error state is cleared for successful saves
      setError(null)
      setIsEditing(false)
      setSaveSuccess(true)
      setSaveEnabled(false)

      toast.show('Profile updated successfully', 'success')

      // Clear success message after 3 seconds
      setTimeout(() => {
        setSaveSuccess(false)
      }, 3000)

    } catch (err) {
      console.error('Error updating profile:', err)

      if (err.response?.data?.message) {
        setError(err.response.data.message)
        toast.show(err.response.data.message, 'error')
      } else if (err.response?.data?.errors) {
        const serverErrors = {}
        err.response.data.errors.forEach(error => {
          serverErrors[error.param] = error.msg
        })
        setFormErrors(serverErrors)
      }
    } finally {
      setSaveLoading(false)
    }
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
      activeItem="/aru/profile"
      headerTitle="BUKSU: ARU"
      sidebarTitle="Alumni Coordination Hub"
      sidebarSubtitle="Administrative Dashboard"
      userEmail={user?.email}
      loading={loading}
    >
      <div className="dashboard-content" style={{ paddingTop: '16px' }}>
        <div className="welcome-section">
          <h2>My Profile</h2>
          <p>Manage your profile information</p>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '12px', padding: '8px 12px', fontSize: '12px' }}>
            {error}
          </div>
        )}

        {saveSuccess && (
          <div className="alert alert-success" style={{ marginBottom: '12px', padding: '8px 12px', fontSize: '12px' }}>
            Profile updated successfully!
          </div>
        )}

        <div className="info-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '13px', fontWeight: '600' }}>Personal Information</h3>
            <button
              onClick={handleEditToggle}
              className="card-button"
              style={{ width: 'auto', minWidth: '80px', padding: '6px 12px', fontSize: '11px' }}
            >
              {isEditing ? 'Cancel' : 'Edit Profile'}
            </button>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); handleSave(); }}>
            <div style={{ display: 'grid', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 1fr', gap: '8px' }}>
                <div>
                  <label htmlFor="firstName" style={{ display: 'block', marginBottom: '4px', fontWeight: '600', fontSize: '11px' }}>
                    First Name <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <input
                    type="text"
                    id="firstName"
                    name="firstName"
                    value={formData.firstName}
                    onChange={handleChange}
                    disabled={!isEditing}
                    style={{
                      width: '100%',
                      padding: '6px 10px',
                      border: `1px solid ${formErrors.firstName ? '#dc2626' : '#ddd'}`,
                      borderRadius: '6px',
                      fontSize: '12px',
                      backgroundColor: isEditing ? '#fff' : '#f5f5f5',
                      cursor: isEditing ? 'text' : 'not-allowed'
                    }}
                    required
                  />
                  {formErrors.firstName && (
                    <div style={{ color: '#dc2626', fontSize: '10px', marginTop: '4px' }}>
                      {formErrors.firstName}
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="middleInitial" style={{ display: 'block', marginBottom: '4px', fontWeight: '600', fontSize: '11px' }}>
                    M.I.
                  </label>
                  <input
                    type="text"
                    id="middleInitial"
                    name="middleInitial"
                    value={formData.middleInitial}
                    onChange={handleChange}
                    disabled={!isEditing}
                    maxLength={1}
                    style={{
                      width: '100%',
                      padding: '6px 10px',
                      border: `1px solid ${formErrors.middleInitial ? '#dc2626' : '#ddd'}`,
                      borderRadius: '6px',
                      fontSize: '12px',
                      textTransform: 'uppercase',
                      backgroundColor: isEditing ? '#fff' : '#f5f5f5',
                      cursor: isEditing ? 'text' : 'not-allowed'
                    }}
                  />
                  {formErrors.middleInitial && (
                    <div style={{ color: '#dc2626', fontSize: '10px', marginTop: '4px' }}>
                      {formErrors.middleInitial}
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="lastName" style={{ display: 'block', marginBottom: '4px', fontWeight: '600', fontSize: '11px' }}>
                    Last Name <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <input
                    type="text"
                    id="lastName"
                    name="lastName"
                    value={formData.lastName}
                    onChange={handleChange}
                    disabled={!isEditing}
                    style={{
                      width: '100%',
                      padding: '6px 10px',
                      border: `1px solid ${formErrors.lastName ? '#dc2626' : '#ddd'}`,
                      borderRadius: '6px',
                      fontSize: '12px',
                      backgroundColor: isEditing ? '#fff' : '#f5f5f5',
                      cursor: isEditing ? 'text' : 'not-allowed'
                    }}
                    required
                  />
                  {formErrors.lastName && (
                    <div style={{ color: '#dc2626', fontSize: '10px', marginTop: '4px' }}>
                      {formErrors.lastName}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="email" style={{ display: 'block', marginBottom: '4px', fontWeight: '600', fontSize: '11px' }}>
                  Email Address <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  disabled={!isEditing}
                  style={{
                    width: '100%',
                    padding: '6px 10px',
                    border: `1px solid ${formErrors.email ? '#dc2626' : '#ddd'}`,
                    borderRadius: '6px',
                    fontSize: '12px',
                    backgroundColor: isEditing ? '#fff' : '#f5f5f5',
                    cursor: isEditing ? 'text' : 'not-allowed'
                  }}
                  required
                />
                {formErrors.email && (
                  <div style={{ color: '#dc2626', fontSize: '10px', marginTop: '4px' }}>
                    {formErrors.email}
                  </div>
                )}
              </div>

              {profile && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '8px', paddingTop: '12px', borderTop: '1px solid #e9ecef' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '4px', fontWeight: '600', color: '#666', fontSize: '11px' }}>
                      Account Created
                    </label>
                    <div style={{ color: '#666', fontSize: '12px' }}>
                      {profile.createdAt ? new Date(profile.createdAt).toLocaleDateString() : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '4px', fontWeight: '600', color: '#666', fontSize: '11px' }}>
                      Last Login
                    </label>
                    <div style={{ color: '#666', fontSize: '12px' }}>
                      {profile.lastLoginAt ? new Date(profile.lastLoginAt).toLocaleDateString() : 'Never'}
                    </div>
                  </div>
                </div>
              )}

              {isEditing && (
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '12px' }}>
                  <button
                    type="button"
                    onClick={handleEditToggle}
                    style={{
                      padding: '6px 16px',
                      background: '#6c757d',
                      color: 'white',
                      border: 'none',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontSize: '11px'
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!saveEnabled || saveLoading}
                    className="card-button"
                    style={{ width: 'auto', minWidth: '80px', padding: '6px 12px', fontSize: '11px' }}
                  >
                    {saveLoading ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              )}
            </div>
          </form>
        </div>
      </div>
    </DashboardLayout>
  )
}

export default ARUProfile

