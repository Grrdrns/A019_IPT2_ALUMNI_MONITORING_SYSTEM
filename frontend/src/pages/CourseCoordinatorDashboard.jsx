import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import DashboardLayout from '../components/DashboardLayout'
import Swal from 'sweetalert2'
import { useAccountChange } from '../hooks/useAccountChange'
import { showLoading, hideLoading } from '../utils/alert'
// Using inline components for now - can be refactored to use reusable components later
import './Dashboard.css'
import '../styles/alerts.css'

const CourseCoordinatorDashboard = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statistics, setStatistics] = useState({
    total: 0,
    verified: 0,
    blocked: 0,
    pending: 0
  })
  const [course, setCourse] = useState(null)
  const [courses, setCourses] = useState([])
  const [selectedCourseFilter, setSelectedCourseFilter] = useState('all')

  // Define fetch functions using useCallback so they can be used in hooks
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

      // Access Control: Verify user is course coordinator
      if (response.data.role !== 'course-coordinator') {
        navigate('/unauthorized')
        return
      }

      // Access Control: Verify coordinator has a course assigned
      if (!response.data.course) {
        setError('Access denied. No course assigned to your account. Please contact the administrator.')
        await Swal.fire({
          icon: 'error',
          title: 'Access Denied',
          text: 'No course assigned to your account',
          confirmButtonColor: '#ef4444',
          confirmButtonText: 'OK',
          customClass: {
            popup: 'swal-popup',
            title: 'swal-title',
            confirmButton: 'swal-btn swal-btn--danger'
          }
        })
        return
      }

      setUser(response.data)
      // Determine assigned courses (use courses array if exists, otherwise fall back to course)
      const assignedCourses = response.data.courses && response.data.courses.length > 0
        ? response.data.courses
        : response.data.course ? [response.data.course] : []
      setCourses(assignedCourses)
      setCourse(assignedCourses[0] || response.data.course)
    } catch (err) {
      console.error('Error fetching user data:', err)
      if (err.response?.status === 401) {
        AuthService.logout(navigate)
      } else {
        const errorMessage = 'Failed to load dashboard data'
        setError(errorMessage)
        await Swal.fire({
          icon: 'error',
          title: 'Error',
          text: errorMessage,
          confirmButtonColor: '#ef4444',
          confirmButtonText: 'OK',
          customClass: {
            popup: 'swal-popup',
            title: 'swal-title',
            confirmButton: 'swal-btn swal-btn--danger'
          }
        })
      }
    } finally {
      setLoading(false)
      hideLoading()
    }
  }, [navigate])

  const fetchDashboardData = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) return

      // Pass courseId filter if not "all"
      const params = selectedCourseFilter && selectedCourseFilter !== 'all'
        ? { courseId: selectedCourseFilter }
        : { courseId: 'all' }

      const response = await axios.get('http://localhost:5000/api/course-coordinator/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
        params
      })

      setStatistics(response.data.statistics)
      // Update courses from response
      if (response.data.courses && response.data.courses.length > 0) {
        setCourses(response.data.courses)
        // If filtering by specific course, set that course; otherwise use first course
        if (selectedCourseFilter && selectedCourseFilter !== 'all') {
          const filteredCourse = response.data.courses.find(c => c.id === selectedCourseFilter)
          setCourse(filteredCourse || response.data.courses[0])
        } else {
          setCourse(response.data.courses[0])
        }
      } else if (response.data.course) {
        setCourse(response.data.course)
        setCourses([response.data.course])
      }
    } catch (err) {
      console.error('Error fetching dashboard data:', err)
      if (err.response?.status === 401) {
        AuthService.logout(navigate)
        await Swal.fire({
          icon: 'error',
          title: 'Session Expired',
          text: 'Please login again',
          confirmButtonColor: '#ef4444',
          confirmButtonText: 'OK',
          customClass: {
            popup: 'swal-popup',
            title: 'swal-title',
            confirmButton: 'swal-btn swal-btn--danger'
          }
        })
      } else if (err.response?.status === 403) {
        let errorMsg = err.response?.data?.message || 'Access denied. You do not have permission to view this dashboard.'
        setError(errorMsg)
        await Swal.fire({
          icon: 'error',
          title: 'Access Denied',
          text: errorMsg,
          confirmButtonColor: '#ef4444',
          confirmButtonText: 'OK',
          customClass: {
            popup: 'swal-popup',
            title: 'swal-title',
            confirmButton: 'swal-btn swal-btn--danger'
          }
        })
      } else if (err.response?.data?.error === 'NO_COURSE_ASSIGNED') {
        const errorMsg = 'No course assigned to your account. Please contact the administrator.'
        setError(errorMsg)
        await Swal.fire({
          icon: 'error',
          title: 'Access Denied',
          text: errorMsg,
          confirmButtonColor: '#ef4444',
          confirmButtonText: 'OK',
          customClass: {
            popup: 'swal-popup',
            title: 'swal-title',
            confirmButton: 'swal-btn swal-btn--danger'
          }
        })
      } else {
        await Swal.fire({
          icon: 'error',
          title: 'Error',
          text: 'Failed to load dashboard statistics',
          confirmButtonColor: '#ef4444',
          confirmButtonText: 'OK',
          customClass: {
            popup: 'swal-popup',
            title: 'swal-title',
            confirmButton: 'swal-btn swal-btn--danger'
          }
        })
      }
    }
  }, [navigate, selectedCourseFilter])

  // Detect account changes and refresh data
  useAccountChange(
    ({ userId, user: newUser }) => {
      // Account changed - clear all state and refetch data
      setUser(null)
      setCourse(null)
      setCourses([])
      setSelectedCourseFilter('all')
      setStatistics({ total: 0, verified: 0, blocked: 0, pending: 0 })
      setError(null)
      setLoading(true)
      showLoading({ title: 'Loading...', text: 'Refreshing dashboard data' })
      // Refetch data for new account
      fetchUserData()
      fetchDashboardData()
    },
    () => {
      // User logged out - clear state
      setUser(null)
      setCourse(null)
      setCourses([])
      setSelectedCourseFilter('all')
      setStatistics({ total: 0, verified: 0, blocked: 0, pending: 0 })
      navigate('/login')
    }
  )

  useEffect(() => {
    fetchUserData()
  }, [fetchUserData])

  useEffect(() => {
    fetchDashboardData()

    // Poll for statistics every 60 seconds
    const statsInterval = setInterval(() => {
      fetchDashboardData()
    }, 60000)

    return () => {
      clearInterval(statsInterval)
    }
  }, [fetchDashboardData])

  // Handle navigation messages from location.state
  useEffect(() => {
    if (location.state?.message) {
      Swal.fire({
        icon: 'success',
        title: 'Success',
        text: location.state.message,
        confirmButtonColor: '#10b981',
        confirmButtonText: 'OK',
        customClass: {
          popup: 'swal-popup',
          title: 'swal-title',
          confirmButton: 'swal-btn swal-btn--primary'
        }
      })
      // Clear the location state to prevent showing again on refresh
      navigate(location.pathname, { replace: true, state: {} })
    }
  }, [location.state?.message, navigate, location.pathname])

  const handleRefresh = async () => {
    await Promise.all([
      fetchUserData(),
      fetchDashboardData()
    ])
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

  // Determine if PROGC (multiple courses)
  const isPROGC = courses.length > 1

  const dashboardCards = [
    {
      icon: '👥',
      title: 'Total Alumni',
      value: statistics.total,
      description: selectedCourseFilter === 'all' && isPROGC
        ? `Alumni across all courses`
        : `Alumni in ${course?.courseName || 'your course'}`
    },
    {
      icon: '✅',
      title: 'Verified Alumni',
      value: statistics.verified,
      description: 'Profile complete and active'
    },
    {
      icon: '⏳',
      title: 'Pending Approval',
      value: statistics.pending,
      description: 'Awaiting profile completion'
    }
  ]
  
  const accountInfo = [
    { label: 'Email', value: user?.email },
    { label: 'Role', value: isPROGC ? 'PROGC' : 'Course Coordinator' },
    { label: 'Course(s)', value: courses.length > 1 
      ? `${courses.length} courses: ${courses.map(c => c.courseName).join(', ')}`
      : course?.courseName || 'Not assigned' },
    { label: 'College', value: course?.collegeName || 'N/A' },
    { label: 'Level', value: course?.level || 'N/A' },
    { label: 'Status', value: 'Active' }
  ]


  if (error) {
    return (
      <DashboardLayout
        sidebarItems={sidebarItems}
        activeItem="/course-coordinator/dashboard"
        headerTitle="BUKSU: Course Coordinator"
        sidebarTitle="Course Coordinator"
        sidebarSubtitle="Alumni Management"
        showProfileButton={false}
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
      activeItem="/course-coordinator/dashboard"
      headerTitle="BUKSU: Course Coordinator"
      sidebarTitle="Course Coordinator"
      sidebarSubtitle="Alumni Management"
      showProfileButton={false}
      userEmail={user?.email}
      loading={loading}
    >
      <div className="dashboard-content">
        <div className="welcome-section" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px', marginBottom: '20px' }}>
          <div>
            <h2>Welcome to {isPROGC ? 'PROGC' : course?.courseName || 'Course Coordinator'} Dashboard</h2>
            <p>Manage alumni from {selectedCourseFilter === 'all' && isPROGC 
              ? 'all your assigned courses' 
              : course?.courseName || 'your assigned course'} here.</p>
          </div>
          {/* Course Filter Dropdown - Always visible for all coordinators */}
          <div style={{ minWidth: '200px' }}>
            <select
              id="courseFilter"
              value={selectedCourseFilter}
              onChange={(e) => {
                setSelectedCourseFilter(e.target.value)
              }}
              style={{
                width: '100%',
                padding: '8px 10px',
                border: '1px solid #ddd',
                borderRadius: '4px',
                fontSize: '13px',
                background: 'white',
                cursor: courses.length > 1 ? 'pointer' : 'default',
                opacity: courses.length === 1 ? 0.6 : 1
              }}
              disabled={courses.length === 1}
            >
              <option value="all">All Courses</option>
              {courses.length > 1 ? (
                courses.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.courseName}
                  </option>
                ))
              ) : (
                <option value="all" disabled>No additional courses</option>
              )}
            </select>
            {courses.length === 1 && (
              <div style={{ fontSize: '11px', color: '#666', marginTop: '4px', fontStyle: 'italic' }}>
                Only one course assigned - filter unavailable
              </div>
            )}
          </div>
        </div>

        <div className="dashboard-cards">
          {dashboardCards.map((card, index) => (
            <div key={index} className="dashboard-card">
              {card.icon && <div className="card-icon">{card.icon}</div>}
              <h3>{card.title}</h3>
              {card.value !== undefined && <p className="stat-number">{card.value}</p>}
              {card.description && <p>{card.description}</p>}
            </div>
          ))}
        </div>

        <div className="quick-info">
          <div className="info-card">
            <h4>Account Information</h4>
            {accountInfo.map((item, index) => (
              <p key={index}>
                <strong>{item.label}:</strong> {item.value}
              </p>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}

export default CourseCoordinatorDashboard

