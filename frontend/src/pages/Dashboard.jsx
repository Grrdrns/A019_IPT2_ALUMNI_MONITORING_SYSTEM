import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import socketService from '../services/socketService'
import DashboardLayout from '../components/DashboardLayout'
import ConfirmDialog from '../components/ConfirmDialog'
import { useAccountChange } from '../hooks/useAccountChange'
import { showLoading, hideLoading } from '../utils/alert'
import './Dashboard.css'
import '../styles/alerts.css'

const defaultMissingFields = {
  generalInfo: [],
  educationalInfo: [],
  professionalInfo: [],
  contactPreferences: [],
  tracerInfo: []
}

const sectionLabels = {
  generalInfo: 'Personal Information',
  educationalInfo: 'Academic History',
  professionalInfo: 'Career Information',
  contactPreferences: 'Communication Preferences',
  tracerInfo: 'Alumni Tracer'
}

const Dashboard = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [user, setUser] = useState(null)
  const [progress, setProgress] = useState({
    overall: 0,
    generalInfo: 0,
    educationalInfo: 0,
    professionalInfo: 0,
    contactPreferences: 0,
    tracerInfo: 0
  })
  const [missingFields, setMissingFields] = useState(defaultMissingFields)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [logoutConfirm, setLogoutConfirm] = useState(false)

  // Define fetch functions using useCallback
  const fetchUserData = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')

      if (!token) {
        navigate('/')
        return
      }

      const response = await axios.get('http://localhost:5000/api/alumni/dashboard', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      console.log('API Response:', response.data)
      setUser(response.data.user)
      setProgress(response.data.progress || {
        overall: 0,
        generalInfo: 0,
        educationalInfo: 0,
        professionalInfo: 0,
        contactPreferences: 0
      })
      setMissingFields(response.data.missingFields || defaultMissingFields)
    } catch (err) {
      console.error('Error fetching user data:', err)

      // Handle specific error cases
      if (err.response?.status === 401) {
        // Unauthorized - token expired or invalid
        AuthService.logout(navigate)
        return
      } else if (err.response?.status === 404) {
        setError('Profile not found. Please complete your profile setup.')
      } else if (err.response?.data?.message) {
        setError(err.response.data.message)
      } else {
        setError('Failed to load dashboard data. Please try again.')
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
      setUser(null)
      setProgress({ overall: 0, generalInfo: 0, educationalInfo: 0, professionalInfo: 0, contactPreferences: 0 })
      setMissingFields(defaultMissingFields)
      setUnreadCount(0)
      setError(null)
      setLoading(true)
      showLoading({ title: 'Loading...', text: 'Refreshing dashboard data' })
      // Refetch data for new account
      fetchUserData()
      fetchUnreadCount()
    },
    () => {
      // User logged out - clear state
      setUser(null)
      setProgress({ overall: 0, generalInfo: 0, educationalInfo: 0, professionalInfo: 0, contactPreferences: 0 })
      setMissingFields(defaultMissingFields)
      setUnreadCount(0)
      navigate('/login')
    }
  )

  useEffect(() => {
    if (loading) {
      showLoading({ title: 'Loading...', text: 'Loading dashboard data' })
    }
    fetchUserData()
    fetchUnreadCount()

    // Connect to Socket.io for real-time unread count updates
    socketService.connect()

    // Listen for unread count updates
    const handleUnreadCountUpdate = (data) => {
      setUnreadCount(data.unreadCount || 0)
    }

    // Register Socket.io event listener
    socketService.on('unreadCountUpdate', handleUnreadCountUpdate)

    // Fallback: Poll for unread count every 60 seconds as backup
    const interval = setInterval(() => {
      fetchUnreadCount()
    }, 60000)

    return () => {
      // Cleanup: Remove Socket.io listener
      socketService.off('unreadCountUpdate', handleUnreadCountUpdate)
      clearInterval(interval)
    }
  }, [fetchUserData, fetchUnreadCount])

  // Refresh data when navigating back to dashboard (e.g., from profile page)
  useEffect(() => {
    if (location.pathname === '/alumni/dashboard' || location.pathname === '/dashboard') {
      // Check if profile or tracer was updated and refresh if needed
      const profileUpdated = localStorage.getItem('profileUpdated')
      const tracerUpdated = localStorage.getItem('tracerUpdated')
      if (profileUpdated || tracerUpdated) {
        if (profileUpdated) localStorage.removeItem('profileUpdated')
        if (tracerUpdated) localStorage.removeItem('tracerUpdated')
        fetchUserData()
      } else {
        fetchUserData()
      }
    }
  }, [location.pathname, fetchUserData])

  const handleLogout = () => {
    setLogoutConfirm(true)
  }

  const confirmLogout = () => {
    setLogoutConfirm(false)
    AuthService.logout(navigate)
  }

  const handleProfileClick = () => {
    navigate('/alumni/profile')
  }

  const handleSettingsClick = () => {
    navigate('/alumni/settings')
  }

  const handleNotificationsClick = () => {
    navigate('/alumni/notifications')
  }

  // Alumni Sidebar Menu Items
  const sidebarItems = [
    {
      icon: '📊',
      label: 'Dashboard',
      path: '/alumni/dashboard'
    },
    {
      icon: '👤',
      label: 'Profile',
      path: '/alumni/profile',
      onClick: handleProfileClick
    },
    {
      icon: '📋',
      label: 'Alumni Tracer',
      path: '/alumni/tracer',
      onClick: () => navigate('/alumni/tracer')
    },
    {
      icon: '🔔',
      label: 'Notifications',
      path: '/alumni/notifications',
      badge: unreadCount,
      onClick: handleNotificationsClick
    },
    {
      icon: '⚙️',
      label: 'Settings',
      path: '/alumni/settings',
      onClick: handleSettingsClick
    }
  ]


  const getProgressColor = (percentage) => {
    if (percentage >= 80) return '#4CAF50' // Green
    if (percentage >= 60) return '#FF9800' // Orange
    return '#F44336' // Red
  }

  const getProgressStatus = (percentage) => {
    if (percentage === 100) return 'Completed!'
    if (percentage >= 80) return 'Almost Complete - Few details needed'
    if (percentage >= 60) return 'In Progress - More information needed'
    if (percentage >= 40) return 'Getting Started - Complete your profile'
    return 'Incomplete - Start building your alumni profile'
  }

  const getProgressMessage = (section, percentage) => {
    if (percentage === 100) return 'All information collected!'

    const messages = {
      generalInfo: {
        0: 'Add your personal details to start',
        20: 'Complete your basic information',
        40: 'Add your contact information',
        60: 'Include your address details',
        80: 'Almost complete - just a few details left'
      },
      educationalInfo: {
        0: 'Add your academic history',
        20: 'Include your degree information',
        40: 'Add graduation year and major',
        60: 'Include GPA and achievements',
        80: 'Almost complete - add achievements'
      },
      professionalInfo: {
        0: 'Add your career information',
        20: 'Include your current job',
        40: 'Add employment details',
        60: 'Include skills and experience',
        80: 'Almost complete - add more details'
      },
      contactPreferences: {
        0: 'Set your communication preferences',
        25: 'Choose notification settings',
        50: 'Configure job opportunities',
        75: 'Set event preferences',
        100: 'All preferences configured'
      },
      tracerInfo: {
        0: 'Start filling out your alumni tracer information',
        12: 'Add your first job information',
        25: 'Include curriculum improvement feedback',
        37: 'Add current employment details',
        50: 'Include voluntary work and trainings',
        62: 'Add licensure and educational background',
        75: 'Almost complete - finish remaining sections',
        100: 'All tracer information completed!'
      }
    }

    const sectionMessages = messages[section] || {}
    const closestKey = Object.keys(sectionMessages)
      .map(Number)
      .filter(key => key <= percentage)
      .sort((a, b) => b - a)[0]

    return sectionMessages[closestKey] || 'Complete this section'
  }

  const renderMissingFields = (sectionKey) => {
    const items = missingFields?.[sectionKey] || []
    if (!Array.isArray(items) || items.length === 0) {
      return null
    }

    return (
      <div className="missing-fields">
        <div className="missing-fields-title">Still needed</div>
        <ul>
          {items.map(item => (
            <li key={`${sectionKey}-${item}`}>{item}</li>
          ))}
        </ul>
      </div>
    )
  }

  const hasMissingFields = Object.values(missingFields || {}).some(items => Array.isArray(items) && items.length > 0)
  const missingSummaryEntries = Object.entries(missingFields || {}).flatMap(([sectionKey, items]) => {
    if (!Array.isArray(items) || items.length === 0) return []
    return items.map(item => `${sectionLabels[sectionKey] || sectionKey}: ${item}`)
  })

  const overallDescription = progress?.overall === 100
    ? '🎉 Congratulations! Your alumni profile is verified!'
    : hasMissingFields
      ? 'Complete the remaining items listed below to reach 100%.'
      : 'Complete your profile to help us maintain accurate alumni records and stay connected.'


  if (error) {
    return (
      <DashboardLayout
        sidebarItems={sidebarItems}
        activeItem="/alumni/dashboard"
      >
        <div className="dashboard-content">
          <div className="error-container">
            <div className="error">{error}</div>
            <div className="error-actions">
              <button className="cta-button" onClick={handleProfileClick}>
                Complete Profile Setup
              </button>
              <button className="secondary-button" onClick={fetchUserData}>
                Try Again
              </button>
            </div>
          </div>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <>
      <DashboardLayout
        sidebarItems={sidebarItems}
        activeItem="/alumni/dashboard"
        loading={loading}
      >
        <div className="dashboard-content">
          {/* Overall Progress Card */}
          <div className="progress-card">
            <h3>Alumni Profile Archive Progress</h3>
            <div className="progress-overview">
              <div className="progress-percentage">{progress?.overall || 0}% Complete</div>
              <div className="progress-bar-container">
                <div
                  className="progress-bar"
                  style={{
                    width: `${progress?.overall || 0}%`,
                    backgroundColor: getProgressColor(progress?.overall || 0)
                  }}
                ></div>
              </div>
              <div className="progress-status">{getProgressStatus(progress?.overall || 0)}</div>
              <div className="progress-description">{overallDescription}</div>
              {hasMissingFields && (
                <div className="missing-fields missing-fields--overall">
                  <div className="missing-fields-title">Information needed for 100%</div>
                  <ul>
                    {missingSummaryEntries.map(entry => (
                      <li key={entry}>{entry}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Detailed Progress Card */}
          <div className="progress-summary-card">
            <h3>Information Collection Progress</h3>
            <div className="progress-sections">
              <div className="progress-section">
                <div className="section-header">
                  <span className="section-title">Personal Information</span>
                  <span className="section-percentage">{progress?.generalInfo || 0}%</span>
                </div>
                <div className="section-status">{getProgressStatus(progress?.generalInfo || 0)}</div>
                <div className="section-message">{getProgressMessage('generalInfo', progress?.generalInfo || 0)}</div>
                <div className="progress-bar-container">
                  <div
                    className="progress-bar"
                    style={{
                      width: `${progress?.generalInfo || 0}%`,
                      backgroundColor: getProgressColor(progress?.generalInfo || 0)
                    }}
                  ></div>
                </div>
                {renderMissingFields('generalInfo')}
              </div>

              <div className="progress-section">
                <div className="section-header">
                  <span className="section-title">Academic History</span>
                  <span className="section-percentage">{progress?.educationalInfo || 0}%</span>
                </div>
                <div className="section-status">{getProgressStatus(progress?.educationalInfo || 0)}</div>
                <div className="section-message">{getProgressMessage('educationalInfo', progress?.educationalInfo || 0)}</div>
                <div className="progress-bar-container">
                  <div
                    className="progress-bar"
                    style={{
                      width: `${progress?.educationalInfo || 0}%`,
                      backgroundColor: getProgressColor(progress?.educationalInfo || 0)
                    }}
                  ></div>
                </div>
                {renderMissingFields('educationalInfo')}
              </div>

              <div className="progress-section">
                <div className="section-header">
                  <span className="section-title">Career Information</span>
                  <span className="section-percentage">{progress?.professionalInfo || 0}%</span>
                </div>
                <div className="section-status">{getProgressStatus(progress?.professionalInfo || 0)}</div>
                <div className="section-message">{getProgressMessage('professionalInfo', progress?.professionalInfo || 0)}</div>
                <div className="progress-bar-container">
                  <div
                    className="progress-bar"
                    style={{
                      width: `${progress?.professionalInfo || 0}%`,
                      backgroundColor: getProgressColor(progress?.professionalInfo || 0)
                    }}
                  ></div>
                </div>
                {renderMissingFields('professionalInfo')}
              </div>

              <div className="progress-section">
                <div className="section-header">
                  <span className="section-title">Communication Preferences</span>
                  <span className="section-percentage">{progress?.contactPreferences || 0}%</span>
                </div>
                <div className="section-status">{getProgressStatus(progress?.contactPreferences || 0)}</div>
                <div className="section-message">{getProgressMessage('contactPreferences', progress?.contactPreferences || 0)}</div>
                <div className="progress-bar-container">
                  <div
                    className="progress-bar"
                    style={{
                      width: `${progress?.contactPreferences || 0}%`,
                      backgroundColor: getProgressColor(progress?.contactPreferences || 0)
                    }}
                  ></div>
                </div>
                {renderMissingFields('contactPreferences')}
              </div>
            </div>
          </div>

          {/* Call to Action Card */}
          {progress?.overall < 100 && (
            <div className="cta-card">
              <h3>Complete Your Alumni Profile</h3>
              <p>Help us maintain accurate alumni records and stay connected with the BUKSU community.</p>
              <button className="cta-button" onClick={handleProfileClick}>
                Update Profile Information
              </button>
            </div>
          )}
        </div>
      </DashboardLayout>

      {/* Confirm Dialog */}
      <ConfirmDialog
        isOpen={logoutConfirm}
        title="Confirm Logout"
        message="Are you sure you want to log out?"
        confirmText="Logout"
        cancelText="Cancel"
        type="warning"
        onConfirm={confirmLogout}
        onCancel={() => setLogoutConfirm(false)}
      />
    </>
  )
}

export default Dashboard

