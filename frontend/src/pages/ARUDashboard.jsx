import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import socketService from '../services/socketService'
import DashboardLayout from '../components/DashboardLayout'
import { useToast } from '../context/ToastContext'
import ActivityTrendChart from '../components/charts/ActivityTrendChart'
import ActivityBreakdownChart from '../components/charts/ActivityBreakdownChart'
import TopActiveUsersChart from '../components/charts/TopActiveUsersChart'
import { useAccountChange } from '../hooks/useAccountChange'
import { showLoading, hideLoading } from '../utils/alert'
import './Dashboard.css'
import '../styles/alerts.css'

const ARUDashboard = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [statistics, setStatistics] = useState({
    total: 0,
    verified: 0,
    pending: 0
  })
  const [analytics, setAnalytics] = useState(null)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const [analyticsPeriod, setAnalyticsPeriod] = useState('30')

  // Define fetch functions using useCallback
  const fetchUserData = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')

      if (!token) {
        navigate('/login')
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
      } else {
        const errorMessage = 'Failed to load dashboard data'
        setError(errorMessage)
        toast.error(errorMessage)
      }
    } finally {
      setLoading(false)
      hideLoading()
    }
  }, [navigate, toast])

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

  const fetchStatistics = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) return

      const response = await axios.get('http://localhost:5000/api/admin/alumni-statistics', {
        headers: { Authorization: `Bearer ${token}` }
      })
      const { total = 0, verified = 0, pending = 0 } = response.data || {}
      setStatistics({ total, verified, pending })
    } catch (err) {
      console.error('Error fetching statistics:', err)
      if (err.response?.status === 401 || err.response?.status === 403) {
        // Don't show error toast for auth errors, just log
        console.error('Authentication error fetching statistics')
      } else {
        toast.error('Failed to load alumni statistics')
      }
    }
  }, [toast])

  const fetchAnalytics = useCallback(async () => {
    try {
      setAnalyticsLoading(true)
      showLoading({ title: 'Loading...', text: 'Loading analytics data' })
      const token = localStorage.getItem('token')
      if (!token) return

      const response = await axios.get('http://localhost:5000/api/admin/analytics', {
        headers: { Authorization: `Bearer ${token}` },
        params: { period: analyticsPeriod }
      })
      setAnalytics(response.data)
    } catch (err) {
      console.error('Error fetching analytics:', err)
      if (err.response?.status !== 401 && err.response?.status !== 403) {
        toast.error('Failed to load analytics data')
      }
    } finally {
      setAnalyticsLoading(false)
      hideLoading()
    }
  }, [analyticsPeriod, toast])

  // Detect account changes and refresh data
  useAccountChange(
    ({ userId, user: newUser }) => {
      // Account changed - clear all state and refetch data
      setUser(null)
      setStatistics({ total: 0, verified: 0, pending: 0 })
      setAnalytics(null)
      setUnreadCount(0)
      setError(null)
      setLoading(true)
      showLoading({ title: 'Loading...', text: 'Refreshing dashboard data' })
      // Refetch data for new account
      fetchUserData()
      fetchUnreadCount()
      fetchStatistics()
      fetchAnalytics()
    },
    () => {
      // User logged out - clear state
      setUser(null)
      setStatistics({ total: 0, verified: 0, pending: 0 })
      setAnalytics(null)
      navigate('/login')
    }
  )

  useEffect(() => {
    if (loading) {
      showLoading({ title: 'Loading...', text: 'Loading dashboard data' })
    }
    fetchUserData()
    fetchUnreadCount()
    fetchStatistics()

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

    // Poll for statistics every 60 seconds
    const statsInterval = setInterval(() => {
      fetchStatistics()
    }, 60000)

    return () => {
      // Cleanup: Remove Socket.io listener
      socketService.off('unreadCountUpdate', handleUnreadCountUpdate)
      clearInterval(interval)
      clearInterval(statsInterval)
    }
  }, [fetchUserData, fetchUnreadCount, fetchStatistics])

  useEffect(() => {
    fetchAnalytics()

    // Poll for analytics every 5 minutes
    const analyticsInterval = setInterval(() => {
      fetchAnalytics()
    }, 300000)

    return () => {
      clearInterval(analyticsInterval)
    }
  }, [fetchAnalytics])

  // Handle navigation messages from location.state
  useEffect(() => {
    if (location.state?.message) {
      toast.success(location.state.message)
      // Clear the location state to prevent showing again on refresh
      navigate(location.pathname, { replace: true, state: {} })
    }
  }, [location.state?.message, toast, navigate, location.pathname])


  const handleRefresh = async () => {
    await Promise.all([
      fetchUserData(),
      fetchStatistics(),
      fetchUnreadCount(),
      fetchAnalytics()
    ])
  }

  const handlePeriodChange = (period) => {
    setAnalyticsPeriod(period)
  }

  const handleExportStatisticsPDF = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        toast.error('Authentication required')
        return
      }

      const params = new URLSearchParams({
        period: analyticsPeriod
      })

      const response = await axios.get(
        `http://localhost:5000/api/admin/dashboard-statistics/pdf?${params.toString()}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          responseType: 'blob'
        }
      )

      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `dashboard-statistics-${Date.now()}.pdf`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)

      toast.success('Statistics report exported successfully')
    } catch (error) {
      console.error('Error exporting statistics PDF:', error)
      if (error.response?.data?.message) {
        toast.error(error.response.data.message)
      } else {
        toast.error('Failed to export statistics report')
      }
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


  if (error) {
    return (
      <DashboardLayout
        sidebarItems={sidebarItems}
        activeItem="/aru/dashboard"
        // cspell:ignore BUKSU
        headerTitle="BUKSU: ARU"
        sidebarTitle="Alumni Coordination Hub"
        sidebarSubtitle="Administrative Dashboard"
        userEmail={user?.email}
      >
        <div className="dashboard-content">
          <div className="alert alert-error">{error}</div>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout
      sidebarItems={sidebarItems}
      activeItem="/aru/dashboard"
      // cspell:ignore BUKSU
      headerTitle="BUKSU: ARU"
      sidebarTitle="Alumni Coordination Hub"
      sidebarSubtitle="Administrative Dashboard"
      showProfileButton={true}
      userEmail={user?.email}
      loading={loading}
    >
      <div className="dashboard-content">
        <div className="welcome-section" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h2>Welcome to Alumni Relation Unit Dashboard</h2>
            <p>Manage alumni relations and administrative tasks from here.</p>
          </div>
        </div>

        {/* Combined Statistics Section - All statistics in one card */}
        <div className="dashboard-cards">
          <div className="dashboard-card" style={{ width: '100%' }}>
            <h2 style={{ marginBottom: '30px', textAlign: 'center', color: '#1a365d' }}>System Overview</h2>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '30px',
              marginTop: '20px'
            }}>
              {/* Alumni Statistics */}
              <div style={{ textAlign: 'center' }}>
                <div className="card-icon">👥</div>
                <h3 style={{ fontSize: '18px', margin: '10px 0' }}>Total Alumni</h3>
                <p className="stat-number">{statistics.total}</p>
                <p style={{ fontSize: '13px', color: '#666' }}>All alumni in the system</p>
              </div>

              <div style={{ textAlign: 'center' }}>
                <div className="card-icon">✅</div>
                <h3 style={{ fontSize: '18px', margin: '10px 0' }}>Verified Alumni</h3>
                <p className="stat-number">{statistics.verified}</p>
                <p style={{ fontSize: '13px', color: '#666' }}>Profile complete and active</p>
              </div>

              <div style={{ textAlign: 'center' }}>
                <div className="card-icon">⏳</div>
                <h3 style={{ fontSize: '18px', margin: '10px 0' }}>Pending Approval</h3>
                <p className="stat-number">{statistics.pending}</p>
                <p style={{ fontSize: '13px', color: '#666' }}>Awaiting profile completion</p>
              </div>

              {/* Database Statistics - Course Coordinators and Courses only */}
              {analytics && analytics.databaseStats && (
                <>
                  <div style={{ textAlign: 'center' }}>
                    <div className="card-icon">👨‍🏫</div>
                    <h3 style={{ fontSize: '18px', margin: '10px 0' }}>Course Coordinators</h3>
                    <p className="stat-number">{analytics.databaseStats.courseCoordinators.total}</p>
                    <p style={{ fontSize: '13px', color: '#666' }}>
                      Total ({analytics.databaseStats.courseCoordinators.active} active)
                    </p>
                  </div>

                  <div style={{ textAlign: 'center' }}>
                    <div className="card-icon">📚</div>
                    <h3 style={{ fontSize: '18px', margin: '10px 0' }}>Total Courses</h3>
                    <p className="stat-number">{analytics.databaseStats.courses.total}</p>
                    <p style={{ fontSize: '13px', color: '#666' }}>Courses in the system</p>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Analytics Section */}
        <div className="analytics-section">
          <div className="section-header">
            <h2>Analytics & Engagement</h2>
            <div className="period-selector">
              <button
                className={analyticsPeriod === '7' ? 'active' : ''}
                onClick={() => handlePeriodChange('7')}
              >
                7 Days
              </button>
              <button
                className={analyticsPeriod === '30' ? 'active' : ''}
                onClick={() => handlePeriodChange('30')}
              >
                30 Days
              </button>
              <button
                className={analyticsPeriod === '90' ? 'active' : ''}
                onClick={() => handlePeriodChange('90')}
              >
                90 Days
              </button>
            </div>
          </div>

          {analytics ? (
            <>
              <div className="analytics-summary-card">
                <div className="summary-card-header">
                  <h3>Activity Summary ({analytics.period} days)</h3>
                </div>
                <div className="summary-card-content">
                  <div className="summary-metric">
                    <div className="summary-metric-label">Active Users</div>
                    <div className="summary-metric-value">
                      {analytics.metrics.uniqueActiveUsers.toLocaleString()}
                    </div>
                  </div>
                  <div className="summary-metric">
                    <div className="summary-metric-label">New Sign-ups</div>
                    <div className="summary-metric-value">
                      {(() => {
                        // Extract property to avoid spell checker warning
                        // cspell:ignore Signups
                        const propName = 'recent' + 'Signups';
                        const newSignUps = analytics.metrics[propName] || 0;
                        return newSignUps.toLocaleString();
                      })()}
                    </div>
                  </div>
                  <div className="summary-metric">
                    <div className="summary-metric-label">Profile Updates</div>
                    <div className="summary-metric-value">
                      {analytics.metrics.profileUpdates.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>

              {/* Charts Section */}
              <div className="charts-grid">
                {/* Activity Trend Chart */}
                {analytics.dailyActivity && analytics.dailyActivity.length > 0 && (
                  <div className="chart-wrapper">
                    <ActivityTrendChart
                      data={analytics.dailyActivity}
                      period={analytics.period}
                    />
                  </div>
                )}

                {/* Activity Breakdown Chart */}
                {analytics.activityStats && analytics.activityStats.length > 0 && (
                  <div className="chart-wrapper">
                    <ActivityBreakdownChart data={analytics.activityStats} />
                  </div>
                )}

                {/* Top Active Users Chart */}
                {analytics.topActiveUsers && analytics.topActiveUsers.length > 0 && (
                  <div className="chart-wrapper">
                    <TopActiveUsersChart data={analytics.topActiveUsers} />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="alert alert-info">Analytics data not available</div>
          )}
        </div>


        <div className="quick-info">
          <div className="info-card">
            <h4>Account Information</h4>
            <p><strong>Email:</strong> {user?.email}</p>
            <p><strong>Role:</strong> ARU (Alumni Relation Unit)</p>
            <p><strong>Status:</strong> Active</p>
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}

export default ARUDashboard

