import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import DashboardLayout from '../components/DashboardLayout'
import { useToast } from '../context/ToastContext'
import { validateEmail } from '../utils/emailValidator'
import { useAccountChange } from '../hooks/useAccountChange'
import { showLoading, hideLoading, showAlert } from '../utils/alert'
import './Profile.css'
import '../styles/alerts.css'

const CourseCoordinatorProfile = () => {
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
  }, [])

  const fetchUserData = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        navigate('/login')
        return
      }

      // Fetch user data
      const userResponse = await axios.get('http://localhost:5000/api/auth/me', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      // Verify user is course coordinator
      if (userResponse.data.role !== 'course-coordinator') {
        navigate('/unauthorized')
        return
      }

      // Fetch course coordinator profile data
      const profileResponse = await axios.get('http://localhost:5000/api/course-coordinator/profile', {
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
      }
    } catch (err) {
      console.error('Error fetching user data:', err)
      if (err.response?.status === 401) {
        AuthService.logout(navigate)
        return
      } else if (err.response?.data?.message) {
        setError(err.response.data.message)
      } else {
        setError('Failed to load profile data. Please try again.')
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

      // Note: Course coordinators might not have notifications endpoint yet
      // This will fail silently if the endpoint doesn't exist
      try {
        const response = await axios.get('http://localhost:5000/api/course-coordinator/notifications/unread-count', {
          headers: { Authorization: `Bearer ${token}` }
        })
        setUnreadCount(response.data.unreadCount || 0)
      } catch (err) {
        // Silently fail if notifications endpoint doesn't exist
        console.log('Notifications endpoint not available for course coordinators')
      }
    } catch (err) {
      console.error('Error fetching unread count:', err)
    }
  }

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
      setIsEditing(false)
      setSaveEnabled(false)
    } else {
      // If starting to edit, store current data as original
      setOriginalData({ ...formData })
      setIsEditing(true)
      setSaveEnabled(false)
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

      const response = await axios.put('http://localhost:5000/api/course-coordinator/profile', updateData, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      // Refresh data and sync originalData so Save button disables correctly
      await fetchUserData()
      setOriginalData({
        email: updateData.email,
        firstName: updateData.firstName,
        lastName: updateData.lastName,
        middleInitial: updateData.middleInitial
      })

      setIsEditing(false)
      setSaveSuccess(true)
      setSaveEnabled(false)

      // SweetAlert2 success dialog
      await showAlert({
        icon: 'success',
        title: 'Profile Updated',
        text: 'Your course coordinator profile was updated successfully.',
        tone: 'primary'
      })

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
      } else {
        setError('Failed to update profile. Please try again.')
        toast.show('Failed to update profile. Please try again.', 'error')
      }
    } finally {
      setSaveLoading(false)
    }
  }

  // Course Coordinator Sidebar Menu Items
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
      path: '/course-coordinator/notifications'
    },
    {
      icon: '⚙️',
      label: 'Settings',
      path: '/course-coordinator/settings'
    }
  ]


  return (
    <DashboardLayout
      sidebarItems={sidebarItems}
      activeItem="/course-coordinator/profile"
      headerTitle="BUKSU: Course Coordinator"
      sidebarTitle="Course Coordinator"
      sidebarSubtitle="Alumni Management"
      userEmail={user?.email}
      loading={loading}
    >
      <div className="dashboard-content">
        <div className="welcome-section">
          <h2>My Profile</h2>
          <p>Manage your profile information</p>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '8px' }}>
            {error}
          </div>
        )}

        {saveSuccess && (
          <div className="alert alert-success" style={{ marginBottom: '8px' }}>
            Profile updated successfully!
          </div>
        )}

        <div className="info-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <h3 style={{ margin: 0 }}>Personal Information</h3>
            <button
              onClick={handleEditToggle}
              className="card-button"
              style={{ width: 'auto', minWidth: '80px', padding: '6px 16px', fontSize: '12px' }}
            >
              {isEditing ? 'Cancel' : 'Edit Profile'}
            </button>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); handleSave(); }}>
            <div style={{ display: 'grid', gap: '10px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 60px 1fr', gap: '8px' }}>
                <div>
                  <label htmlFor="firstName" style={{ display: 'block', marginBottom: '4px', fontWeight: '500', fontSize: '11px' }}>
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
                    <div style={{ color: '#dc2626', fontSize: '10px', marginTop: '2px' }}>
                      {formErrors.firstName}
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="middleInitial" style={{ display: 'block', marginBottom: '4px', fontWeight: '500', fontSize: '11px' }}>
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
                    <div style={{ color: '#dc2626', fontSize: '10px', marginTop: '2px' }}>
                      {formErrors.middleInitial}
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="lastName" style={{ display: 'block', marginBottom: '4px', fontWeight: '500', fontSize: '11px' }}>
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
                    <div style={{ color: '#dc2626', fontSize: '10px', marginTop: '2px' }}>
                      {formErrors.lastName}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="email" style={{ display: 'block', marginBottom: '4px', fontWeight: '500', fontSize: '11px' }}>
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
                  <div style={{ color: '#dc2626', fontSize: '10px', marginTop: '2px' }}>
                    {formErrors.email}
                  </div>
                )}
              </div>

              {profile && (
                <>
                  {profile.course && (
                    <div style={{ marginTop: '8px', paddingTop: '12px', borderTop: '1px solid #e9ecef' }}>
                      <label style={{ display: 'block', marginBottom: '6px', fontWeight: '500', color: '#666', fontSize: '11px' }}>
                        Assigned Course
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                        <div>
                          <label style={{ display: 'block', marginBottom: '2px', fontSize: '10px', color: '#666' }}>
                            Course Name
                          </label>
                          <div style={{ color: '#333', fontSize: '12px', fontWeight: '500' }}>
                            {profile.course.courseName}
                          </div>
                        </div>
                        <div>
                          <label style={{ display: 'block', marginBottom: '2px', fontSize: '10px', color: '#666' }}>
                            College
                          </label>
                          <div style={{ color: '#333', fontSize: '12px' }}>
                            {profile.course.collegeName}
                          </div>
                        </div>
                        <div>
                          <label style={{ display: 'block', marginBottom: '2px', fontSize: '10px', color: '#666' }}>
                            Level
                          </label>
                          <div style={{ color: '#333', fontSize: '12px' }}>
                            {profile.course.level}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '8px', paddingTop: '12px', borderTop: '1px solid #e9ecef' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '4px', fontWeight: '500', color: '#666', fontSize: '11px' }}>
                        Account Created
                      </label>
                      <div style={{ color: '#666', fontSize: '12px' }}>
                        {profile.createdAt ? new Date(profile.createdAt).toLocaleDateString() : 'N/A'}
                      </div>
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '4px', fontWeight: '500', color: '#666', fontSize: '11px' }}>
                        Last Login
                      </label>
                      <div style={{ color: '#666', fontSize: '12px' }}>
                        {profile.lastLoginAt ? new Date(profile.lastLoginAt).toLocaleDateString() : 'Never'}
                      </div>
                    </div>
                  </div>
                </>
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
                      fontSize: '12px'
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!saveEnabled || saveLoading}
                    className="card-button"
                    style={{ width: 'auto', minWidth: '80px', padding: '6px 16px', fontSize: '12px' }}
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

export default CourseCoordinatorProfile

