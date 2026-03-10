import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import DashboardLayout from '../components/DashboardLayout'
import ConfirmDialog from '../components/ConfirmDialog'
import Swal from 'sweetalert2'
import { validateEmail } from '../utils/emailValidator'
import { useToast } from '../context/ToastContext'
import { useAccountChange } from '../hooks/useAccountChange'
import './Dashboard.css'
import '../styles/alerts.css'

const ARUCourseCoordinators = () => {
  const navigate = useNavigate()
  const toast = useToast()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [courseCoordinators, setCourseCoordinators] = useState([])
  const [courses, setCourses] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loadingCoordinators, setLoadingCoordinators] = useState(false)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    firstName: '',
    middleInitial: '',
    lastName: '',
    courseId: '',
    courseIds: [],
    sendEmail: true
  })
  const [formLoading, setFormLoading] = useState(false)
  const [formErrors, setFormErrors] = useState({})
  const [editingCoordinator, setEditingCoordinator] = useState(null)
  const [editFormData, setEditFormData] = useState({
    email: '',
    password: '',
    firstName: '',
    middleInitial: '',
    lastName: '',
    courseId: '',
    courseIds: [],
    isActive: true
  })
  const [editFormLoading, setEditFormLoading] = useState(false)
  const [editFormErrors, setEditFormErrors] = useState({})
  const [lockInfo, setLockInfo] = useState(null)
  const [lockCheckInterval, setLockCheckInterval] = useState(null)
  const [acquiringLock, setAcquiringLock] = useState(false)
  const [idleWarningShown, setIdleWarningShown] = useState(false)
  const [lastActivityTime, setLastActivityTime] = useState(null)
  const idleTimeoutRef = useRef(null)
  const releaseTimeoutRef = useRef(null)
  const [removeDialog, setRemoveDialog] = useState({
    isOpen: false,
    coordinator: null
  })
  const [removingCoordinatorId, setRemovingCoordinatorId] = useState(null)
  const [successDialog, setSuccessDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    details: null
  })
  // These were originally used for a custom ConfirmDialog.
  // We now use SweetAlert2 for confirmations, but keep the state
  // structure in case it's needed for future UI refactors.
  const [createConfirmDialog, setCreateConfirmDialog] = useState({
    isOpen: false,
    formData: null
  })
  const [updateConfirmDialog, setUpdateConfirmDialog] = useState({
    isOpen: false,
    formData: null,
    coordinator: null
  })
  const [openMenuId, setOpenMenuId] = useState(null)

  // Define fetch functions using useCallback
  const fetchUserData = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        setLoading(false)
        return
      }

      const response = await axios.get('http://localhost:5000/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      })

      if (response.data.role !== 'aru') {
        setError('Unauthorized access')
        setLoading(false)
        return
      }

      setUser(response.data)
      setLoading(false)
    } catch (err) {
      console.error('Error fetching user data:', err)
      if (err.response?.status === 401 || err.response?.status === 403) {
        setError('Authentication failed')
      } else {
        setError('Failed to load user data')
      }
      setLoading(false)
    }
  }, [])

  const fetchCourseCoordinators = useCallback(async () => {
    try {
      setLoadingCoordinators(true)
      const token = localStorage.getItem('token')
      if (!token) return

      const response = await axios.get('http://localhost:5000/api/admin/course-coordinators', {
        headers: { Authorization: `Bearer ${token}` }
      })

      setCourseCoordinators(response.data.courseCoordinators || [])
    } catch (err) {
      console.error('Error fetching course coordinators:', err)
      if (err.response?.status === 401) {
        setError('Authentication failed')
      } else {
        setError('Failed to load course coordinators')
      }
    } finally {
      setLoadingCoordinators(false)
    }
  }, [])

  const fetchCourses = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) return

      const response = await axios.get('http://localhost:5000/api/admin/courses', {
        headers: { Authorization: `Bearer ${token}` }
      })

      setCourses(response.data.courses || [])
    } catch (err) {
      console.error('Error fetching courses:', err)
      toast.show('Failed to load courses', 'error')
    }
  }, [toast])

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
      setCourseCoordinators([])
      setCourses([])
      setUnreadCount(0)
      setEditingCoordinator(null)
      setLockInfo(null)
      setFormData({ email: '', password: '', firstName: '', middleInitial: '', lastName: '', courseId: '', courseIds: [], sendEmail: true })
      setEditFormData({ email: '', password: '', firstName: '', middleInitial: '', lastName: '', courseId: '', isActive: true })
      setError(null)
      setLoading(true)
      // Refetch data for new account
      fetchUserData()
      fetchUnreadCount()
      fetchCourses()
    },
    () => {
      // User logged out - clear state
      setUser(null)
      setCourseCoordinators([])
      setCourses([])
      setEditingCoordinator(null)
      navigate('/aru/login')
    }
  )

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
      fetchUserData()
      fetchUnreadCount()
      fetchCourses()
    } else {
      setLoading(false)
    }
  }, [fetchUserData, fetchUnreadCount, fetchCourses])

  useEffect(() => {
    if (user) {
      fetchCourseCoordinators()
    }
  }, [user, fetchCourseCoordinators])

  // Cleanup on unmount - release any active locks
  useEffect(() => {
    return () => {
      if (editingCoordinator?.id) {
        releaseLock(editingCoordinator.id).catch(console.error)
      }
      if (lockCheckInterval) {
        clearInterval(lockCheckInterval)
      }
      if (idleTimeoutRef.current) {
        clearTimeout(idleTimeoutRef.current)
      }
      if (releaseTimeoutRef.current) {
        clearTimeout(releaseTimeoutRef.current)
      }
    }
  }, [editingCoordinator, lockCheckInterval])

  // Idle timeout detection - auto-release lock after 30 seconds of inactivity
  useEffect(() => {
    if (!editingCoordinator || !lockInfo || lockInfo.isOwnedByOther) {
      // Clear idle timeout if not editing or lock is held by another user
      if (idleTimeoutRef.current) {
        clearTimeout(idleTimeoutRef.current)
        idleTimeoutRef.current = null
      }
      if (releaseTimeoutRef.current) {
        clearTimeout(releaseTimeoutRef.current)
        releaseTimeoutRef.current = null
      }
      setIdleWarningShown(false)
      setLastActivityTime(null)
      return
    }

    // Reset activity time when editing starts
    if (!lastActivityTime) {
      setLastActivityTime(Date.now())
    }

    // Activity tracking function - resets idle timer on any user activity
    const resetIdleTimer = () => {
      setLastActivityTime(Date.now())
      setIdleWarningShown(false)

      // Clear existing timeouts
      if (idleTimeoutRef.current) {
        clearTimeout(idleTimeoutRef.current)
        idleTimeoutRef.current = null
      }
      if (releaseTimeoutRef.current) {
        clearTimeout(releaseTimeoutRef.current)
        releaseTimeoutRef.current = null
      }

      // Set new timeout for 30 seconds
      idleTimeoutRef.current = setTimeout(() => {
        // Show warning first
        toast.show('You have been idle for 30 seconds. Lock will be released in 5 seconds...', 'warning')
        setIdleWarningShown(true)

        // Release lock after 5 more seconds (35 seconds total)
        releaseTimeoutRef.current = setTimeout(async () => {
          if (editingCoordinator?.id) {
            await releaseLock(editingCoordinator.id)
            toast.show('Edit lock released due to inactivity. Other users can now edit this record.', 'info')

            // Close edit form
            if (lockCheckInterval) {
              clearInterval(lockCheckInterval)
              setLockCheckInterval(null)
            }
            setEditingCoordinator(null)
            setLockInfo(null)
            setEditFormData({ email: '', password: '', firstName: '', middleInitial: '', lastName: '', courseId: '', courseIds: [], isActive: true })
            setEditFormErrors({})
            setIdleWarningShown(false)
            setLastActivityTime(null)
          }
        }, 5000) // 5 seconds warning
      }, 30000) // 30 seconds idle timeout
    }

    // Set up activity listeners
    const activityEvents = ['mousedown', 'mousemove', 'keypress', 'keydown', 'scroll', 'touchstart', 'click']

    activityEvents.forEach(event => {
      window.addEventListener(event, resetIdleTimer, { passive: true })
    })

    // Initial timer setup
    resetIdleTimer()

    // Cleanup
    return () => {
      activityEvents.forEach(event => {
        window.removeEventListener(event, resetIdleTimer)
      })
      if (idleTimeoutRef.current) {
        clearTimeout(idleTimeoutRef.current)
        idleTimeoutRef.current = null
      }
      if (releaseTimeoutRef.current) {
        clearTimeout(releaseTimeoutRef.current)
        releaseTimeoutRef.current = null
      }
    }
  }, [editingCoordinator, lockInfo, lockCheckInterval, toast])


  // Group courses by college and level
  const groupedCourses = courses.reduce((acc, course) => {
    const college = course.collegeName || 'Other'
    const level = course.level || 'Undergraduate'
    const key = `${college}|${level}`

    if (!acc[key]) {
      acc[key] = {
        college,
        level,
        courses: []
      }
    }
    acc[key].courses.push(course)
    return acc
  }, {})

  // Sort grouped courses
  const sortedGroups = Object.values(groupedCourses).sort((a, b) => {
    if (a.college !== b.college) {
      return a.college.localeCompare(b.college)
    }
    // Postgraduate comes before Undergraduate
    if (a.level !== b.level) {
      return a.level === 'Postgraduate' ? -1 : 1
    }
    return 0
  })


  // Helper function to format full name
  const formatFullName = (coordinator) => {
    const parts = []
    if (coordinator.firstName) parts.push(coordinator.firstName)
    if (coordinator.middleInitial) parts.push(coordinator.middleInitial + '.')
    if (coordinator.lastName) parts.push(coordinator.lastName)
    return parts.length > 0 ? parts.join(' ') : 'N/A'
  }

  // Helper function to get coordinator name for dialogs
  const getCoordinatorName = (coordinator) => {
    if (!coordinator) return ''
    const name = formatFullName(coordinator)
    return name !== 'N/A' ? ` (${name})` : ''
  }

  const getSuccessDialogMessage = () => {
    if (!successDialog.details) {
      return successDialog.message
    }

    const { name, email, courseName, collegeName, emailSent, emailError } = successDialog.details
    return (
      <div style={{ fontSize: '14px', lineHeight: 1.6 }}>
        <p style={{ marginTop: 0 }}>{successDialog.message}</p>
        <ul style={{ paddingLeft: '18px', marginBottom: '10px' }}>
          <li><strong>Name:</strong> {name}</li>
          <li><strong>Email:</strong> {email}</li>
          <li><strong>Course:</strong> {courseName}</li>
          <li><strong>College:</strong> {collegeName}</li>
          <li><strong>Email Status:</strong> {emailSent ? 'Invitation email sent' : emailError ? `Email failed (${emailError})` : 'Email not sent'}</li>
        </ul>
        <p style={{ fontStyle: 'italic', color: '#666' }}>
          {emailSent ? 'The coordinator can now log in using the emailed credentials.' : 'Share the credentials manually to complete account onboarding.'}
        </p>
        {!emailSent && (
          <p style={{ marginTop: '12px', color: '#dc2626', fontSize: '13px' }}>
            <strong>Action Needed:</strong> Verify SMTP credentials under EMAIL_HOST/EMAIL_USER/EMAIL_PASS and check the backend log for details. The error above comes directly from the mail provider.
          </p>
        )}
      </div>
    )
  }

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }))
    // Clear error for this field
    if (formErrors[name]) {
      setFormErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors[name]
        return newErrors
      })
    }
  }

  const validateForm = () => {
    const errors = {}
    if (!formData.email.trim()) {
      errors.email = 'Email is required'
    } else {
      const emailValidation = validateEmail(formData.email)
      if (!emailValidation.isValid) {
        errors.email = emailValidation.error
      }
    }
    if (!formData.firstName.trim()) {
      errors.firstName = 'First name is required'
    }
    if (!formData.lastName.trim()) {
      errors.lastName = 'Last name is required'
    }
    if (formData.middleInitial && formData.middleInitial.length > 1) {
      errors.middleInitial = 'Middle initial must be a single character'
    }
    if (!formData.courseId && (!formData.courseIds || formData.courseIds.length === 0)) {
      errors.courseId = 'At least one course must be selected'
    } else if (formData.courseIds && formData.courseIds.length > 0) {
      // Validate all selected courses belong to same college
      const selectedCourses = courses.filter(c => formData.courseIds.includes(c._id))
      if (selectedCourses.length > 0) {
        const collegeNames = [...new Set(selectedCourses.map(c => c.collegeName))]
        if (collegeNames.length > 1) {
          errors.courseId = 'All courses must belong to the same department/college'
        }
      }
    }
    if (formData.password && formData.password.length < 6) {
      errors.password = 'Password must be at least 6 characters'
    }
    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    // SweetAlert2 confirmation before creating
    const selectedCourse = courses.find(c => c._id === formData.courseId)
    const courseInfo = selectedCourse
      ? ` for ${selectedCourse.courseName} (${selectedCourse.collegeName})`
      : ''

    const result = await Swal.fire({
      icon: 'question',
      title: 'Create Course Coordinator',
      text: `Are you sure you want to create a new course coordinator account for ${formData.email} (${formData.firstName} ${formData.middleInitial ? formData.middleInitial + '. ' : ''}${formData.lastName})${courseInfo}?`,
      showCancelButton: true,
      confirmButtonText: 'Create',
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

    // Call create handler directly with current form data
    await handleCreateConfirm(formData)
  }

  const handleCreateConfirm = async (overrideFormData) => {
    const formDataToUse = overrideFormData || createConfirmDialog.formData
    setCreateConfirmDialog({ isOpen: false, formData: null })

    try {
      setFormLoading(true)
      const token = localStorage.getItem('token')
      if (!token) {
        return
      }

      if (!formDataToUse) {
        return
      }
      const payload = {
        email: formDataToUse.email.trim(),
        firstName: formDataToUse.firstName.trim(),
        lastName: formDataToUse.lastName.trim(),
        middleInitial: formDataToUse.middleInitial ? formDataToUse.middleInitial.trim() : '',
        sendEmail: formDataToUse.sendEmail
      }

      // If courseIds array is provided and has items, use it; otherwise use courseId
      if (formDataToUse.courseIds && formDataToUse.courseIds.length > 0) {
        payload.courseIds = formDataToUse.courseIds
      } else if (formDataToUse.courseId) {
        payload.courseId = formDataToUse.courseId
      }

      if (formDataToUse.password) {
        payload.password = formDataToUse.password
      }

      const response = await axios.post(
        'http://localhost:5000/api/admin/create-course-coordinator',
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      )

      // Verify response includes expected data
      if (response.data && response.data.success && response.data.user) {
        const selectedCourse = courses.find(c => c._id === formDataToUse.courseId)

        // Reset form
        setFormData({
          email: '',
          password: '',
          firstName: '',
          middleInitial: '',
          lastName: '',
          courseId: '',
          courseIds: [],
          sendEmail: true
        })
        setShowCreateForm(false)
        setFormErrors({})

        // Show success message
        const { message, emailSent, emailError } = response.data
        toast.show(
          emailSent
            ? (message || 'Course Coordinator created and invitation email sent successfully')
            : emailError
              ? `${message || 'Course Coordinator created but email failed to send'} (${emailError})`
              : (message || 'Course Coordinator created successfully'),
          emailSent ? 'success' : 'warning'
        )

        const formattedName = `${formDataToUse.firstName?.trim() || ''}${formDataToUse.middleInitial ? ` ${formDataToUse.middleInitial.trim()}.` : ''} ${formDataToUse.lastName?.trim() || ''}`.trim()
        setSuccessDialog({
          isOpen: true,
          title: 'Course Coordinator Created',
          message: emailSent
            ? 'Invitation email was sent successfully.'
            : emailError
              ? 'Account created, but the email failed to send. Please share the credentials manually.'
              : 'Account created successfully.',
          details: {
            name: formattedName || 'N/A',
            email: formDataToUse.email.trim(),
            courseName: selectedCourse?.courseName || 'N/A',
            collegeName: selectedCourse?.collegeName || 'N/A',
            emailSent,
            emailError: emailError || null
          }
        })

        // Update list immediately with the new coordinator from response (optimistic update)
        const newCoordinator = {
          id: response.data.user.id,
          email: response.data.user.email,
          role: response.data.user.role,
          isActive: response.data.user.isActive,
          createdAt: response.data.user.createdAt,
          firstName: response.data.user.firstName || '',
          lastName: response.data.user.lastName || '',
          middleInitial: response.data.user.middleInitial || '',
          course: response.data.user.course || null,
          courses: response.data.user.courses || []
        }

        // Add to list immediately for instant display
        setCourseCoordinators(prev => [newCoordinator, ...prev])

        // Automatically refresh from database to ensure we have the absolute latest data
        try {
          await fetchCourseCoordinators()
        } catch (refreshError) {
          console.error('Error refreshing course coordinators list:', refreshError)
          // Data is already displayed from optimistic update, so continue
        }
      } else {
        throw new Error('Invalid response from server')
      }
    } catch (err) {
      console.error('Error creating course coordinator:', err)
      let errorMessage = err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Failed to create course coordinator'

      // Enhanced error message for course already assigned
      if (err.response?.data?.error === 'COURSE_ALREADY_ASSIGNED') {
        const existingCoordinator = err.response?.data?.existingCoordinator
        errorMessage = `Course already has an active coordinator assigned: ${existingCoordinator?.name || existingCoordinator?.email || 'Unknown'}. Please remove the existing coordinator first or assign a different course.`
      }

      toast.show(errorMessage, 'error')

      // Set form errors if any
      if (err.response?.data?.errors) {
        const errors = {}
        err.response.data.errors.forEach(error => {
          errors[error.param] = error.msg
        })
        setFormErrors(errors)
      }
    } finally {
      setFormLoading(false)
    }
  }

  const handleCreateCancel = () => {
    setCreateConfirmDialog({ isOpen: false, formData: null })
  }

  const handleRefresh = async () => {
    await Promise.all([
      fetchCourseCoordinators(),
      fetchCourses()
    ])
  }

  // Acquire lock for editing a course coordinator
  const acquireLock = async (coordinatorId) => {
    try {
      setAcquiringLock(true)
      const token = localStorage.getItem('token')
      if (!token) return false

      const response = await axios.post(
        `http://localhost:5000/api/admin/course-coordinators/${coordinatorId}/lock`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      )

      if (response.data && response.data.success) {
        setLockInfo(response.data.lock)
        return true
      }
      return false
    } catch (err) {
      console.error('Error acquiring lock:', err)
      if (err.response?.status === 409) {
        // Lock held by another user or same user in another tab
        const lockData = err.response?.data?.lock
        const errorType = err.response?.data?.error

        if (errorType === 'LOCK_HELD_BY_SAME_USER') {
          // Same user trying to edit in another tab
          setLockInfo({ ...lockData, isOwnedByOther: true, isSameUser: true })
          toast.show(
            'This record is already being edited in another tab or window. Please close other tabs or wait for the lock to expire.',
            'warning'
          )
        } else if (lockData) {
          // Different user has the lock
          setLockInfo({ ...lockData, isOwnedByOther: true, isSameUser: false })
          toast.show(
            `${lockData.ownerName || 'Another user'} is currently editing this item.`,
            'warning'
          )
        } else {
          toast.show('This record is currently being edited by another user.', 'warning')
        }
      } else {
        toast.show('Failed to acquire edit lock', 'error')
      }
      return false
    } finally {
      setAcquiringLock(false)
    }
  }

  // Release lock for a course coordinator
  // This is called automatically - no manual unlock button needed
  // Locks are released when: user saves, cancels, closes modal, or component unmounts
  const releaseLock = async (coordinatorId) => {
    try {
      const token = localStorage.getItem('token')
      if (!token) return

      await axios.delete(
        `http://localhost:5000/api/admin/course-coordinators/${coordinatorId}/lock`,
        { headers: { Authorization: `Bearer ${token}` } }
      )
      setLockInfo(null)
    } catch (err) {
      console.error('Error releasing lock:', err)
      // Don't show error toast for lock release failures - it's not critical
    }
  }

  // Check lock status periodically
  const checkLockStatus = async (coordinatorId) => {
    try {
      const token = localStorage.getItem('token')
      if (!token) return

      const response = await axios.get(
        `http://localhost:5000/api/admin/course-coordinators/${coordinatorId}/lock`,
        { headers: { Authorization: `Bearer ${token}` } }
      )

      if (response.data && response.data.locked) {
        const lock = response.data.lock
        // Check if lock is owned by current user
        // ownerId from backend is a string representation of ObjectId
        const currentUserId = user?.id
        const lockOwnerId = typeof lock.ownerId === 'string' ? lock.ownerId : lock.ownerId?.toString()

        if (lockOwnerId && currentUserId && lockOwnerId !== currentUserId.toString()) {
          // Lock is held by another user
          setLockInfo({ ...lock, isOwnedByOther: true })
          toast.show(
            `${lock.ownerName || 'Another user'} is currently editing this item.`,
            'warning'
          )
        } else {
          // Lock is owned by current user or no user info available
          setLockInfo({ ...lock, isOwnedByOther: false })
        }
      } else {
        // No active lock
        if (lockInfo && !lockInfo.isOwnedByOther) {
          // Lock expired while editing
          toast.show('Edit lock has expired. Please save your changes or cancel.', 'warning')
        }
        setLockInfo(null)
      }
    } catch (err) {
      console.error('Error checking lock status:', err)
    }
  }

  const handleEditClick = async (coordinator) => {
    setOpenMenuId(null) // Close menu

    // First check if record is locked by someone else
    await checkLockStatus(coordinator.id)

    // Try to acquire lock
    const lockAcquired = await acquireLock(coordinator.id)

    if (!lockAcquired && lockInfo?.isOwnedByOther) {
      // Lock is held by another user, don't open edit form
      return
    }

    // Get courseIds from coordinator (use courses array if exists, otherwise fall back to course)
    const coordinatorCourseIds = coordinator.courses && coordinator.courses.length > 0
      ? coordinator.courses.map(c => c.id)
      : coordinator.course?.id ? [coordinator.course.id] : []

    setEditFormData({
      email: coordinator.email || '',
      password: '',
      firstName: coordinator.firstName || '',
      middleInitial: coordinator.middleInitial || '',
      lastName: coordinator.lastName || '',
      courseId: coordinator.course?.id || '',
      courseIds: coordinatorCourseIds,
      isActive: coordinator.isActive
    })
    setEditingCoordinator(coordinator)
    setEditFormErrors({})

    // Start polling for lock status every 5 seconds
    const interval = setInterval(() => {
      if (coordinator.id) {
        checkLockStatus(coordinator.id)
      }
    }, 5000)
    setLockCheckInterval(interval)
  }

  const handleEditInputChange = (e) => {
    const { name, value, type, checked } = e.target
    setEditFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }))
    // Clear error for this field
    if (editFormErrors[name]) {
      setEditFormErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors[name]
        return newErrors
      })
    }
    // Reset idle timer on input activity
    setLastActivityTime(Date.now())
    setIdleWarningShown(false)
  }

  const validateEditForm = () => {
    const errors = {}
    if (!editFormData.email.trim()) {
      errors.email = 'Email is required'
    } else {
      const emailValidation = validateEmail(editFormData.email)
      if (!emailValidation.isValid) {
        errors.email = emailValidation.error
      }
    }
    if (editFormData.password && editFormData.password.length < 6) {
      errors.password = 'Password must be at least 6 characters'
    }
    if (!editFormData.firstName.trim()) {
      errors.firstName = 'First name is required'
    }
    if (!editFormData.lastName.trim()) {
      errors.lastName = 'Last name is required'
    }
    if (editFormData.middleInitial && editFormData.middleInitial.length > 1) {
      errors.middleInitial = 'Middle initial must be a single character'
    }
    if (!editFormData.courseId && (!editFormData.courseIds || editFormData.courseIds.length === 0)) {
      errors.courseId = 'At least one course must be selected'
    } else if (editFormData.courseIds && editFormData.courseIds.length > 0) {
      // Validate all selected courses belong to same college
      const selectedCourses = courses.filter(c => editFormData.courseIds.includes(c._id))
      if (selectedCourses.length > 0) {
        const collegeNames = [...new Set(selectedCourses.map(c => c.collegeName))]
        if (collegeNames.length > 1) {
          errors.courseId = 'All courses must belong to the same department/college'
        }
      }
    }
    setEditFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleEditSubmit = async (e) => {
    e.preventDefault()

    if (!validateEditForm()) {
      return
    }

    // SweetAlert2 confirmation before updating
    const selectedCourse = courses.find(c => c._id === editFormData.courseId)
    const courseInfo = selectedCourse
      ? `${selectedCourse.courseName} (${selectedCourse.collegeName})`
      : 'selected course'
    const passwordChange = editFormData.password ? ' Password will be updated.' : ''

    const result = await Swal.fire({
      icon: 'question',
      title: 'Update Course Coordinator',
      text: `Are you sure you want to update the course coordinator account for ${editFormData.email} (${editFormData.firstName} ${editFormData.middleInitial ? editFormData.middleInitial + '. ' : ''}${editFormData.lastName})? Changes will be saved to the database, including assignment to ${courseInfo}.${passwordChange}`,
      showCancelButton: true,
      confirmButtonText: 'Update',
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

    // Call update handler directly with current edit data
    await handleUpdateConfirm(editFormData, editingCoordinator)
  }

  const handleUpdateConfirm = async (overrideFormData, overrideCoordinator) => {
    const formDataToUse = overrideFormData || updateConfirmDialog.formData
    const coordinatorToUpdate = overrideCoordinator || updateConfirmDialog.coordinator
    setUpdateConfirmDialog({ isOpen: false, formData: null, coordinator: null })

    try {
      setEditFormLoading(true)
      const token = localStorage.getItem('token')
      if (!token) {
        return
      }

      if (!formDataToUse || !coordinatorToUpdate) {
        return
      }
      const payload = {
        email: formDataToUse.email.trim(),
        isActive: formDataToUse.isActive,
        firstName: formDataToUse.firstName.trim(),
        lastName: formDataToUse.lastName.trim(),
        middleInitial: formDataToUse.middleInitial ? formDataToUse.middleInitial.trim() : ''
      }

      // If courseIds array is provided and has items, use it; otherwise use courseId
      if (formDataToUse.courseIds && formDataToUse.courseIds.length > 0) {
        payload.courseIds = formDataToUse.courseIds
      } else if (formDataToUse.courseId) {
        payload.courseId = formDataToUse.courseId
      }

      // Only include password if it's provided
      if (formDataToUse.password && formDataToUse.password.trim()) {
        payload.password = formDataToUse.password
      }

      const response = await axios.put(
        `http://localhost:5000/api/admin/course-coordinators/${coordinatorToUpdate.id}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      )

      // Verify response includes expected data
      if (response.data && response.data.success && response.data.coordinator) {
        // Immediately release lock after successful save so other users can edit right away
        const coordinatorId = coordinatorToUpdate.id
        await releaseLock(coordinatorId)

        // Cleanup UI state
        if (lockCheckInterval) {
          clearInterval(lockCheckInterval)
          setLockCheckInterval(null)
        }
        setEditingCoordinator(null)
        setLockInfo(null)
        setEditFormData({ email: '', password: '', firstName: '', middleInitial: '', lastName: '', courseId: '', courseIds: [], isActive: true })
        setEditFormErrors({})

        // Show success message
        const { message, emailSent, emailError } = response.data
        toast.show(
          emailSent
            ? (message || 'Course Coordinator updated and email sent successfully')
            : emailError
              ? `${message || 'Course Coordinator updated but email failed to send'} (${emailError})`
              : (message || 'Course Coordinator updated successfully'),
          emailSent ? 'success' : 'warning'
        )

        // Update the coordinator in the list immediately with data from database response (optimistic update)
        const updatedCoordinator = {
          id: response.data.coordinator.id,
          email: response.data.coordinator.email,
          role: response.data.coordinator.role,
          isActive: response.data.coordinator.isActive,
          createdAt: response.data.coordinator.createdAt,
          firstName: response.data.coordinator.firstName || '',
          lastName: response.data.coordinator.lastName || '',
          middleInitial: response.data.coordinator.middleInitial || '',
          course: response.data.coordinator.course || null,
          courses: response.data.coordinator.courses || []
        }

        // Update the list immediately with database response data
        setCourseCoordinators(prev =>
          prev.map(cc => cc.id === updatedCoordinator.id ? updatedCoordinator : cc)
        )

        // Automatically refresh from database to ensure we have the absolute latest data
        try {
          await fetchCourseCoordinators()
        } catch (refreshError) {
          console.error('Error refreshing course coordinators list:', refreshError)
          // Data is already displayed from optimistic update, so continue
        }
      } else {
        throw new Error('Invalid response from server')
      }
    } catch (err) {
      console.error('Error updating course coordinator:', err)
      let errorMessage = err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'Failed to update course coordinator'

      // Handle lock conflict
      if (err.response?.status === 409 && err.response?.data?.error === 'LOCK_HELD_BY_OTHER') {
        const lockData = err.response?.data?.lock
        if (lockData) {
          setLockInfo({ ...lockData, isOwnedByOther: true })
          errorMessage = `This record is currently being edited by ${lockData.ownerName || 'another user'}. Please wait until they finish editing.`
        } else {
          errorMessage = 'This record is currently being edited by another user. Please wait until they finish editing.'
        }
      }

      // Enhanced error message for course already assigned
      if (err.response?.data?.error === 'COURSE_ALREADY_ASSIGNED') {
        const existingCoordinator = err.response?.data?.existingCoordinator
        errorMessage = `Course already has an active coordinator assigned: ${existingCoordinator?.name || existingCoordinator?.email || 'Unknown'}. Please remove the existing coordinator first or assign a different course.`
      }

      // Inline sign when email is already in use
      if (err.response?.data?.error === 'DUPLICATE_EMAIL') {
        setEditFormErrors(prev => ({
          ...prev,
          email: 'This email address is already in use by another account'
        }))
      }

      toast.show(errorMessage, 'error')

      // Set form errors if any (validationResult from backend)
      if (err.response?.data?.errors) {
        const errors = {}
        err.response.data.errors.forEach(error => {
          errors[error.param] = error.msg
        })
        setEditFormErrors(prev => ({ ...prev, ...errors }))
      }

      // If update failed due to non-lock errors, keep the lock so user can retry
      // Lock will be released on cancel or when component unmounts
    } finally {
      setEditFormLoading(false)
    }
  }

  const handleUpdateCancel = () => {
    setUpdateConfirmDialog({ isOpen: false, formData: null, coordinator: null })
  }

  // Cleanup function to automatically release lock and clear interval
  // Called when user cancels edit or closes the modal
  // Lock is released immediately so other users can edit right away
  const cleanupEdit = async () => {
    if (editingCoordinator?.id) {
      await releaseLock(editingCoordinator.id)
    }
    if (lockCheckInterval) {
      clearInterval(lockCheckInterval)
      setLockCheckInterval(null)
    }
    if (idleTimeoutRef.current) {
      clearTimeout(idleTimeoutRef.current)
      idleTimeoutRef.current = null
    }
    if (releaseTimeoutRef.current) {
      clearTimeout(releaseTimeoutRef.current)
      releaseTimeoutRef.current = null
    }
    setEditingCoordinator(null)
    setLockInfo(null)
    setEditFormData({ email: '', password: '', firstName: '', middleInitial: '', lastName: '', courseId: '', isActive: true })
    setEditFormErrors({})
    setIdleWarningShown(false)
    setLastActivityTime(null)
  }

  const handleRemoveClick = (coordinator) => {
    setOpenMenuId(null) // Close menu

    // SweetAlert2 confirmation before removing
    Swal.fire({
      icon: 'warning',
      title: 'Remove Course Coordinator',
      text: `Are you sure you want to remove the course coordinator account for ${coordinator.email}${getCoordinatorName(coordinator)}? This action cannot be undone and the coordinator will lose access immediately.`,
      showCancelButton: true,
      confirmButtonText: 'Remove',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      customClass: {
        popup: 'swal-popup',
        title: 'swal-title',
        confirmButton: 'swal-btn swal-btn--danger',
        cancelButton: 'swal-btn swal-btn--secondary'
      }
    }).then(async (result) => {
      if (!result.isConfirmed) {
        return
      }

      // Call remove handler directly with the selected coordinator
      await handleRemoveConfirm(coordinator)
    })
  }

  const handleRemoveConfirm = async (overrideCoordinator) => {
    if (removingCoordinatorId) return
    const coordinatorToRemove = overrideCoordinator || removeDialog.coordinator
    if (!coordinatorToRemove) return

    setRemoveDialog({ isOpen: false, coordinator: null })

    try {
      setRemovingCoordinatorId(coordinatorToRemove.id)
      const token = localStorage.getItem('token')
      if (!token) return

      await axios.delete(
        `http://localhost:5000/api/admin/course-coordinators/${coordinatorToRemove.id}`,
        { headers: { Authorization: `Bearer ${token}` } }
      )

      toast.show('Course coordinator removed successfully', 'success')

      setCourseCoordinators(prev => prev.filter(cc => cc.id !== coordinatorToRemove.id))
    } catch (err) {
      console.error('Error removing course coordinator:', err)
      toast.show(err.response?.data?.message || 'Failed to remove course coordinator', 'error')
    } finally {
      setRemovingCoordinatorId(null)
    }
  }

  const handleRemoveCancel = () => {
    setRemoveDialog({ isOpen: false, coordinator: null })
  }

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      // Check if click is outside any menu dropdown
      const menuDropdown = event.target.closest('.action-menu-dropdown')
      const menuButton = event.target.closest('.menu-toggle-btn')
      
      if (!menuDropdown && !menuButton) {
        setOpenMenuId(null)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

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
      activeItem="/aru/course-coordinators"
      headerTitle="BUKSU: ARU"
      sidebarTitle="Alumni Coordination Hub"
      sidebarSubtitle="Administrative Dashboard"
      userEmail={user?.email}
      loading={loading || loadingCoordinators}
    >
      <div className="dashboard-content">
        <div className="welcome-section">
          <h2>Course Coordinator Account Management</h2>
          <p>Create and manage course coordinator accounts</p>
        </div>

        {error && (
          <div className="alert alert-error">{error}</div>
        )}

        {/* Statistics Summary Cards */}
        {!loading && (
          <div className="dashboard-cards" style={{ marginBottom: '30px' }}>
            <div className="dashboard-card">
              <div className="card-icon">👨‍🏫</div>
              <h3>Total Coordinators</h3>
              <p className="stat-number">{courseCoordinators.length}</p>
              <p>Course coordinators in the system</p>
            </div>
          </div>
        )}

        {/* Create Course Coordinator Form */}
        <div className="info-card" style={{ marginBottom: '20px', padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showCreateForm ? '12px' : '0' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>Create New Course Coordinator</h3>
            <button
              onClick={() => setShowCreateForm(!showCreateForm)}
              className="card-button"
              style={{ width: 'auto', minWidth: '140px', padding: '8px 16px', fontSize: '13px' }}
            >
              {showCreateForm ? '✖️ Cancel' : <><span style={{ color: 'white' }}>+</span> Create Coordinator</>}
            </button>
          </div>

          {showCreateForm && (
            <form onSubmit={handleSubmit} style={{ marginTop: '12px' }}>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div>
                  <label htmlFor="email" style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Email Address <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    placeholder="coordinator@example.com"
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      border: `1px solid ${formErrors.email ? '#dc2626' : '#ddd'}`,
                      borderRadius: '4px',
                      fontSize: '13px'
                    }}
                    required
                  />
                  {formErrors.email && (
                    <div style={{ color: '#dc2626', fontSize: '11px', marginTop: '3px' }}>
                      {formErrors.email}
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 1fr', gap: '15px' }}>
                  <div>
                    <label htmlFor="firstName" style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                      First Name <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <input
                      type="text"
                      id="firstName"
                      name="firstName"
                      value={formData.firstName}
                      onChange={handleInputChange}
                      placeholder="John"
                      style={{
                        width: '100%',
                        padding: '10px',
                        border: `1px solid ${formErrors.firstName ? '#dc2626' : '#ddd'}`,
                        borderRadius: '6px',
                        fontSize: '14px'
                      }}
                      required
                    />
                    {formErrors.firstName && (
                      <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                        {formErrors.firstName}
                      </div>
                    )}
                  </div>
                  <div>
                    <label htmlFor="middleInitial" style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                      M.I.
                    </label>
                    <input
                      type="text"
                      id="middleInitial"
                      name="middleInitial"
                      value={formData.middleInitial}
                      onChange={handleInputChange}
                      placeholder="D"
                      maxLength={1}
                      style={{
                        width: '100%',
                        padding: '10px',
                        border: `1px solid ${formErrors.middleInitial ? '#dc2626' : '#ddd'}`,
                        borderRadius: '6px',
                        fontSize: '14px',
                        textTransform: 'uppercase'
                      }}
                    />
                    {formErrors.middleInitial && (
                      <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                        {formErrors.middleInitial}
                      </div>
                    )}
                  </div>
                  <div>
                    <label htmlFor="lastName" style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                      Last Name <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <input
                      type="text"
                      id="lastName"
                      name="lastName"
                      value={formData.lastName}
                      onChange={handleInputChange}
                      placeholder="Doe"
                      style={{
                        width: '100%',
                        padding: '10px',
                        border: `1px solid ${formErrors.lastName ? '#dc2626' : '#ddd'}`,
                        borderRadius: '6px',
                        fontSize: '14px'
                      }}
                      required
                    />
                    {formErrors.lastName && (
                      <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                        {formErrors.lastName}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="courseIds" style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Assign Course(s) <span style={{ color: '#dc2626' }}>*</span>
                    <span style={{ fontSize: '11px', fontWeight: 'normal', color: '#666', marginLeft: '6px' }}>
                      (Select multiple courses from the same department/college)
                    </span>
                  </label>
                  <div style={{
                    border: `1px solid ${formErrors.courseId ? '#dc2626' : '#ddd'}`,
                    borderRadius: '4px',
                    padding: '8px',
                    maxHeight: '200px',
                    overflowY: 'auto',
                    background: 'white'
                  }}>
                    {sortedGroups.map((group, groupIndex) => {
                      // Filter courses based on selected courses' college
                      let availableCourses = group.courses
                      if (formData.courseIds && formData.courseIds.length > 0) {
                        const selectedCourse = courses.find(c => formData.courseIds.includes(c._id))
                        if (selectedCourse) {
                          // Only show courses from the same college as the first selected course
                          availableCourses = group.courses.filter(c => c.collegeName === selectedCourse.collegeName)
                        }
                      }
                      
                      if (availableCourses.length === 0) return null
                      
                      return (
                        <div key={`${group.college}-${group.level}-${groupIndex}`} style={{ marginBottom: '12px' }}>
                          <div style={{ fontWeight: '600', fontSize: '12px', marginBottom: '6px', color: '#555' }}>
                            {group.college} - {group.level}
                          </div>
                          {availableCourses.map(course => {
                            const isChecked = formData.courseIds && formData.courseIds.includes(course._id)
                            return (
                              <label
                                key={course._id}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  padding: '4px 0',
                                  cursor: 'pointer',
                                  fontSize: '13px'
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    const newCourseIds = e.target.checked
                                      ? [...(formData.courseIds || []), course._id]
                                      : (formData.courseIds || []).filter(id => id !== course._id)
                                    setFormData(prev => ({
                                      ...prev,
                                      courseIds: newCourseIds,
                                      courseId: newCourseIds.length === 1 ? newCourseIds[0] : '' // Keep courseId for backward compatibility
                                    }))
                                    // Clear error
                                    if (formErrors.courseId) {
                                      setFormErrors(prev => {
                                        const newErrors = { ...prev }
                                        delete newErrors.courseId
                                        return newErrors
                                      })
                                    }
                                  }}
                                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                                />
                                <span>{course.courseName}</span>
                              </label>
                            )
                          })}
                        </div>
                      )
                    })}
                  </div>
                  {formErrors.courseId && (
                    <div style={{ color: '#dc2626', fontSize: '11px', marginTop: '3px' }}>
                      {formErrors.courseId}
                    </div>
                  )}
                  {formData.courseIds && formData.courseIds.length > 0 && (
                    <div style={{ color: '#155724', fontSize: '11px', marginTop: '3px' }}>
                      {formData.courseIds.length} course{formData.courseIds.length !== 1 ? 's' : ''} selected
                    </div>
                  )}
                  {courses.length === 0 && (
                    <div style={{
                      color: '#856404',
                      fontSize: '11px',
                      marginTop: '3px',
                      padding: '8px',
                      background: '#fff3cd',
                      borderRadius: '4px',
                      border: '1px solid #ffc107'
                    }}>
                      <strong>No courses available.</strong> Please ensure courses are seeded in the database.
                    </div>
                  )}
                  {courses.length > 0 && (
                    <div style={{ color: '#155724', fontSize: '11px', marginTop: '3px' }}>
                      {courses.length} course{courses.length !== 1 ? 's' : ''} available
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="password" style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Password (Optional)
                    <span style={{ fontSize: '11px', fontWeight: 'normal', color: '#666', marginLeft: '6px' }}>
                      (Leave empty to auto-generate)
                    </span>
                  </label>
                  <input
                    type="password"
                    id="password"
                    name="password"
                    value={formData.password}
                    onChange={handleInputChange}
                    placeholder="Leave empty to auto-generate"
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      border: `1px solid ${formErrors.password ? '#dc2626' : '#ddd'}`,
                      borderRadius: '4px',
                      fontSize: '13px'
                    }}
                  />
                  {formErrors.password && (
                    <div style={{ color: '#dc2626', fontSize: '11px', marginTop: '3px' }}>
                      {formErrors.password}
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13px' }}>
                    <input
                      type="checkbox"
                      name="sendEmail"
                      checked={formData.sendEmail}
                      onChange={handleInputChange}
                      style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                    />
                    <span>Send invitation email with credentials</span>
                  </label>
                </div>

                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '4px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateForm(false)
                      setFormData({ email: '', password: '', firstName: '', middleInitial: '', lastName: '', courseId: '', courseIds: [], sendEmail: true })
                      setFormErrors({})
                    }}
                    style={{
                      padding: '8px 16px',
                      background: '#6c757d',
                      color: 'white',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '13px'
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={formLoading || courses.length === 0}
                    className="card-button"
                    style={{ width: 'auto', minWidth: '140px', padding: '8px 16px', fontSize: '13px' }}
                  >
                    {formLoading ? 'Creating...' : 'Create Coordinator'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Course Coordinators List */}
        <div className="info-card" style={{ overflowX: 'visible' }}>
          <h3 style={{ marginTop: 0, marginBottom: '20px' }}>Course Coordinators</h3>

          {loadingCoordinators ? (
            <div className="loading">Loading course coordinators...</div>
          ) : courseCoordinators.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#666' }}>
              No course coordinators found. Create one using the form above.
            </div>
          ) : (
            <div style={{ overflowX: 'visible', width: '100%' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', tableLayout: 'fixed' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e9ecef', background: '#f8f9fa' }}>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: '12%', fontSize: '12px' }}>Name</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: '15%', fontSize: '12px' }}>Email</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: '8%', fontSize: '12px' }}>Role</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: '20%', fontSize: '12px' }}>Course(s)</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: '15%', fontSize: '12px' }}>College</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: '10%', fontSize: '12px' }}>Status</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: '12%', fontSize: '12px' }}>Created</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: '10%', fontSize: '12px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {courseCoordinators.map((coordinator) => {
                    // Determine assigned courses (use courses array if exists, otherwise fall back to course)
                    const assignedCourses = coordinator.courses && coordinator.courses.length > 0
                      ? coordinator.courses
                      : coordinator.course ? [coordinator.course] : []
                    const isPROGC = assignedCourses.length > 1
                    const courseNames = assignedCourses.map(c => c.courseName).join(', ')
                    const collegeName = assignedCourses[0]?.collegeName || '-'
                    
                    return (
                    <tr key={coordinator.id} style={{ borderBottom: '1px solid #e9ecef' }}>
                      <td style={{ padding: '8px 10px', fontWeight: '500', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={formatFullName(coordinator)}>{formatFullName(coordinator)}</td>
                      <td style={{ padding: '8px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={coordinator.email}>{coordinator.email}</td>
                      <td style={{ padding: '8px 10px' }}>
                        <span
                          style={{
                            padding: '3px 6px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: '600',
                            background: isPROGC ? '#e3f2fd' : '#f5f5f5',
                            color: isPROGC ? '#1976d2' : '#666',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {isPROGC ? 'PROGC' : 'ACC'}
                        </span>
                      </td>
                      <td style={{ padding: '8px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={courseNames || 'Not assigned'}>
                        {courseNames || 'Not assigned'}
                        {assignedCourses.length > 1 && (
                          <span style={{ fontSize: '11px', color: '#666', marginLeft: '4px' }}>
                            ({assignedCourses.length})
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '8px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={collegeName}>
                        {collegeName}
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <span
                          style={{
                            padding: '3px 6px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: '600',
                            background: coordinator.isActive ? '#dfd' : '#fee',
                            color: coordinator.isActive ? '#155724' : '#721c24',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {coordinator.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td style={{ padding: '8px 10px', fontSize: '12px', whiteSpace: 'nowrap' }}>
                        {coordinator.createdAt ? new Date(coordinator.createdAt).toLocaleDateString() : 'N/A'}
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <div style={{ position: 'relative' }}>
                          <button
                            className="menu-toggle-btn"
                            onClick={(e) => {
                              e.stopPropagation()
                              setOpenMenuId(openMenuId === coordinator.id ? null : coordinator.id)
                            }}
                            title="Actions"
                            style={{
                              width: '28px',
                              height: '28px',
                              padding: 0,
                              border: 'none',
                              borderRadius: '4px',
                              background: 'transparent',
                              color: '#64748b',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              transition: 'all 0.15s ease',
                              fontSize: '16px',
                              fontWeight: 300
                            }}
                            onMouseEnter={(e) => {
                              e.target.style.background = '#f1f5f9'
                              e.target.style.color = '#334155'
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.background = 'transparent'
                              e.target.style.color = '#64748b'
                            }}
                          >
                            <span style={{ lineHeight: 1, fontSize: '16px', fontWeight: 'bold' }}>⋮</span>
                          </button>
                          {openMenuId === coordinator.id && (
                            <div
                              className="action-menu-dropdown"
                              style={{
                                position: 'absolute',
                                top: '100%',
                                right: 0,
                                marginTop: '4px',
                                background: '#ffffff',
                                border: '1px solid #e2e8f0',
                                borderRadius: '6px',
                                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
                                minWidth: '120px',
                                zIndex: 1000,
                                overflow: 'hidden'
                              }}
                            >
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleEditClick(coordinator)
                                }}
                                className="menu-item"
                                style={{
                                  display: 'block',
                                  width: '100%',
                                  padding: '8px 12px',
                                  border: 'none',
                                  background: 'transparent',
                                  color: '#2563eb',
                                  fontSize: '13px',
                                  fontWeight: 400,
                                  textAlign: 'left',
                                  cursor: 'pointer',
                                  transition: 'background-color 0.15s ease',
                                  whiteSpace: 'nowrap'
                                }}
                                onMouseEnter={(e) => {
                                  e.target.style.background = '#eff6ff'
                                }}
                                onMouseLeave={(e) => {
                                  e.target.style.background = 'transparent'
                                }}
                              >
                                Edit
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleRemoveClick(coordinator)
                                }}
                                disabled={removingCoordinatorId === coordinator.id}
                                className="menu-item"
                                style={{
                                  display: 'block',
                                  width: '100%',
                                  padding: '8px 12px',
                                  border: 'none',
                                  background: 'transparent',
                                  color: removingCoordinatorId === coordinator.id ? '#94a3b8' : '#dc2626',
                                  fontSize: '13px',
                                  fontWeight: 400,
                                  textAlign: 'left',
                                  cursor: removingCoordinatorId === coordinator.id ? 'not-allowed' : 'pointer',
                                  transition: 'background-color 0.15s ease',
                                  whiteSpace: 'nowrap'
                                }}
                                onMouseEnter={(e) => {
                                  if (removingCoordinatorId !== coordinator.id) {
                                    e.target.style.background = '#fef2f2'
                                  }
                                }}
                                onMouseLeave={(e) => {
                                  e.target.style.background = 'transparent'
                                }}
                              >
                                {removingCoordinatorId === coordinator.id ? 'Removing...' : 'Remove'}
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Edit Course Coordinator Modal */}
        {editingCoordinator && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}>
            <div className="info-card" style={{
              maxWidth: '600px',
              width: '90%',
              maxHeight: '90vh',
              overflowY: 'auto'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ margin: 0 }}>Edit Course Coordinator</h3>
                <button
                  onClick={async () => {
                    await cleanupEdit()
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '24px',
                    cursor: 'pointer',
                    color: '#666'
                  }}
                >
                  ×
                </button>
              </div>

              {/* Lock Status Notification */}
              {lockInfo && (
                <div style={{
                  padding: '12px',
                  marginBottom: '20px',
                  borderRadius: '6px',
                  background: lockInfo.isOwnedByOther ? '#fff3cd' : '#d1ecf1',
                  border: `1px solid ${lockInfo.isOwnedByOther ? '#ffc107' : '#0c5460'}`,
                  color: lockInfo.isOwnedByOther ? '#856404' : '#0c5460',
                  fontSize: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}>
                  {lockInfo.isOwnedByOther ? (
                    <>
                      <span>⚠️</span>
                      <span>
                        {lockInfo.isSameUser ? (
                          <>
                            <strong>You</strong> are already editing this record in another tab or window. Please close other tabs or wait for the lock to expire.
                          </>
                        ) : (
                          <>
                            <strong>{lockInfo.ownerName || 'Another user'}</strong> is currently editing this item.
                          </>
                        )}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>🔒</span>
                      <span style={{ flex: 1 }}>
                        <div>You are currently editing this record. Lock expires in {Math.max(0, Math.floor((new Date(lockInfo.expiresAt) - new Date()) / 60000))} minutes.</div>
                        {lastActivityTime && (
                          <div style={{ fontSize: '12px', marginTop: '6px', opacity: 0.85 }}>
                            {idleWarningShown ? (
                              <span style={{ color: '#dc3545', fontWeight: '600' }}>
                                ⚠️ Lock will be released in 5 seconds due to inactivity...
                              </span>
                            ) : (
                              <span>
                                Last activity: {Math.floor((Date.now() - lastActivityTime) / 1000)}s ago
                                {Math.floor((Date.now() - lastActivityTime) / 1000) >= 25 && (
                                  <span style={{ color: '#856404', marginLeft: '8px' }}>
                                    (Idle timeout in {30 - Math.floor((Date.now() - lastActivityTime) / 1000)}s)
                                  </span>
                                )}
                              </span>
                            )}
                          </div>
                        )}
                      </span>
                    </>
                  )}
                </div>
              )}

              {acquiringLock && (
                <div style={{
                  padding: '12px',
                  marginBottom: '20px',
                  borderRadius: '6px',
                  background: '#e7f3ff',
                  border: '1px solid #b3d9ff',
                  color: '#004085',
                  fontSize: '14px',
                  textAlign: 'center'
                }}>
                  Acquiring edit lock...
                </div>
              )}

              <form onSubmit={handleEditSubmit}>
                <div style={{ display: 'grid', gap: '20px' }}>
                  <div>
                    <label htmlFor="edit-email" style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                      Email Address <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <input
                      type="email"
                      id="edit-email"
                      name="email"
                      value={editFormData.email}
                      onChange={handleEditInputChange}
                      placeholder="coordinator@example.com"
                      style={{
                        width: '100%',
                        padding: '10px',
                        border: `1px solid ${editFormErrors.email ? '#dc2626' : '#ddd'}`,
                        borderRadius: '6px',
                        fontSize: '14px'
                      }}
                      required
                    />
                    {editFormErrors.email && (
                      <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                        {editFormErrors.email}
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="edit-password" style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                      Password (Optional)
                      <span style={{ fontSize: '12px', fontWeight: 'normal', color: '#666', marginLeft: '8px' }}>
                        (Leave empty to keep current password)
                      </span>
                    </label>
                    <input
                      type="password"
                      id="edit-password"
                      name="password"
                      value={editFormData.password}
                      onChange={handleEditInputChange}
                      placeholder="Enter new password to change"
                      style={{
                        width: '100%',
                        padding: '10px',
                        border: `1px solid ${editFormErrors.password ? '#dc2626' : '#ddd'}`,
                        borderRadius: '6px',
                        fontSize: '14px'
                      }}
                    />
                    {editFormErrors.password && (
                      <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                        {editFormErrors.password}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 1fr', gap: '15px' }}>
                    <div>
                      <label htmlFor="edit-firstName" style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                        First Name <span style={{ color: '#dc2626' }}>*</span>
                      </label>
                      <input
                        type="text"
                        id="edit-firstName"
                        name="firstName"
                        value={editFormData.firstName}
                        onChange={handleEditInputChange}
                        placeholder="John"
                        style={{
                          width: '100%',
                          padding: '10px',
                          border: `1px solid ${editFormErrors.firstName ? '#dc2626' : '#ddd'}`,
                          borderRadius: '6px',
                          fontSize: '14px'
                        }}
                        required
                      />
                      {editFormErrors.firstName && (
                        <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                          {editFormErrors.firstName}
                        </div>
                      )}
                    </div>
                    <div>
                      <label htmlFor="edit-middleInitial" style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                        M.I.
                      </label>
                      <input
                        type="text"
                        id="edit-middleInitial"
                        name="middleInitial"
                        value={editFormData.middleInitial}
                        onChange={handleEditInputChange}
                        placeholder="D"
                        maxLength={1}
                        style={{
                          width: '100%',
                          padding: '10px',
                          border: `1px solid ${editFormErrors.middleInitial ? '#dc2626' : '#ddd'}`,
                          borderRadius: '6px',
                          fontSize: '14px',
                          textTransform: 'uppercase'
                        }}
                      />
                      {editFormErrors.middleInitial && (
                        <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                          {editFormErrors.middleInitial}
                        </div>
                      )}
                    </div>
                    <div>
                      <label htmlFor="edit-lastName" style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                        Last Name <span style={{ color: '#dc2626' }}>*</span>
                      </label>
                      <input
                        type="text"
                        id="edit-lastName"
                        name="lastName"
                        value={editFormData.lastName}
                        onChange={handleEditInputChange}
                        placeholder="Doe"
                        style={{
                          width: '100%',
                          padding: '10px',
                          border: `1px solid ${editFormErrors.lastName ? '#dc2626' : '#ddd'}`,
                          borderRadius: '6px',
                          fontSize: '14px'
                        }}
                        required
                      />
                      {editFormErrors.lastName && (
                        <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                          {editFormErrors.lastName}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="edit-courseIds" style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                      Assign Course(s) <span style={{ color: '#dc2626' }}>*</span>
                      <span style={{ fontSize: '12px', fontWeight: 'normal', color: '#666', marginLeft: '8px' }}>
                        (Select multiple courses from the same department/college)
                      </span>
                    </label>
                    <div style={{
                      border: `1px solid ${editFormErrors.courseId ? '#dc2626' : '#ddd'}`,
                      borderRadius: '6px',
                      padding: '10px',
                      maxHeight: '200px',
                      overflowY: 'auto',
                      background: 'white'
                    }}>
                      {sortedGroups.map((group, groupIndex) => {
                        // Filter courses based on selected courses' college
                        let availableCourses = group.courses
                        if (editFormData.courseIds && editFormData.courseIds.length > 0) {
                          const selectedCourse = courses.find(c => editFormData.courseIds.includes(c._id))
                          if (selectedCourse) {
                            // Only show courses from the same college as the first selected course
                            availableCourses = group.courses.filter(c => c.collegeName === selectedCourse.collegeName)
                          }
                        }
                        
                        if (availableCourses.length === 0) return null
                        
                        return (
                          <div key={`${group.college}-${group.level}-${groupIndex}`} style={{ marginBottom: '12px' }}>
                            <div style={{ fontWeight: '600', fontSize: '12px', marginBottom: '6px', color: '#555' }}>
                              {group.college} - {group.level}
                            </div>
                            {availableCourses.map(course => {
                              const isChecked = editFormData.courseIds && editFormData.courseIds.includes(course._id)
                              return (
                                <label
                                  key={course._id}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    padding: '4px 0',
                                    cursor: 'pointer',
                                    fontSize: '14px'
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(e) => {
                                      const newCourseIds = e.target.checked
                                        ? [...(editFormData.courseIds || []), course._id]
                                        : (editFormData.courseIds || []).filter(id => id !== course._id)
                                      setEditFormData(prev => ({
                                        ...prev,
                                        courseIds: newCourseIds,
                                        courseId: newCourseIds.length === 1 ? newCourseIds[0] : '' // Keep courseId for backward compatibility
                                      }))
                                      // Clear error
                                      if (editFormErrors.courseId) {
                                        setEditFormErrors(prev => {
                                          const newErrors = { ...prev }
                                          delete newErrors.courseId
                                          return newErrors
                                        })
                                      }
                                      // Reset idle timer on input activity
                                      setLastActivityTime(Date.now())
                                      setIdleWarningShown(false)
                                    }}
                                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                                  />
                                  <span>{course.courseName}</span>
                                </label>
                              )
                            })}
                          </div>
                        )
                      })}
                    </div>
                    {editFormErrors.courseId && (
                      <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                        {editFormErrors.courseId}
                      </div>
                    )}
                    {editFormData.courseIds && editFormData.courseIds.length > 0 && (
                      <div style={{ color: '#155724', fontSize: '12px', marginTop: '4px' }}>
                        {editFormData.courseIds.length} course{editFormData.courseIds.length !== 1 ? 's' : ''} selected
                      </div>
                    )}
                  </div>

                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        name="isActive"
                        checked={editFormData.isActive}
                        onChange={handleEditInputChange}
                        style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                      />
                      <span>Active Account</span>
                    </label>
                  </div>

                  <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={async () => {
                        await cleanupEdit()
                      }}
                      style={{
                        padding: '10px 20px',
                        background: '#6c757d',
                        color: 'white',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontSize: '14px'
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={editFormLoading || courses.length === 0 || lockInfo?.isOwnedByOther || acquiringLock}
                      className="card-button"
                      style={{ width: 'auto', minWidth: '150px' }}
                    >
                      {editFormLoading ? 'Updating...' : 'Update Coordinator'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Create Confirmation Dialog */}
        <ConfirmDialog
          isOpen={createConfirmDialog.isOpen}
          title="Create Course Coordinator"
          message={
            createConfirmDialog.formData
              ? (() => {
                const selectedCourse = courses.find(c => c._id === createConfirmDialog.formData.courseId)
                const courseInfo = selectedCourse ? ` for ${selectedCourse.courseName} (${selectedCourse.collegeName})` : ''
                return `Are you sure you want to create a new course coordinator account for ${createConfirmDialog.formData.email} (${createConfirmDialog.formData.firstName} ${createConfirmDialog.formData.middleInitial ? createConfirmDialog.formData.middleInitial + '. ' : ''}${createConfirmDialog.formData.lastName})${courseInfo}? This action will add the coordinator to the database.`
              })()
              : 'Are you sure you want to create this course coordinator?'
          }
          confirmText="Create"
          cancelText="Cancel"
          type="info"
          confirmDisabled={formLoading}
          confirmLoading={formLoading}
          confirmLoadingText="Creating..."
          cancelDisabled={formLoading}
          onConfirm={handleCreateConfirm}
          onCancel={handleCreateCancel}
        />

        {/* Update Confirmation Dialog */}
        <ConfirmDialog
          isOpen={updateConfirmDialog.isOpen}
          title="Update Course Coordinator"
          message={
            updateConfirmDialog.coordinator && updateConfirmDialog.formData
              ? (() => {
                const selectedCourse = courses.find(c => c._id === updateConfirmDialog.formData.courseId)
                const courseInfo = selectedCourse ? `${selectedCourse.courseName} (${selectedCourse.collegeName})` : 'selected course'
                const passwordChange = updateConfirmDialog.formData.password ? ' Password will be updated.' : ''
                return `Are you sure you want to update the course coordinator account for ${updateConfirmDialog.formData.email} (${updateConfirmDialog.formData.firstName} ${updateConfirmDialog.formData.middleInitial ? updateConfirmDialog.formData.middleInitial + '. ' : ''}${updateConfirmDialog.formData.lastName})? Changes will be saved to the database, including assignment to ${courseInfo}.${passwordChange}`
              })()
              : 'Are you sure you want to update this course coordinator?'
          }
          confirmText="Update"
          cancelText="Cancel"
          type="info"
          confirmDisabled={editFormLoading}
          confirmLoading={editFormLoading}
          confirmLoadingText="Updating..."
          cancelDisabled={editFormLoading}
          onConfirm={handleUpdateConfirm}
          onCancel={handleUpdateCancel}
        />

        {/* Remove Confirmation Dialog */}
        <ConfirmDialog
          isOpen={removeDialog.isOpen}
          title="Remove Course Coordinator"
          message={`Are you sure you want to remove the course coordinator account for ${removeDialog.coordinator?.email}${getCoordinatorName(removeDialog.coordinator)}? This action cannot be undone and the coordinator will lose access immediately.`}
          confirmText="Remove"
          cancelText="Cancel"
          type="warning"
          confirmDisabled={removingCoordinatorId === removeDialog.coordinator?.id}
          confirmLoading={removingCoordinatorId === removeDialog.coordinator?.id}
          confirmLoadingText="Removing..."
          cancelDisabled={removingCoordinatorId === removeDialog.coordinator?.id}
          onConfirm={handleRemoveConfirm}
          onCancel={handleRemoveCancel}
        />

        {/* Success Confirmation Dialog */}
        <ConfirmDialog
          isOpen={successDialog.isOpen}
          title={successDialog.title || 'Success'}
          message={getSuccessDialogMessage()}
          confirmText="Close"
          type="info"
          hideCancel
          onConfirm={() => setSuccessDialog({ isOpen: false, title: '', message: '', details: null })}
          onCancel={() => setSuccessDialog({ isOpen: false, title: '', message: '', details: null })}
        />
      </div>
    </DashboardLayout>
  )
}

export default ARUCourseCoordinators

