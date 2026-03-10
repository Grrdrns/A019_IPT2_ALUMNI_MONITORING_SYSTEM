import { useEffect, useState, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import DashboardLayout from '../components/DashboardLayout'
import { useAccountChange } from '../hooks/useAccountChange'
import socketService from '../services/socketService'
import { useToast } from '../context/ToastContext'
import { showAlert } from '../utils/alert'
import './Dashboard.css'
import '../styles/alerts.css'

const CourseCoordinatorAlumniDetails = () => {
  // Note: alumniId is already validated by ValidatedIdRoute wrapper
  // It will be a valid MongoDB ObjectId format or the component won't render
  const { alumniId } = useParams()
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [alumni, setAlumni] = useState(null)
  const [tracer, setTracer] = useState(null)
  const [course, setCourse] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [lock, setLock] = useState(null)
  const [isEditingStatus, setIsEditingStatus] = useState(false)
  const [statusSaving, setStatusSaving] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [pdfUrl, setPdfUrl] = useState(null)
  const [showPdfViewer, setShowPdfViewer] = useState(false)
  const toast = useToast()
  const socketRef = useRef(null)
  const idleTimerRef = useRef(null)
  const lastActivityRef = useRef(Date.now())
  const heartbeatIntervalRef = useRef(null)
  const alumniIdRef = useRef(alumniId)
  const isEditingStatusRef = useRef(isEditingStatus)
  const lockRef = useRef(lock)
  const menuRef = useRef(null)

  // Keep refs in sync with state
  useEffect(() => {
    alumniIdRef.current = alumniId
    isEditingStatusRef.current = isEditingStatus
    lockRef.current = lock
  }, [alumniId, isEditingStatus, lock])

  // Detect account changes and refresh data
  useAccountChange(
    ({ userId, user: newUser }) => {
      // Account changed - clear all state and refetch data
      setUser(null)
      setAlumni(null)
      setCourse(null)
      setLock(null)
      setIsEditingStatus(false)
      setError(null)
      setLoading(true)
      // Refetch user data with new account
      // After user is fetched, useEffect will trigger fetchAlumniDetails
      fetchUserData()
    },
    () => {
      // User logged out - clear state
      setUser(null)
      setAlumni(null)
      setCourse(null)
      setLock(null)
      setIsEditingStatus(false)
      setError(null)
      navigate('/login')
    }
  )

  useEffect(() => {
    fetchUserData()
  }, [])

  useEffect(() => {
    if (user && alumniId) {
      fetchAlumniDetails()
    }
  }, [user, alumniId])

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false)
      }
    }

    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [menuOpen])

  // Backend heartbeat: Send periodic heartbeats to keep lock alive
  useEffect(() => {
    // Calculate lock ownership
    const currentUserId = user?.id
    const userOwnsLock = lock && lock.ownerId && currentUserId &&
      lock.ownerId.toString() === currentUserId.toString()

    // Only send heartbeats when user is editing (has a lock)
    if (!isEditingStatus || !userOwnsLock) {
      // Clear any existing heartbeat interval if not editing
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current)
        heartbeatIntervalRef.current = null
      }
      return
    }

    const HEARTBEAT_INTERVAL = 15000 // Send heartbeat every 15 seconds (half of 30-second timeout)

    // Send heartbeat function
    const sendHeartbeat = async () => {
      // Double-check we're still in edit mode and own the lock
      if (!isEditingStatusRef.current || !lockRef.current) {
        return
      }

      const currentUserId = user?.id
      const currentLock = lockRef.current
      const currentAlumniId = alumniIdRef.current

      if (!currentLock || !currentLock.ownerId || !currentUserId ||
        currentLock.ownerId.toString() !== currentUserId.toString()) {
        return
      }

      try {
        const token = localStorage.getItem('token')
        if (token && currentAlumniId) {
          await axios.post(
            `http://localhost:5000/api/course-coordinator/alumni/${currentAlumniId}/lock/heartbeat`,
            {},
            { headers: { Authorization: `Bearer ${token}` } }
          )
          // Heartbeat sent successfully
        }
      } catch (err) {
        // If heartbeat fails, the backend will auto-release the lock after 30 seconds
        console.error('Error sending heartbeat:', err)
      }
    }

    // Send initial heartbeat immediately
    sendHeartbeat()

    // Set up periodic heartbeat
    heartbeatIntervalRef.current = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL)

    // Cleanup
    return () => {
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current)
        heartbeatIntervalRef.current = null
      }
    }
  }, [isEditingStatus, lock, user, alumniId])

  // Idle detection: Auto-release lock after 30 seconds of inactivity (frontend fallback)
  useEffect(() => {
    // Calculate lock ownership
    const currentUserId = user?.id
    const userOwnsLock = lock && lock.ownerId && currentUserId &&
      lock.ownerId.toString() === currentUserId.toString()

    // Only activate idle detection when user is editing (has a lock)
    if (!isEditingStatus || !userOwnsLock) {
      // Clear any existing timer if not editing
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current)
        idleTimerRef.current = null
      }
      return
    }

    const IDLE_TIMEOUT = 30000 // 30 seconds in milliseconds

    // Reset activity timestamp
    lastActivityRef.current = Date.now()

    // Activity detection handlers
    const handleActivity = () => {
      lastActivityRef.current = Date.now()
      // Reset the timer
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current)
      }

      // Set new timer
      idleTimerRef.current = setTimeout(() => {
        const timeSinceLastActivity = Date.now() - lastActivityRef.current
        // Double-check that we're still idle
        if (timeSinceLastActivity >= IDLE_TIMEOUT) {
          // User has been idle for 30 seconds - auto-release lock
          toast.warning('Edit session closed due to inactivity. Lock has been released.', 5000)
          // Release lock directly (don't use releaseLock function to avoid dependency issues)
          const token = localStorage.getItem('token')
          if (token && alumniId) {
            axios.delete(
              `http://localhost:5000/api/course-coordinator/alumni/${alumniId}/lock`,
              { headers: { Authorization: `Bearer ${token}` } }
            ).then(() => {
              setLock(null)
              setIsEditingStatus(false)
            }).catch(err => {
              console.error('Error auto-releasing lock due to inactivity:', err)
              // Clear local state even if API call fails
              setLock(null)
              setIsEditingStatus(false)
            })
          } else {
            // Clear local state if no token
            setLock(null)
            setIsEditingStatus(false)
          }
        }
      }, IDLE_TIMEOUT)
    }

    // Listen for user activity events
    const activityEvents = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click']

    activityEvents.forEach(event => {
      window.addEventListener(event, handleActivity, { passive: true })
    })

    // Start the initial timer
    idleTimerRef.current = setTimeout(() => {
      const timeSinceLastActivity = Date.now() - lastActivityRef.current
      if (timeSinceLastActivity >= IDLE_TIMEOUT) {
        toast.warning('Edit session closed due to inactivity. Lock has been released.', 5000)
        // Release lock directly (don't use releaseLock function to avoid dependency issues)
        const token = localStorage.getItem('token')
        if (token && alumniId) {
          axios.delete(
            `http://localhost:5000/api/course-coordinator/alumni/${alumniId}/lock`,
            { headers: { Authorization: `Bearer ${token}` } }
          ).then(() => {
            setLock(null)
            setIsEditingStatus(false)
          }).catch(err => {
            console.error('Error auto-releasing lock due to inactivity:', err)
            // Clear local state even if API call fails
            setLock(null)
            setIsEditingStatus(false)
          })
        } else {
          // Clear local state if no token
          setLock(null)
          setIsEditingStatus(false)
        }
      }
    }, IDLE_TIMEOUT)

    // Cleanup
    return () => {
      // Clear timer
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current)
        idleTimerRef.current = null
      }

      // Remove event listeners
      activityEvents.forEach(event => {
        window.removeEventListener(event, handleActivity)
      })
    }
  }, [isEditingStatus, lock, user, toast, alumniId])

  // Cleanup: Automatically release lock when component unmounts (user navigates away)
  useEffect(() => {
    return () => {
      // Clear idle timer
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current)
        idleTimerRef.current = null
      }

      // Clear heartbeat interval
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current)
        heartbeatIntervalRef.current = null
      }

      // Check if user owns a lock and release it on unmount
      const currentUserId = user?.id
      if (lock && lock.ownerId && currentUserId &&
        lock.ownerId.toString() === currentUserId.toString()) {
        // Release lock asynchronously (don't wait for it)
        const token = localStorage.getItem('token')
        if (token && alumniId) {
          axios.delete(
            `http://localhost:5000/api/course-coordinator/alumni/${alumniId}/lock`,
            { headers: { Authorization: `Bearer ${token}` } }
          ).catch(err => {
            console.error('Error releasing lock on unmount:', err)
          })
        }
      }
    }
  }, [lock, user, alumniId])

  // Socket.io setup for real-time lock notifications
  useEffect(() => {
    if (!alumniId || !user) return

    // Connect to socket if not connected
    if (!socketService.getIsConnected()) {
      socketService.connect()
    }

    const socket = socketService.getSocket()
    if (!socket) return

    socketRef.current = socket

    // Join the alumni room to receive lock notifications
    socket.emit('joinAlumniRoom', alumniId)

    // Listen for lock acquired events
    const handleLockAcquired = (data) => {
      // Don't show notification if it's the current user
      const currentUserId = user?.id
      if (data.lock?.ownerId && currentUserId &&
        data.lock.ownerId.toString() === currentUserId.toString()) {
        return
      }

      // Update lock state
      setLock({
        ownerId: data.lock.ownerId,
        ownerName: data.lock.ownerName,
        ownerEmail: data.lock.ownerEmail,
        acquiredAt: data.lock.acquiredAt,
        expiresAt: data.lock.expiresAt,
      })

      // Show notification
      toast.show(
        `${data.lock.ownerName} is currently editing this record`,
        'info',
        { duration: 5000 }
      )
    }

    // Listen for lock released events
    const handleLockReleased = (data) => {
      // Only update if we don't own the lock
      const currentUserId = user?.id
      if (lock && lock.ownerId && currentUserId &&
        lock.ownerId.toString() !== currentUserId.toString()) {
        setLock(null)
        toast.show(
          'Record is now available for editing',
          'success',
          { duration: 3000 }
        )
      }
    }

    socket.on('lockAcquired', handleLockAcquired)
    socket.on('lockReleased', handleLockReleased)

    // Cleanup on unmount
    return () => {
      if (socket) {
        socket.emit('leaveAlumniRoom', alumniId)
        socket.off('lockAcquired', handleLockAcquired)
        socket.off('lockReleased', handleLockReleased)
      }
    }
  }, [alumniId, user, toast])

  const fetchUserData = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        setError('Authentication required')
        setLoading(false)
        navigate('/login')
        return
      }

      const response = await axios.get('http://localhost:5000/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      })

      if (response.data.role !== 'course-coordinator') {
        setError('Unauthorized access')
        setLoading(false)
        navigate('/login')
        return
      }

      setUser(response.data)
    } catch (err) {
      console.error('Error fetching user data:', err)
      if (err.response?.status === 401) {
        AuthService.logout(navigate)
        return
      }
      setError('Failed to load user data')
      setLoading(false)
    }
  }

  const fetchAlumniDetails = async () => {
    try {
      setLoading(true)
      const token = localStorage.getItem('token')
      if (!token) {
        setError('Authentication required')
        setLoading(false)
        return
      }

      const response = await axios.get(`http://localhost:5000/api/course-coordinator/alumni/${alumniId}`, {
        headers: { Authorization: `Bearer ${token}` }
      })

      if (!response.data?.alumni) {
        setError('Alumni record not found')
        setAlumni(null)
        setCourse(null)
      } else {
        // CRITICAL SECURITY CHECK: Verify we're using the logged-in coordinator's ID, not the alumni's ID
        // The 'user' state should ALWAYS be the logged-in course coordinator from /api/auth/me
        // NEVER use alumni.userId for authentication or user identification
        const loggedInUserId = user?.id // This is the coordinator's ID from fetchUserData()
        const loggedInUserCourseId = user?.course?.id

        // Verify we have a valid logged-in coordinator ID
        if (!loggedInUserId) {
          console.error('Security check failed: No logged-in user ID found')
          setError('Unable to verify user identity. Please log in again.')
          setAlumni(null)
          setCourse(null)
          return
        }

        // IMPORTANT: Ensure we NEVER use alumni.userId as the current user
        // The alumni.userId is the alumni's account ID, NOT the coordinator's ID
        // All operations must use loggedInUserId (the coordinator's ID)
        // Note: alumni.userId is only used for displaying the alumni's email, never for authentication

        // Verify the course matches (additional frontend check)
        if (response.data.course && loggedInUserCourseId &&
          response.data.course.id !== loggedInUserCourseId) {
          setError('Access denied. This alumni does not belong to your assigned course.')
          setAlumni(null)
          setCourse(null)
          return
        }

        // Only set alumni data if all security checks pass
        // The 'user' state remains the logged-in coordinator, never changes to alumni
        setAlumni(response.data.alumni)
        setTracer(response.data.tracer || {})
        setCourse(response.data.course || null)
        setLock(response.data.lock || null)
        setError(null)
      }
    } catch (err) {
      console.error('Error fetching alumni details:', err)
      if (err.response?.status === 401) {
        AuthService.logout(navigate)
        return
      } else if (err.response?.status === 403) {
        setError(err.response?.data?.message || 'Access denied. This alumni may not belong to your assigned course.')
      } else if (err.response?.status === 404) {
        setError('Alumni record not found')
        setAlumni(null)
        setCourse(null)
      } else {
        setError(err.response?.data?.message || 'Failed to load alumni details')
      }
    } finally {
      setLoading(false)
    }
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
      path: '/course-coordinator/notifications'
    },
    {
      icon: '⚙️',
      label: 'Settings',
      path: '/course-coordinator/settings'
    }
  ]

  const detailGridStyle = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '16px',
    marginTop: '10px'
  }

  const detailCardStyle = {
    background: '#f8f9fa',
    padding: '12px 16px',
    borderRadius: '8px'
  }

  const detailLabelStyle = {
    fontSize: '12px',
    textTransform: 'uppercase',
    color: '#6c757d',
    marginBottom: '6px',
    letterSpacing: '0.05em',
    fontWeight: 600
  }

  const detailValueStyle = {
    margin: 0,
    fontSize: '15px',
    fontWeight: 600,
    color: '#212529'
  }

  const formatDate = (value) => {
    if (!value) return 'N/A'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return 'N/A'
    return date.toLocaleDateString()
  }

  const formatDateTime = (value) => {
    if (!value) return 'N/A'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return 'N/A'
    return date.toLocaleString()
  }

  const renderList = (items, emptyText = 'No data provided') => {
    if (!items || items.length === 0) {
      return <p style={{ margin: 0, color: '#6c757d' }}>{emptyText}</p>
    }
    return (
      <ul style={{ margin: 0, paddingLeft: '18px' }}>
        {items.map((item, index) => (
          <li key={`${item}-${index}`}>{item}</li>
        ))}
      </ul>
    )
  }

  const renderStatusBadge = (alumniRecord) => {
    if (!alumniRecord) return null
    const isVerified = alumniRecord.isProfileComplete
    return (
      <span
        style={{
          padding: '4px 10px',
          borderRadius: '4px',
          background: isVerified ? '#dcfce7' : '#fef3c7',
          color: isVerified ? '#166534' : '#854d0e',
          fontWeight: 600,
          fontSize: '11px'
        }}
      >
        {isVerified ? 'Verified' : 'Pending'}
      </span>
    )
  }

  // IMPORTANT: Always use the logged-in course coordinator's ID, never the alumni's ID
  // This ensures we're always using the current user's identity for all operations
  const currentUserId = user?.id // This is the logged-in coordinator's ID from /api/auth/me

  // Verify we have a valid logged-in user ID
  if (!currentUserId) {
    console.error('No logged-in user ID found. Cannot proceed with lock operations.')
  }

  // Lock ownership check - uses the logged-in coordinator's ID, not the alumni's ID
  const ownsLock = lock && lock.ownerId && currentUserId &&
    lock.ownerId.toString() === currentUserId.toString()
  const isLockedByOther = lock && !ownsLock

  const acquireLock = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        setError('Authentication required')
        return
      }

      const response = await axios.post(
        `http://localhost:5000/api/course-coordinator/alumni/${alumniId}/lock`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setLock(response.data.lock || null)
      setIsEditingStatus(true)
      setError(null)
    } catch (err) {
      console.error('Error acquiring lock:', err)
      const message = err.response?.data?.message || 'Failed to acquire lock'
      setError(message)
    }
  }

  const releaseLock = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        // If no token, just clear local state
        setLock(null)
        setIsEditingStatus(false)
        return
      }

      await axios.delete(
        `http://localhost:5000/api/course-coordinator/alumni/${alumniId}/lock`,
        { headers: { Authorization: `Bearer ${token}` } }
      )

      setLock(null)
      setIsEditingStatus(false)
    } catch (err) {
      console.error('Error releasing lock:', err)
      // Even if API call fails, clear local state to allow UI to update
      setLock(null)
      setIsEditingStatus(false)
      // Only show error if it's not a network/unmount issue
      if (err.code !== 'ERR_CANCELED' && err.message !== 'canceled') {
        const message = err.response?.data?.message || 'Failed to release lock'
        setError(message)
      }
    }
  }

  const updateVerificationStatus = async (status, acquireLockFirst = false) => {
    setMenuOpen(false)

    // Acquire lock first if needed
    if (acquireLockFirst && !ownsLock) {
      try {
        await acquireLock()
        // Wait a moment for state to update
        await new Promise(resolve => setTimeout(resolve, 200))
      } catch (err) {
        console.error('Error acquiring lock:', err)
        await showAlert({
          icon: 'error',
          title: 'Failed to Acquire Lock',
          text: err.response?.data?.message || 'Unable to acquire lock. Please try again.',
          tone: 'danger'
        })
        return
      }
    }

    let statusText = status
    let confirmTitle = ''
    let confirmText = ''

    if (status === 'dominary') {
      statusText = 'dominary'
      confirmTitle = 'Promote as Dominary?'
      confirmText = 'Are you sure you want to promote this alumni to Dominary status? This will notify all course alumni, coordinators, and ARU.'
    } else {
      statusText = status === 'verified' ? 'verified' : 'pending'
      confirmTitle = `Mark Profile as ${statusText.charAt(0).toUpperCase() + statusText.slice(1)}?`
      confirmText = `Are you sure you want to mark this profile as ${statusText}?`
    }

    const result = await showAlert({
      icon: 'question',
      title: confirmTitle,
      text: confirmText,
      showCancel: true,
      confirmText: 'Confirm',
      cancelText: 'Cancel',
      tone: 'primary'
    })

    if (!result.isConfirmed) {
      return
    }

    try {
      setStatusSaving(true)
      const token = localStorage.getItem('token')
      if (!token) {
        await showAlert({
          icon: 'error',
          title: 'Authentication Required',
          text: 'Please log in again to continue.',
          tone: 'danger'
        })
        setStatusSaving(false)
        return
      }

      const response = await axios.put(
        `http://localhost:5000/api/course-coordinator/alumni/${alumniId}/verification-status`,
        { status },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      // Check if response is successful
      if (response.data && response.data.success) {
        // Update alumni state if alumni data is provided
        if (response.data.alumni) {
          setAlumni(response.data.alumni)
        }
        setError(null)

        // Show success message
        const successText = status === 'dominary'
          ? 'Profile has been promoted to Dominary. Notifications have been sent to all course alumni, coordinators, and ARU.'
          : `Profile has been marked as ${statusText}.`

        await showAlert({
          icon: 'success',
          title: 'Status Updated',
          text: successText,
          tone: 'primary'
        })

        // Automatically release lock after successful save
        try {
          await releaseLock()
        } catch (lockError) {
          console.error('Error releasing lock:', lockError)
          // Don't throw - the update was successful, just the lock release failed
        }
      } else {
        throw new Error(response.data?.message || 'Update failed')
      }
    } catch (err) {
      console.error('Error updating verification status:', err)
      let message = 'Failed to update status'

      if (err.response?.data) {
        // Handle validation errors
        if (err.response.data.errors && Array.isArray(err.response.data.errors)) {
          message = err.response.data.errors.map(e => e.msg || e.message).join(', ')
        } else if (err.response.data.message) {
          message = err.response.data.message
        } else if (err.response.data.error) {
          message = err.response.data.error
        }
      } else if (err.message) {
        message = err.message
      }

      await showAlert({
        icon: 'error',
        title: 'Update Failed',
        text: message,
        tone: 'danger'
      })
      setError(message)
    } finally {
      setStatusSaving(false)
    }
  }

  const handleCancelEdit = async () => {
    // Automatically release lock when canceling
    if (ownsLock) {
      await releaseLock()
    }
  }

  const handleGeneratePDF = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        await showAlert({
          icon: 'error',
          title: 'Authentication Required',
          text: 'Please login again',
          tone: 'danger'
        })
        return
      }

      const response = await axios.get(
        `http://localhost:5000/api/course-coordinator/alumni/${alumniId}/pdf`,
        {
          headers: { Authorization: `Bearer ${token}` },
          responseType: 'blob'
        }
      )

      if (!response.data || response.data.size === 0) {
        throw new Error('PDF generation returned empty data')
      }

      // Show PDF in modal viewer (same UX as alumni report list page)
      const blob = new Blob([response.data], { type: 'application/pdf' })
      const url = window.URL.createObjectURL(blob)

      setPdfUrl(url)
      setShowPdfViewer(true)

      // Use toast helper from ToastContext
      toast.success('PDF generated successfully')
    } catch (error) {
      console.error('Error generating PDF:', error)
      const errorMessage = error.response?.data?.message || error.message || 'Failed to generate PDF'
      await showAlert({
        icon: 'error',
        title: 'Error',
        text: errorMessage,
        tone: 'danger'
      })
    }
  }

  const handleDownloadPDF = () => {
    if (pdfUrl) {
      const link = document.createElement('a')
      link.href = pdfUrl
      link.download = `alumni-profile-${alumni?.academicInfo?.studentId || alumniId}-${Date.now()}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
    }
  }

  const handleClosePdfViewer = () => {
    if (pdfUrl) {
      window.URL.revokeObjectURL(pdfUrl)
      setPdfUrl(null)
    }
    setShowPdfViewer(false)
  }

  const isLoadingState = loading && !alumni

  if (isLoadingState) {
    return (
      <DashboardLayout
        sidebarItems={sidebarItems}
        activeItem="/course-coordinator/alumni"
        headerTitle="BUKSU: Course Coordinator"
        sidebarTitle="Course Coordinator"
        sidebarSubtitle="Alumni Management"
        showProfileButton={false}
        userEmail={user?.email}
      >
        <div className="dashboard-content">
          <div className="loading">Loading alumni profile...</div>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout
      sidebarItems={sidebarItems}
      activeItem="/course-coordinator/alumni"
      headerTitle="BUKSU: Course Coordinator"
      sidebarTitle="Course Coordinator"
      sidebarSubtitle="Alumni Management"
      showProfileButton={false}
      userEmail={user?.email}
      loading={loading}
    >
      <div className="dashboard-content">
        <button
          type="button"
          onClick={() => navigate('/course-coordinator/alumni')}
          style={{
            marginBottom: '20px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            background: 'transparent',
            border: 'none',
            color: '#000000',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: 500,
            padding: '12px 16px'
          }}
        >
          ← Back to Alumni List
        </button>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '20px' }}>
            {error}
          </div>
        )}

        {alumni && (
          <>
            <div className="info-card" style={{ marginTop: '8px', marginBottom: '12px' }}>
              <div
                className="profile-header"
                style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}
              >
                <div style={{ flex: 1 }}>
                  <h2 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: '#1e293b' }}>
                    {alumni.personalInfo?.firstName} {alumni.personalInfo?.lastName}
                  </h2>
                  <p style={{ margin: '2px 0', color: '#64748b', fontSize: '12px' }}>
                    {course?.courseName || alumni.academicInfo?.major || 'Course not specified'}
                  </p>
                  <p style={{ margin: 0, color: '#475569', fontSize: '11px' }}>
                    Student ID: {alumni.academicInfo?.studentId || 'N/A'} · Email: {alumni.userId?.email || 'N/A'}
                  </p>
                  {isEditingStatus && ownsLock && (
                    <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                      <button
                        type="button"
                        disabled={statusSaving}
                        onClick={() => updateVerificationStatus('verified')}
                        style={{
                          padding: '6px 12px',
                          background: statusSaving ? '#94a3b8' : '#10b981',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: 500,
                          cursor: statusSaving ? 'not-allowed' : 'pointer',
                          transition: 'all 0.2s ease',
                          boxShadow: statusSaving ? 'none' : '0 1px 2px rgba(16, 185, 129, 0.2)',
                          minWidth: '100px',
                          opacity: statusSaving ? 0.7 : 1
                        }}
                        onMouseEnter={(e) => {
                          if (!statusSaving) {
                            e.target.style.background = '#059669'
                            e.target.style.boxShadow = '0 4px 6px rgba(16, 185, 129, 0.3)'
                            e.target.style.transform = 'translateY(-1px)'
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (!statusSaving) {
                            e.target.style.background = '#10b981'
                            e.target.style.boxShadow = '0 2px 4px rgba(16, 185, 129, 0.2)'
                            e.target.style.transform = 'translateY(0)'
                          }
                        }}
                      >
                        {statusSaving ? 'Saving...' : 'Mark Verified'}
                      </button>
                      <button
                        type="button"
                        disabled={statusSaving}
                        onClick={() => updateVerificationStatus('pending')}
                        style={{
                          padding: '6px 12px',
                          background: statusSaving ? '#94a3b8' : '#f59e0b',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: 500,
                          cursor: statusSaving ? 'not-allowed' : 'pointer',
                          transition: 'all 0.2s ease',
                          boxShadow: statusSaving ? 'none' : '0 1px 2px rgba(245, 158, 11, 0.2)',
                          minWidth: '100px',
                          opacity: statusSaving ? 0.7 : 1
                        }}
                        onMouseEnter={(e) => {
                          if (!statusSaving) {
                            e.target.style.background = '#d97706'
                            e.target.style.boxShadow = '0 4px 6px rgba(245, 158, 11, 0.3)'
                            e.target.style.transform = 'translateY(-1px)'
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (!statusSaving) {
                            e.target.style.background = '#f59e0b'
                            e.target.style.boxShadow = '0 2px 4px rgba(245, 158, 11, 0.2)'
                            e.target.style.transform = 'translateY(0)'
                          }
                        }}
                      >
                        {statusSaving ? 'Saving...' : 'Mark Pending'}
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        disabled={statusSaving}
                        style={{
                          padding: '6px 12px',
                          background: statusSaving ? '#94a3b8' : '#ffffff',
                          color: statusSaving ? '#ffffff' : '#64748b',
                          border: '1px solid #e2e8f0',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: 500,
                          cursor: statusSaving ? 'not-allowed' : 'pointer',
                          transition: 'all 0.2s ease',
                          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
                          minWidth: '80px',
                          opacity: statusSaving ? 0.7 : 1
                        }}
                        onMouseEnter={(e) => {
                          if (!statusSaving) {
                            e.target.style.background = '#f8fafc'
                            e.target.style.borderColor = '#cbd5e1'
                            e.target.style.color = '#475569'
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (!statusSaving) {
                            e.target.style.background = '#ffffff'
                            e.target.style.borderColor = '#e2e8f0'
                            e.target.style.color = '#64748b'
                          }
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '8px', position: 'relative' }}>
                  <button
                    type="button"
                    onClick={handleGeneratePDF}
                    style={{
                      padding: '8px 16px',
                      background: '#111827',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: 500,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      transition: 'all 0.2s ease'
                    }}
                    onMouseEnter={(e) => {
                      e.target.style.background = '#1f2937'
                    }}
                    onMouseLeave={(e) => {
                      e.target.style.background = '#111827'
                    }}
                  >
                    📄 Generate PDF
                  </button>
                  {renderStatusBadge(alumni)}
                  {!isEditingStatus && !isLockedByOther && (
                    <div ref={menuRef} style={{ position: 'relative' }}>
                      <button
                        type="button"
                        onClick={() => setMenuOpen(!menuOpen)}
                        style={{
                          padding: '8px 12px',
                          background: 'transparent',
                          color: '#64748b',
                          border: 'none',
                          borderRadius: '4px',
                          fontSize: '20px',
                          fontWeight: 600,
                          lineHeight: '1',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          boxShadow: 'none',
                          minWidth: '40px',
                          minHeight: '40px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          letterSpacing: '0',
                          outline: 'none'
                        }}
                        onMouseEnter={(e) => {
                          e.target.style.background = '#f8fafc'
                          e.target.style.color = '#475569'
                        }}
                        onMouseLeave={(e) => {
                          e.target.style.background = 'transparent'
                          e.target.style.color = '#64748b'
                        }}
                        onFocus={(e) => {
                          e.target.style.outline = 'none'
                        }}
                        aria-label="More options"
                      >
                        ⋮
                      </button>
                      {menuOpen && (
                        <div
                          style={{
                            position: 'absolute',
                            top: '100%',
                            right: 0,
                            marginTop: '4px',
                            background: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '4px',
                            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
                            zIndex: 1000,
                            minWidth: '160px',
                            overflow: 'hidden'
                          }}
                        >
                          <button
                            type="button"
                            onClick={acquireLock}
                            style={{
                              width: '100%',
                              padding: '8px 12px',
                              background: '#ffffff',
                              color: '#212529',
                              border: 'none',
                              borderBottom: '1px solid #e2e8f0',
                              fontSize: '12px',
                              fontWeight: 500,
                              cursor: 'pointer',
                              textAlign: 'left',
                              transition: 'background 0.2s ease'
                            }}
                            onMouseEnter={(e) => {
                              e.target.style.background = '#f8f9fa'
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.background = '#ffffff'
                            }}
                          >
                            Edit Status
                          </button>
                          <button
                            type="button"
                            onClick={() => updateVerificationStatus('dominary', true)}
                            style={{
                              width: '100%',
                              padding: '8px 12px',
                              background: '#ffffff',
                              color: '#212529',
                              border: 'none',
                              fontSize: '12px',
                              fontWeight: 500,
                              cursor: 'pointer',
                              textAlign: 'left',
                              transition: 'background 0.2s ease'
                            }}
                            onMouseEnter={(e) => {
                              e.target.style.background = '#f8f9fa'
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.background = '#ffffff'
                            }}
                          >
                            Promote as Dominary
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                  {isLockedByOther && (
                    <span style={{ fontSize: '11px', color: '#d9534f' }}>
                      Locked by {lock.ownerName || lock.ownerEmail || 'another user'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="info-card" style={{ marginBottom: '20px' }}>
              <h3>Personal Information</h3>
              <div style={detailGridStyle}>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>First Name</div>
                  <p style={detailValueStyle}>{alumni.personalInfo?.firstName || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Last Name</div>
                  <p style={detailValueStyle}>{alumni.personalInfo?.lastName || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Middle Name</div>
                  <p style={detailValueStyle}>{alumni.personalInfo?.middleName || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Gender</div>
                  <p style={detailValueStyle}>{alumni.personalInfo?.gender || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Date of Birth</div>
                  <p style={detailValueStyle}>{formatDate(alumni.personalInfo?.dateOfBirth)}</p>
                </div>
                <div style={{ ...detailCardStyle, gridColumn: '1 / -1' }}>
                  <div style={detailLabelStyle}>Address</div>
                  <p style={detailValueStyle}>
                    {[
                      alumni.personalInfo?.address?.street,
                      alumni.personalInfo?.address?.city,
                      alumni.personalInfo?.address?.state,
                      alumni.personalInfo?.address?.zipCode,
                      alumni.personalInfo?.address?.country
                    ].filter(Boolean).join(', ') || 'N/A'}
                  </p>
                </div>
              </div>
            </div>

            <div className="info-card" style={{ marginBottom: '20px' }}>
              <h3>Academic Information</h3>
              <div style={detailGridStyle}>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Student ID</div>
                  <p style={detailValueStyle}>{alumni.academicInfo?.studentId || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Degree</div>
                  <p style={detailValueStyle}>{alumni.academicInfo?.degree || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Major</div>
                  <p style={detailValueStyle}>{alumni.academicInfo?.major || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Graduation Year</div>
                  <p style={detailValueStyle}>{alumni.academicInfo?.graduationYear || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>GPA</div>
                  <p style={detailValueStyle}>{alumni.academicInfo?.gpa || 'N/A'}</p>
                </div>
              </div>
              <div style={{ marginTop: '16px' }}>
                <div style={detailLabelStyle}>Honors & Achievements</div>
                {renderList(alumni.academicInfo?.honors, 'No honors recorded')}
              </div>
            </div>

            <div className="info-card" style={{ marginBottom: '20px' }}>
              <h3>Professional Information</h3>
              <div style={detailGridStyle}>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Job Title</div>
                  <p style={detailValueStyle}>{alumni.professionalInfo?.currentJob?.title || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Company</div>
                  <p style={detailValueStyle}>{alumni.professionalInfo?.currentJob?.company || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Industry</div>
                  <p style={detailValueStyle}>{alumni.professionalInfo?.currentJob?.industry || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Location</div>
                  <p style={detailValueStyle}>{alumni.professionalInfo?.currentJob?.location || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Start Date</div>
                  <p style={detailValueStyle}>{formatDate(alumni.professionalInfo?.currentJob?.startDate)}</p>
                </div>
              </div>
              <div style={{ marginTop: '16px' }}>
                <div style={detailLabelStyle}>Job Description</div>
                <p style={{ ...detailValueStyle, fontWeight: 400 }}>
                  {alumni.professionalInfo?.currentJob?.description || 'No description provided'}
                </p>
              </div>
              <div style={{ marginTop: '16px' }}>
                <div style={detailLabelStyle}>Skills</div>
                {renderList(alumni.professionalInfo?.skills, 'No skills listed')}
              </div>
              <div style={{ marginTop: '16px' }}>
                <div style={detailLabelStyle}>Certifications</div>
                {renderList(alumni.professionalInfo?.certifications, 'No certifications recorded')}
              </div>
            </div>

            <div className="info-card" style={{ marginBottom: '20px' }}>
              <h3>Communication Preferences</h3>
              <div style={detailGridStyle}>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Email Notifications</div>
                  <p style={detailValueStyle}>
                    {alumni.contactPreferences?.emailNotifications ? 'Enabled' : 'Disabled'}
                  </p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Notifications Muted</div>
                  <p style={detailValueStyle}>
                    {alumni.contactPreferences?.notificationsMuted ? 'Muted' : 'Active'}
                  </p>
                </div>
              </div>
            </div>

            {tracer && Object.keys(tracer).length > 0 && (
              <div className="info-card" style={{ marginBottom: '20px' }}>
                <h3>Alumni Tracer Information</h3>
                {tracer.firstJobInfo && (
                  <div style={{ marginBottom: '16px' }}>
                    <h4 style={{ fontSize: '12px', fontWeight: '600', marginBottom: '6px', color: '#475569' }}>First Job Information</h4>
                    <div style={detailGridStyle}>
                      {tracer.firstJobInfo.jobRelatedToCourse && (
                        <div style={detailCardStyle}>
                          <div style={detailLabelStyle}>Job Related to Course</div>
                          <p style={detailValueStyle}>{tracer.firstJobInfo.jobRelatedToCourse}</p>
                        </div>
                      )}
                      {tracer.firstJobInfo.howFoundJob && (
                        <div style={detailCardStyle}>
                          <div style={detailLabelStyle}>How Found Job</div>
                          <p style={detailValueStyle}>{tracer.firstJobInfo.howFoundJob}</p>
                        </div>
                      )}
                      {tracer.firstJobInfo.timeToLandJob && (
                        <div style={detailCardStyle}>
                          <div style={detailLabelStyle}>Time to Land Job</div>
                          <p style={detailValueStyle}>{tracer.firstJobInfo.timeToLandJob}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {tracer.currentEmployment && (
                  <div style={{ marginBottom: '16px' }}>
                    <h4 style={{ fontSize: '12px', fontWeight: '600', marginBottom: '6px', color: '#475569' }}>Current Employment</h4>
                    <div style={detailGridStyle}>
                      {tracer.currentEmployment.businessAgencyName && (
                        <div style={detailCardStyle}>
                          <div style={detailLabelStyle}>Business/Agency Name</div>
                          <p style={detailValueStyle}>{tracer.currentEmployment.businessAgencyName}</p>
                        </div>
                      )}
                      {tracer.currentEmployment.rankPosition && (
                        <div style={detailCardStyle}>
                          <div style={detailLabelStyle}>Rank/Position</div>
                          <p style={detailValueStyle}>{tracer.currentEmployment.rankPosition}</p>
                        </div>
                      )}
                      {tracer.currentEmployment.employmentStatus && (
                        <div style={detailCardStyle}>
                          <div style={detailLabelStyle}>Employment Status</div>
                          <p style={detailValueStyle}>{tracer.currentEmployment.employmentStatus}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {tracer.educationalBackground && (
                  <div style={{ marginBottom: '16px' }}>
                    <h4 style={{ fontSize: '12px', fontWeight: '600', marginBottom: '6px', color: '#475569' }}>Educational Background</h4>
                    <div style={detailGridStyle}>
                      {tracer.educationalBackground.highestEducationAttained && (
                        <div style={detailCardStyle}>
                          <div style={detailLabelStyle}>Highest Education Attained</div>
                          <p style={detailValueStyle}>{tracer.educationalBackground.highestEducationAttained}</p>
                        </div>
                      )}
                      {tracer.educationalBackground.campus && (
                        <div style={detailCardStyle}>
                          <div style={detailLabelStyle}>Campus</div>
                          <p style={detailValueStyle}>{tracer.educationalBackground.campus}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="info-card">
              <h3>Account Timeline</h3>
              <div style={detailGridStyle}>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Account Created</div>
                  <p style={detailValueStyle}>{formatDateTime(alumni.createdAt)}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Last Updated</div>
                  <p style={detailValueStyle}>{formatDateTime(alumni.updatedAt)}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Last Login</div>
                  <p style={detailValueStyle}>{formatDateTime(alumni.lastLogin)}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Profile Status</div>
                  <p style={detailValueStyle}>{alumni.isProfileComplete ? 'Complete' : 'Incomplete'}</p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* PDF Viewer Modal */}
      {showPdfViewer && pdfUrl && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          zIndex: 10000,
          display: 'flex',
          flexDirection: 'column',
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: 'white',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: '4px',
            overflow: 'hidden'
          }}>
            {/* Header with buttons */}
            <div style={{
              padding: '16px',
              borderBottom: '1px solid #e5e7eb',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '500', color: '#111827' }}>Alumni Profile PDF</h3>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button
                  onClick={handleDownloadPDF}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: '#111827',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontWeight: '400',
                    transition: 'background-color 0.2s'
                  }}
                  onMouseEnter={(e) => { e.target.style.backgroundColor = '#1f2937' }}
                  onMouseLeave={(e) => { e.target.style.backgroundColor = '#111827' }}
                >
                  Download PDF
                </button>
                <button
                  onClick={handleClosePdfViewer}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: '#6b7280',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontWeight: '400',
                    transition: 'background-color 0.2s'
                  }}
                  onMouseEnter={(e) => { e.target.style.backgroundColor = '#4b5563' }}
                  onMouseLeave={(e) => { e.target.style.backgroundColor = '#6b7280' }}
                >
                  Close
                </button>
              </div>
            </div>

            {/* PDF Viewer */}
            <iframe
              src={pdfUrl}
              style={{
                flex: 1,
                width: '100%',
                border: 'none'
              }}
              title="Alumni Profile PDF Viewer"
            />
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}

export default CourseCoordinatorAlumniDetails


