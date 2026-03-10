import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import ConfirmDialog from '../components/ConfirmDialog'
import AddressAutocomplete from '../components/AddressAutocomplete'
import { validatePhoneNumber, formatPhoneNumberAsYouType } from '../utils/phoneValidator'
import { validateEmail } from '../utils/emailValidator'
import analytics from '../services/analytics'
import { useAccountChange } from '../hooks/useAccountChange'
import { showLoading, hideLoading } from '../utils/alert'
import './Profile.css'
import '../styles/alerts.css'

const Profile = () => {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [alumni, setAlumni] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [isEditing, setIsEditing] = useState(false)
  const [saveEnabled, setSaveEnabled] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [formData, setFormData] = useState({
    firstName: '',
    middleName: '',
    lastName: '',
    email: '',
    phone: '',
    age: '',
    dateOfBirth: '',
    gender: '',
    profileImage: '',
    address: {
      street: '',
      city: '',
      state: '',
      country: '',
      zipCode: ''
    },
    academicInfo: {
      studentId: '',
      graduationYear: '',
      degree: '',
      major: '',
      gpa: '',
      honors: []
    },
    professionalInfo: {
      currentJob: {
        title: '',
        company: '',
        industry: '',
        location: '',
        startDate: '',
        salary: '',
        description: ''
      },
      skills: [],
      certifications: []
    }
  })
  const [uploadingImage, setUploadingImage] = useState(false)
  const [imageError, setImageError] = useState(null)
  const [originalData, setOriginalData] = useState(null) // Store original data for cancel functionality
  const [formErrors, setFormErrors] = useState({})
  const [saveLoading, setSaveLoading] = useState(false)
  const [logoutConfirm, setLogoutConfirm] = useState(false)
  const [achievementsExpanded, setAchievementsExpanded] = useState(false)
  const [skillsInputValue, setSkillsInputValue] = useState('')
  const [certificationsInputValue, setCertificationsInputValue] = useState('')
  const [courses, setCourses] = useState([])
  const [loadingCourses, setLoadingCourses] = useState(true)
  const deepClone = (data) => JSON.parse(JSON.stringify(data))

  // Define fetch functions using useCallback
  const fetchUserData = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')

      if (!token) {
        navigate('/')
        return
      }

      // Fetch user data
      const userResponse = await axios.get('http://localhost:5000/api/auth/me', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      // Fetch alumni profile data
      const alumniResponse = await axios.get('http://localhost:5000/api/alumni/profile', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      setUser(userResponse.data)
      setAlumni(alumniResponse.data)

      // Populate form data
      if (alumniResponse.data) {
        setFormData({
          firstName: alumniResponse.data.personalInfo?.firstName || '',
          middleName: alumniResponse.data.personalInfo?.middleName || '',
          lastName: alumniResponse.data.personalInfo?.lastName || '',
          email: userResponse.data.email || '',
          phone: alumniResponse.data.personalInfo?.phone || '',
          age: alumniResponse.data.personalInfo?.age || '',
          dateOfBirth: alumniResponse.data.personalInfo?.dateOfBirth || '',
          gender: alumniResponse.data.personalInfo?.gender || '',
          profileImage: alumniResponse.data.personalInfo?.profileImage || '',
          address: {
            street: alumniResponse.data.personalInfo?.address?.street || '',
            city: alumniResponse.data.personalInfo?.address?.city || '',
            state: alumniResponse.data.personalInfo?.address?.state || '',
            country: alumniResponse.data.personalInfo?.address?.country || '',
            zipCode: alumniResponse.data.personalInfo?.address?.zipCode || ''
          },
          civilStatus: alumniResponse.data.personalInfo?.civilStatus || '',
          ethnicity: alumniResponse.data.personalInfo?.ethnicity || '',
          pwdType: alumniResponse.data.personalInfo?.pwdType || '',
          academicInfo: {
            studentId: alumniResponse.data.academicInfo?.studentId || '',
            graduationYear: alumniResponse.data.academicInfo?.graduationYear || '',
            degree: alumniResponse.data.academicInfo?.degree || '',
            major: alumniResponse.data.academicInfo?.major || '',
            gpa: alumniResponse.data.academicInfo?.gpa || '',
            honors: alumniResponse.data.academicInfo?.honors || []
          },
          professionalInfo: {
            currentJob: {
              title: alumniResponse.data.professionalInfo?.currentJob?.title || '',
              company: alumniResponse.data.professionalInfo?.currentJob?.company || '',
              industry: alumniResponse.data.professionalInfo?.currentJob?.industry || '',
              location: alumniResponse.data.professionalInfo?.currentJob?.location || '',
              startDate: alumniResponse.data.professionalInfo?.currentJob?.startDate || '',
              salary: alumniResponse.data.professionalInfo?.currentJob?.salary || '',
              description: alumniResponse.data.professionalInfo?.currentJob?.description || ''
            },
            skills: alumniResponse.data.professionalInfo?.skills || [],
            certifications: alumniResponse.data.professionalInfo?.certifications || []
          }
        })
        setOriginalData(deepClone({
          firstName: alumniResponse.data.personalInfo?.firstName || '',
          middleName: alumniResponse.data.personalInfo?.middleName || '',
          lastName: alumniResponse.data.personalInfo?.lastName || '',
          email: userResponse.data.email || '',
          phone: alumniResponse.data.personalInfo?.phone || '',
          age: alumniResponse.data.personalInfo?.age || '',
          dateOfBirth: alumniResponse.data.personalInfo?.dateOfBirth || '',
          gender: alumniResponse.data.personalInfo?.gender || '',
          profileImage: alumniResponse.data.personalInfo?.profileImage || '',
          address: {
            street: alumniResponse.data.personalInfo?.address?.street || '',
            city: alumniResponse.data.personalInfo?.address?.city || '',
            state: alumniResponse.data.personalInfo?.address?.state || '',
            country: alumniResponse.data.personalInfo?.address?.country || '',
            zipCode: alumniResponse.data.personalInfo?.address?.zipCode || ''
          },
          civilStatus: alumniResponse.data.personalInfo?.civilStatus || '',
          ethnicity: alumniResponse.data.personalInfo?.ethnicity || '',
          pwdType: alumniResponse.data.personalInfo?.pwdType || '',
          academicInfo: {
            studentId: alumniResponse.data.academicInfo?.studentId || '',
            graduationYear: alumniResponse.data.academicInfo?.graduationYear || '',
            degree: alumniResponse.data.academicInfo?.degree || '',
            major: alumniResponse.data.academicInfo?.major || '',
            gpa: alumniResponse.data.academicInfo?.gpa || '',
            honors: alumniResponse.data.academicInfo?.honors || []
          },
          professionalInfo: {
            currentJob: {
              title: alumniResponse.data.professionalInfo?.currentJob?.title || '',
              company: alumniResponse.data.professionalInfo?.currentJob?.company || '',
              industry: alumniResponse.data.professionalInfo?.currentJob?.industry || '',
              location: alumniResponse.data.professionalInfo?.currentJob?.location || '',
              startDate: alumniResponse.data.professionalInfo?.currentJob?.startDate || '',
              salary: alumniResponse.data.professionalInfo?.currentJob?.salary || '',
              description: alumniResponse.data.professionalInfo?.currentJob?.description || ''
            },
            skills: alumniResponse.data.professionalInfo?.skills || [],
            certifications: alumniResponse.data.professionalInfo?.certifications || []
          }
        }))

        // Set skills input value for display
        if (alumniResponse.data.professionalInfo?.skills && alumniResponse.data.professionalInfo.skills.length > 0) {
          setSkillsInputValue(alumniResponse.data.professionalInfo.skills.join(', '))
        } else {
          setSkillsInputValue('')
        }

        if (alumniResponse.data.professionalInfo?.certifications && alumniResponse.data.professionalInfo.certifications.length > 0) {
          setCertificationsInputValue(alumniResponse.data.professionalInfo.certifications.join(', '))
        } else {
          setCertificationsInputValue('')
        }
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
      console.error('Error fetching unread count:', err)
    }
  }, [])

  // Detect account changes and refresh data
  useAccountChange(
    ({ userId, user: newUser }) => {
      // Account changed - clear all state and refetch data
      setUser(null)
      setAlumni(null)
      setFormData({
        firstName: '', middleName: '', lastName: '', email: '', phone: '', age: '', dateOfBirth: '', gender: '', profileImage: '',
        address: { street: '', city: '', state: '', country: '', zipCode: '' },
        civilStatus: '', ethnicity: '', pwdType: '',
        academicInfo: { studentId: '', graduationYear: '', degree: '', major: '', gpa: '', honors: [] },
        professionalInfo: { currentJob: { title: '', company: '', industry: '', location: '', startDate: '', salary: '', description: '' }, skills: [], certifications: [] }
      })
      setOriginalData(null)
      setIsEditing(false)
      setSaveEnabled(false)
      setSkillsInputValue('')
      setCertificationsInputValue('')
      setUnreadCount(0)
      setError(null)
      setLoading(true)
      showLoading({ title: 'Loading...', text: 'Refreshing profile data' })
      // Refetch data for new account
      fetchUserData()
      fetchUnreadCount()
      fetchCourses()
    },
    () => {
      // User logged out - clear state
      setUser(null)
      setAlumni(null)
      setFormData({
        firstName: '', middleName: '', lastName: '', email: '', phone: '', age: '', dateOfBirth: '', gender: '', profileImage: '',
        address: { street: '', city: '', state: '', country: '', zipCode: '' },
        civilStatus: '', ethnicity: '', pwdType: '',
        academicInfo: { studentId: '', graduationYear: '', degree: '', major: '', gpa: '', honors: [] },
        professionalInfo: { currentJob: { title: '', company: '', industry: '', location: '', startDate: '', salary: '', description: '' }, skills: [], certifications: [] }
      })
      setSkillsInputValue('')
      setCertificationsInputValue('')
      setIsEditing(false)
      navigate('/login')
    }
  )

  useEffect(() => {
    if (loading) {
      showLoading({ title: 'Loading...', text: 'Loading profile data' })
    }
    fetchUserData()
    fetchUnreadCount()
    fetchCourses()

    // Poll for unread count every 30 seconds
    const interval = setInterval(() => {
      fetchUnreadCount()
    }, 30000)

    return () => clearInterval(interval)
  }, [fetchUserData, fetchUnreadCount])

  const fetchCourses = async () => {
    try {
      setLoadingCourses(true)
      const response = await axios.get('http://localhost:5000/api/auth/courses')
      setCourses(response.data.courses || [])
    } catch (err) {
      console.error('Error fetching courses:', err)
      // Don't show error to user, just log it
    } finally {
      setLoadingCourses(false)
    }
  }

  // Get unique degree levels
  const degreeOptions = ['Undergraduate', 'Postgraduate']

  // Get courses filtered by selected degree
  const getFilteredCourses = () => {
    if (!formData.academicInfo.degree) {
      return courses
    }
    return courses.filter(course => course.level === formData.academicInfo.degree)
  }

  // Group courses by college (similar to Signup)
  const getGroupedCourses = () => {
    const filtered = getFilteredCourses()
    const grouped = filtered.reduce((acc, course) => {
      const college = course.collegeName || 'Other'
      if (!acc[college]) {
        acc[college] = []
      }
      acc[college].push(course)
      return acc
    }, {})

    // Sort colleges alphabetically
    return Object.keys(grouped)
      .sort()
      .map(college => ({
        college,
        courses: grouped[college].sort((a, b) => a.courseName.localeCompare(b.courseName))
      }))
  }


  const handleInputChange = (e) => {
    const { name, value } = e.target

    // Auto-format phone numbers as user types
    let processedValue = value
    if (name === 'phone') {
      processedValue = formatPhoneNumberAsYouType(value, 'PH')
    }

    // Real-time email validation
    if (name === 'email') {
      // Real-time email validation (don't normalize while typing to avoid interrupting user)
      if (value && value.trim().length > 0) {
        const emailValidation = validateEmail(value)
        setFormErrors(prev => {
          if (!emailValidation.isValid) {
            // Show error immediately if email is invalid
            return {
              ...prev,
              email: emailValidation.error
            }
          } else {
            // Clear error if email becomes valid
            if (prev.email && prev.email !== 'Email is required') {
              return {
                ...prev,
                email: ''
              }
            }
          }
          return prev
        })
      } else {
        // Clear error if email field is empty (but don't clear required error until validation runs)
        setFormErrors(prev => {
          if (prev.email && prev.email !== 'Email is required') {
            return {
              ...prev,
              email: ''
            }
          }
          return prev
        })
      }
    }

    const nextFormData = deepClone(formData)

    if (name.includes('academicInfo.')) {
      const field = name.split('.')[1]

      // If degree changes, reset major if it's not valid for the new degree
      if (field === 'degree') {
        const filteredCourses = courses.filter(course => course.level === processedValue)
        const validMajors = filteredCourses.map(c => c.courseName)
        const currentMajor = nextFormData.academicInfo.major

        nextFormData.academicInfo.degree = processedValue
        if (currentMajor && !validMajors.includes(currentMajor)) {
          nextFormData.academicInfo.major = ''
          setFormErrors(prev => {
            const newErrors = { ...prev }
            delete newErrors['academicInfo.degree']
            delete newErrors['academicInfo.major']
            return newErrors
          })
        }
        setFormData(nextFormData)
        const hasChanges = originalData ? JSON.stringify(nextFormData) !== JSON.stringify(originalData) : true
        setSaveEnabled(hasChanges)
        return
      }

      nextFormData.academicInfo[field] = processedValue
    } else if (name.includes('address.')) {
      const field = name.split('.')[1]
      nextFormData.address[field] = processedValue
    } else if (name === 'currentJob.skills') {
      // Handle skills field - store raw input value to allow normal typing with spaces and commas
      setSkillsInputValue(processedValue)
      // Process skills: split by comma, trim each item, filter out empty strings
      const skills = processedValue.split(',').map(skill => skill.trim()).filter(skill => skill.length > 0)
      nextFormData.professionalInfo.skills = skills
    } else if (name === 'professionalInfo.certifications') {
      setCertificationsInputValue(processedValue)
      const certifications = processedValue.split(',').map(item => item.trim()).filter(item => item.length > 0)
      nextFormData.professionalInfo.certifications = certifications
    } else if (name.includes('currentJob.')) {
      const field = name.split('.')[1]
      nextFormData.professionalInfo.currentJob[field] = processedValue
    } else {
      nextFormData[name] = processedValue
    }

    setFormData(nextFormData)

    // Clear error when user starts typing (except for email which is handled above)
    if (name !== 'email' && formErrors[name]) {
      setFormErrors(prev => ({
        ...prev,
        [name]: ''
      }))
    }

    const hasChanges = originalData ? JSON.stringify(nextFormData) !== JSON.stringify(originalData) : true
    setSaveEnabled(hasChanges)
  }

  // Handle address autocomplete change
  const handleAddressChange = (addressData) => {
    setFormData(prev => {
      const updated = {
        ...prev,
        address: {
          ...prev.address,
          ...addressData
        }
      }
      const hasChanges = originalData ? JSON.stringify(updated) !== JSON.stringify(originalData) : true
      setSaveEnabled(hasChanges)
      return updated
    })
  }

  // Handle edit toggle
  const handleEditToggle = () => {
    if (isEditing) {
      // If cancelling, restore original data
      setFormData(originalData ? deepClone(originalData) : formData)
      setFormErrors({})
      setIsEditing(false)
      setSaveEnabled(false)
      setAchievementsExpanded(false)
      setImageError(null)
      // Restore skills input value
      if (originalData?.professionalInfo?.skills && originalData.professionalInfo.skills.length > 0) {
        setSkillsInputValue(originalData.professionalInfo.skills.join(', '))
      } else {
        setSkillsInputValue('')
      }
      if (originalData?.professionalInfo?.certifications && originalData.professionalInfo.certifications.length > 0) {
        setCertificationsInputValue(originalData.professionalInfo.certifications.join(', '))
      } else {
        setCertificationsInputValue('')
      }
    } else {
      // If starting to edit, store current data as original
      const clonedData = deepClone(formData)
      setOriginalData(clonedData)
      setIsEditing(true)
      setSaveEnabled(false)
      // Auto-expand achievements if there are existing selections
      if ((formData.academicInfo.honors || []).length > 0) {
        setAchievementsExpanded(true)
      } else {
        setAchievementsExpanded(false)
      }
    }
  }

  const validateForm = () => {
    const errors = {}

    // Required fields validation
    if (!formData.firstName?.trim()) errors.firstName = 'First name is required'
    if (!formData.lastName?.trim()) errors.lastName = 'Last name is required'
    if (!formData.email?.trim()) errors.email = 'Email is required'
    if (!formData.phone?.trim()) errors.phone = 'Contact number is required'

    // Email validation
    if (formData.email && formData.email.trim()) {
      const emailValidation = validateEmail(formData.email)
      if (!emailValidation.isValid) {
        errors.email = emailValidation.error
      }
    }

    // Phone validation
    if (formData.phone && formData.phone.trim()) {
      const phoneValidation = validatePhoneNumber(formData.phone, 'PH')
      if (!phoneValidation.isValid) {
        errors.phone = phoneValidation.error
      }
    }

    // Academic info validation
    if (formData.academicInfo?.studentId && !/^\d{7,}$/.test(formData.academicInfo.studentId)) {
      errors['academicInfo.studentId'] = 'Invalid student ID format'
    }

    if (formData.academicInfo?.gpa) {
      const gpa = parseFloat(formData.academicInfo.gpa)
      if (isNaN(gpa) || gpa < 0 || gpa > 4) {
        errors['academicInfo.gpa'] = 'GPA must be between 0 and 4'
      }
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

      // Normalize email to lowercase before saving (best practice)
      const normalizedEmail = formData.email ? formData.email.trim().toLowerCase() : formData.email

      const updateData = {
        personalInfo: {
          firstName: formData.firstName,
          middleName: formData.middleName,
          lastName: formData.lastName,
          email: normalizedEmail,
          phone: formData.phone,
          age: formData.age,
          dateOfBirth: formData.dateOfBirth,
          gender: formData.gender,
          civilStatus: formData.civilStatus,
          ethnicity: formData.ethnicity,
          pwdType: formData.pwdType,
          profileImage: formData.profileImage,
          address: formData.address
        },
        academicInfo: {
          ...formData.academicInfo
        },
        professionalInfo: {
          ...formData.professionalInfo
        }
      }

      await axios.put('http://localhost:5000/api/alumni/profile', updateData, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      // Track profile update in Google Analytics
      // Determine which section was updated
      const updatedSections = []
      if (updateData.personalInfo) updatedSections.push('personal')
      if (updateData.academicInfo) updatedSections.push('academic')
      if (updateData.professionalInfo) updatedSections.push('professional')

      updatedSections.forEach(section => {
        analytics.trackProfileUpdate(section)
      })

      // Refresh data
      await fetchUserData()

      // Update originalData to reflect the saved state
      const savedData = deepClone(formData)
      setOriginalData(savedData)

      // Fetch dashboard data to get progress percentage
      try {
        const dashboardResponse = await axios.get('http://localhost:5000/api/alumni/dashboard', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        })

        // Track profile completion if progress data is available
        if (dashboardResponse.data.progress?.overall !== undefined) {
          analytics.trackProfileCompletion(dashboardResponse.data.progress.overall)
        }

        // Store a flag to indicate profile was updated (for dashboard refresh)
        localStorage.setItem('profileUpdated', Date.now().toString())
      } catch (err) {
        // Silently fail if dashboard data can't be fetched
        console.warn('Could not fetch progress data for analytics:', err)
      }

      setIsEditing(false)
      setSaveSuccess(true)
      setSaveEnabled(false)

      // Clear success message after 3 seconds
      setTimeout(() => {
        setSaveSuccess(false)
      }, 3000)

    } catch (err) {
      console.error('Error updating profile:', err)

      // Track profile update errors
      analytics.trackError('Profile update failed', 'Profile page')

      if (err.response?.data?.message) {
        setError(err.response.data.message)
      } else if (err.response?.data?.errors) {
        const serverErrors = {}
        err.response.data.errors.forEach(err => {
          serverErrors[err.param] = err.msg
        })
        setFormErrors(serverErrors)
      } else {
        setError('Failed to update profile. Please try again.')
      }
    } finally {
      setSaveLoading(false)
    }
  }

  const handleLogout = () => {
    setLogoutConfirm(true)
  }

  const confirmLogout = () => {
    setLogoutConfirm(false)
    AuthService.logout(navigate)
  }

  const handleDashboardClick = () => {
    navigate('/alumni/dashboard')
  }

  const handleNotificationsClick = () => {
    navigate('/alumni/notifications')
  }

  const handleSettingsClick = () => {
    navigate('/alumni/settings')
  }

  const handleDocumentRequestsClick = () => {
    navigate('/alumni/dashboard')
  }

  // Format date to display only the date portion (no time)
  const formatDate = (dateString) => {
    if (!dateString) return ''

    try {
      // Handle ISO 8601 format strings
      const date = new Date(dateString)

      // Check if date is valid
      if (isNaN(date.getTime())) {
        // If invalid, try to extract just the date portion from string
        const dateOnly = dateString.split('T')[0]
        if (dateOnly) {
          const [year, month, day] = dateOnly.split('-')
          if (year && month && day) {
            return `${year}-${month}-${day}`
          }
        }
        return dateString
      }

      // Format as YYYY-MM-DD
      const year = date.getFullYear()
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      return `${year}-${month}-${day}`
    } catch (error) {
      // If parsing fails, try to extract date portion from string
      const dateOnly = dateString.split('T')[0]
      return dateOnly || dateString
    }
  }

  // Handle profile image upload
  const handleImageUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp']
    if (!allowedTypes.includes(file.type)) {
      setImageError('Please upload a valid image file (JPEG, PNG, GIF, or WebP)')
      return
    }

    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      setImageError('Image size must be less than 5MB')
      return
    }

    setUploadingImage(true)
    setImageError(null)

    try {
      const token = localStorage.getItem('token')
      if (!token) {
        setImageError('Authentication required')
        setUploadingImage(false)
        return
      }

      // Create FormData for file upload
      const formData = new FormData()
      formData.append('image', file)

      // Upload image to backend
      const response = await axios.post(
        'http://localhost:5000/api/alumni/profile/image',
        formData,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'multipart/form-data'
          }
        }
      )

      // Update formData with new image URL
      setFormData(prev => ({
        ...prev,
        profileImage: response.data.imageUrl
      }))

      // Refresh user data to get updated profile
      await fetchUserData()

      // Clear any previous errors
      setImageError(null)
    } catch (error) {
      console.error('Error uploading image:', error)

      // Provide more specific error messages
      let errorMessage = 'Failed to upload image. Please try again.'

      if (error.response) {
        // Server responded with error status
        errorMessage = error.response.data?.message || error.response.data?.error || errorMessage
        if (error.response.status === 401) {
          errorMessage = 'Authentication required. Please log in again.'
        } else if (error.response.status === 413) {
          errorMessage = 'Image is too large. Please use an image smaller than 5MB.'
        } else if (error.response.status === 400) {
          errorMessage = error.response.data?.message || 'Invalid image file. Please try a different image.'
        } else if (error.response.status === 500) {
          errorMessage = 'Server error. Please check if Cloudinary is configured correctly.'
        }
      } else if (error.request) {
        // Request was made but no response received
        errorMessage = 'No response from server. Please check your connection.'
      } else {
        // Something else happened
        errorMessage = error.message || errorMessage
      }

      setImageError(errorMessage)
    } finally {
      setUploadingImage(false)
      // Reset file input
      e.target.value = ''
    }
  }

  if (loading) {
    return (
      <div className="profile-container">
        <div className="loading">Loading profile...</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="profile-container">
        <div className="error">{error}</div>
      </div>
    )
  }

  return (
    <div className="profile-container">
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
          <button className="nav-item active">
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
          <button className="nav-item" onClick={handleSettingsClick}>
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

        <div className="profile-content">
          {/* My Profile Card */}
          <div className="profile-card">
            <div className="profile-header">
              <h3>My Profile</h3>
              <button
                className="edit-btn"
                onClick={handleEditToggle}
                disabled={saveLoading}
              >
                {isEditing ? 'Cancel' : 'Edit'}
              </button>
            </div>

            <div className="profile-avatar">
              <div className="avatar-circle">
                {formData.profileImage ? (
                  <img
                    src={formData.profileImage}
                    alt={`${formData.firstName} ${formData.lastName}`}
                    className="avatar-image"
                  />
                ) : (
                  <span className="avatar-icon">👤</span>
                )}
                {isEditing && (
                  <div className="avatar-upload-overlay">
                    <label htmlFor="profile-image-upload" className="avatar-upload-label">
                      {uploadingImage ? (
                        <span className="upload-spinner">⏳</span>
                      ) : (
                        <span className="upload-icon">📷</span>
                      )}
                      <input
                        type="file"
                        id="profile-image-upload"
                        accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
                        onChange={handleImageUpload}
                        style={{ display: 'none' }}
                        disabled={uploadingImage}
                      />
                    </label>
                  </div>
                )}
              </div>
              {imageError && (
                <div className="image-error-message" style={{
                  color: '#e74c3c',
                  fontSize: '12px',
                  marginTop: '8px',
                  textAlign: 'center'
                }}>
                  {imageError}
                </div>
              )}
              <div className="profile-info">
                {isEditing ? (
                  <div className="edit-form">
                    <div className="form-row">
                      <div className="form-group">
                        <label htmlFor="lastName">Last Name *</label>
                        <input
                          id="lastName"
                          type="text"
                          name="lastName"
                          placeholder="Enter your last name"
                          value={formData.lastName || ''}
                          onChange={handleInputChange}
                          className={`form-input ${formErrors.lastName ? 'error' : ''}`}
                          autoComplete="off"
                        />
                        {formErrors.lastName && <span className="field-error">{formErrors.lastName}</span>}
                      </div>
                      <div className="form-group">
                        <label htmlFor="firstName">First Name *</label>
                        <input
                          id="firstName"
                          type="text"
                          name="firstName"
                          placeholder="Enter your first name"
                          value={formData.firstName || ''}
                          onChange={handleInputChange}
                          className={`form-input ${formErrors.firstName ? 'error' : ''}`}
                        />
                        {formErrors.firstName && <span className="field-error">{formErrors.firstName}</span>}
                      </div>
                    </div>
                    <div className="form-row">
                      <div className="form-group">
                        <label htmlFor="middleName">Middle Name</label>
                        <input
                          id="middleName"
                          type="text"
                          name="middleName"
                          placeholder="Enter your middle name"
                          value={formData.middleName || ''}
                          onChange={handleInputChange}
                          className="form-input"
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="age">Age</label>
                        <input
                          id="age"
                          type="number"
                          name="age"
                          placeholder="Enter your age"
                          value={formData.age || ''}
                          onChange={handleInputChange}
                          className="form-input"
                          min="0"
                        />
                      </div>
                    </div>
                    <div className="form-row">
                      <div className="form-group">
                        <label htmlFor="email">Email *</label>
                        <input
                          id="email"
                          type="email"
                          name="email"
                          placeholder="Enter your email address"
                          value={formData.email}
                          onChange={handleInputChange}
                          onBlur={(e) => {
                            // Normalize email to lowercase when user leaves the field
                            if (e.target.value && e.target.value.trim()) {
                              const normalized = e.target.value.trim().toLowerCase()
                              if (normalized !== e.target.value) {
                                handleInputChange({ target: { name: 'email', value: normalized } })
                              }
                            }
                          }}
                          className={`form-input ${formErrors.email ? 'error' : ''}`}
                          autoComplete="email"
                        />
                        {formErrors.email && <span className="field-error">{formErrors.email}</span>}
                      </div>
                      <div className="form-group">
                        <label htmlFor="phone">Contact Number</label>
                        <input
                          id="phone"
                          type="tel"
                          name="phone"
                          placeholder="Enter your contact number"
                          value={formData.phone}
                          onChange={handleInputChange}
                          className={`form-input ${formErrors.phone ? 'error' : ''}`}
                        />
                        {formErrors.phone && <span className="field-error">{formErrors.phone}</span>}
                      </div>
                    </div>
                    <div className="form-row">
                      <div className="form-group">
                        <label htmlFor="gender">Gender</label>
                        <select
                          id="gender"
                          name="gender"
                          value={formData.gender || ''}
                          onChange={handleInputChange}
                          className="form-input"
                        >
                          <option value="">Select Gender</option>
                          <option value="Female">Female</option>
                          <option value="Male">Male</option>
                          <option value="I belong to the LGBTQ+">I belong to the LGBTQ+</option>
                          <option value="I would rather not say">I would rather not say</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label htmlFor="dateOfBirth">Birthday</label>
                        <input
                          id="dateOfBirth"
                          type="date"
                          name="dateOfBirth"
                          placeholder="Select your date of birth"
                          value={formatDate(formData.dateOfBirth) || ''}
                          onChange={handleInputChange}
                          className="form-input"
                        />
                      </div>
                    </div>
                    <div className="form-row">
                      <div className="form-group">
                        <label htmlFor="civilStatus">Civil Status</label>
                        <select
                          id="civilStatus"
                          name="civilStatus"
                          value={formData.civilStatus || ''}
                          onChange={handleInputChange}
                          className="form-input"
                        >
                          <option value="">Select Civil Status</option>
                          <option value="Single">Single</option>
                          <option value="Married">Married</option>
                          <option value="Widow">Widow</option>
                          <option value="Legally Separated">Legally Separated</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label htmlFor="ethnicity">Ethnicity/Tribe</label>
                        <input
                          id="ethnicity"
                          type="text"
                          name="ethnicity"
                          placeholder="e.g., Talaandig, Higa-onon, Manobo, etc."
                          value={formData.ethnicity || ''}
                          onChange={handleInputChange}
                          className="form-input"
                        />
                      </div>
                    </div>
                    <div className="form-group">
                      <label htmlFor="pwdType">Person with Disability (PWD Type)</label>
                      <input
                        id="pwdType"
                        type="text"
                        name="pwdType"
                        placeholder="e.g., Blindness, Low vision, Hearing impairment, Locomotor disability, etc. Leave blank if not applicable"
                        value={formData.pwdType || ''}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <h4>
                      {formData.lastName} {formData.firstName} {formData.middleName && `(${formData.middleName})`}
                    </h4>
                    <p>
                      {formData.gender && <span>{formData.gender}</span>}
                      {formData.age && <span>{formData.gender ? ' • ' : ''}{formData.age} years old</span>}
                    </p>
                    <p>
                      {formData.civilStatus && <span>{formData.civilStatus}</span>}
                      {formData.ethnicity && <span>{formData.civilStatus ? ' • ' : ''}{formData.ethnicity}</span>}
                    </p>
                    <p>{formData.academicInfo.graduationYear}</p>
                    <p>{formData.academicInfo.degree} ALUMNI</p>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Address Information Card */}
          <div className="info-card">
            <h3>Address Information</h3>
            {isEditing ? (
              <div className="edit-form">
                <div className="form-group">
                  <label htmlFor="address-autocomplete">Address</label>
                  <AddressAutocomplete
                    value={formData.address}
                    onChange={handleAddressChange}
                    placeholder="Start typing your address..."
                    className="form-input"
                  />
                  <small className="form-help-text" style={{ display: 'block', marginTop: '4px', color: '#666', fontSize: '12px' }}>
                    Start typing to see address suggestions. Select an address to auto-fill the fields below.
                  </small>
                </div>
                <div className="form-group">
                  <label htmlFor="address-street">Street Address</label>
                  <input
                    type="text"
                    id="address-street"
                    name="address.street"
                    placeholder="Street Address"
                    value={formData.address.street || ''}
                    onChange={handleInputChange}
                    className="form-input"
                  />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="address-city">Municipality / City (current residence)</label>
                    <input
                      type="text"
                      id="address-city"
                      name="address.city"
                      placeholder="Municipality / City (current residence)"
                      value={formData.address.city || ''}
                      onChange={handleInputChange}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="address-state">Province (current residence / address)</label>
                    <input
                      type="text"
                      id="address-state"
                      name="address.state"
                      placeholder="Province (current residence / address)"
                      value={formData.address.state || ''}
                      onChange={handleInputChange}
                      className="form-input"
                    />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="address-country">Country</label>
                    <input
                      type="text"
                      id="address-country"
                      name="address.country"
                      placeholder="Country"
                      value={formData.address.country || ''}
                      onChange={handleInputChange}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="address-zipCode">Zip/Postal Code</label>
                    <input
                      type="text"
                      id="address-zipCode"
                      name="address.zipCode"
                      placeholder="Zip/Postal Code"
                      value={formData.address.zipCode || ''}
                      onChange={handleInputChange}
                      className="form-input"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="info-list">
                {formData.address.street && <p><strong>Street:</strong> {formData.address.street}</p>}
                {formData.address.city && <p><strong>City:</strong> {formData.address.city}</p>}
                {formData.address.state && <p><strong>State/Province:</strong> {formData.address.state}</p>}
                {formData.address.zipCode && <p><strong>Zip/Postal Code:</strong> {formData.address.zipCode}</p>}
                {formData.address.country && <p><strong>Country:</strong> {formData.address.country}</p>}
                {!formData.address.street && !formData.address.city && !formData.address.state && !formData.address.country && (
                  <p className="text-muted">No address information available</p>
                )}
              </div>
            )}
          </div>

          {/* Educational Information Card */}
          <div className="info-card">
            <h3>Educational Information</h3>
            {isEditing ? (
              <div className="edit-form">
                <div className="form-group">
                  <label htmlFor="studentId">Student ID *</label>
                  <input
                    id="studentId"
                    type="text"
                    name="academicInfo.studentId"
                    placeholder="Enter your student ID"
                    value={formData.academicInfo.studentId}
                    onChange={handleInputChange}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="degree">Degree *</label>
                  <select
                    id="degree"
                    name="academicInfo.degree"
                    value={formData.academicInfo.degree}
                    onChange={handleInputChange}
                    className="form-input"
                  >
                    <option value="">Select Degree</option>
                    {degreeOptions.map(degree => (
                      <option key={degree} value={degree}>{degree}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="major">Major/Course</label>
                  <select
                    id="major"
                    name="academicInfo.major"
                    value={formData.academicInfo.major}
                    onChange={handleInputChange}
                    className="form-input"
                    disabled={!formData.academicInfo.degree || loadingCourses}
                  >
                    <option value="">Select Major/Course</option>
                    {getGroupedCourses().map(group => (
                      <optgroup key={group.college} label={group.college}>
                        {group.courses.map(course => (
                          <option key={course._id} value={course.courseName}>
                            {course.courseName}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="graduationYear">Graduation Year</label>
                  <input
                    id="graduationYear"
                    type="number"
                    name="academicInfo.graduationYear"
                    placeholder="e.g., 2027"
                    value={formData.academicInfo.graduationYear}
                    onChange={handleInputChange}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="gpa">GPA</label>
                  <input
                    id="gpa"
                    type="text"
                    name="academicInfo.gpa"
                    placeholder="e.g., 1.00"
                    value={formData.academicInfo.gpa}
                    onChange={handleInputChange}
                    className="form-input"
                  />
                </div>
                <div className="form-group achievements-group">
                  <div className="achievements-header">
                    <label htmlFor="achievements"><strong>Achievements/Honors:</strong></label>
                    <button
                      id="achievements"
                      type="button"
                      className="achievements-toggle"
                      onClick={() => setAchievementsExpanded(!achievementsExpanded)}
                    >
                      <span>{achievementsExpanded ? '▼' : '▶'}</span>
                      <span>{achievementsExpanded ? 'Hide' : 'Show'} Options</span>
                    </button>
                  </div>

                  {/* Show selected achievements summary when collapsed */}
                  {!achievementsExpanded && (formData.academicInfo.honors || []).length > 0 && (
                    <div className="achievements-summary">
                      <span className="selected-count">{(formData.academicInfo.honors || []).length} selected</span>
                      <div className="selected-tags">
                        {(formData.academicInfo.honors || []).slice(0, 3).map((honor, index) => (
                          <span key={index} className="achievement-tag">{honor}</span>
                        ))}
                        {(formData.academicInfo.honors || []).length > 3 && (
                          <span className="achievement-tag-more">+{(formData.academicInfo.honors || []).length - 3} more</span>
                        )}
                      </div>
                    </div>
                  )}

                  {achievementsExpanded && (
                    <>
                      <div className="achievements-checkbox-group">
                        {[
                          "Dean's Lister",
                          "Cum Laude",
                          "Magna Cum Laude",
                          "Summa Cum Laude",
                          "Best Capstone Project",
                          "Best Thesis",
                          "Student Leader",
                          "Student Government Officer",
                          "Academic Excellence Award",
                          "Research Award",
                          "Outstanding Student",
                          "Athletic Achievement",
                          "Community Service Award",
                          "Leadership Award",
                          "Scholarship Recipient",
                          "Honor Society Member"
                        ].map((honor) => (
                          <label key={honor} className="achievement-checkbox-label">
                            <input
                              type="checkbox"
                              checked={(formData.academicInfo.honors || []).includes(honor)}
                              onChange={(e) => {
                                const currentHonors = formData.academicInfo.honors || [];
                                const updatedHonors = e.target.checked
                                  ? [...currentHonors, honor]
                                  : currentHonors.filter(h => h !== honor);

                                setFormData(prev => {
                                  const updated = {
                                    ...prev,
                                    academicInfo: {
                                      ...prev.academicInfo,
                                      honors: updatedHonors
                                    }
                                  };
                                  // Enable save button when form is modified
                                  if (originalData && JSON.stringify(updated) !== JSON.stringify(originalData)) {
                                    setSaveEnabled(true);
                                  }
                                  return updated;
                                });
                              }}
                            />
                            <span>{honor}</span>
                          </label>
                        ))}
                      </div>
                      {/* Display custom honors that aren't in the predefined list */}
                      {(() => {
                        const predefinedHonors = [
                          "Dean's Lister",
                          "Cum Laude",
                          "Magna Cum Laude",
                          "Summa Cum Laude",
                          "Best Capstone Project",
                          "Best Thesis",
                          "Student Leader",
                          "Student Government Officer",
                          "Academic Excellence Award",
                          "Research Award",
                          "Outstanding Student",
                          "Athletic Achievement",
                          "Community Service Award",
                          "Leadership Award",
                          "Scholarship Recipient",
                          "Honor Society Member"
                        ];
                        const currentHonors = formData.academicInfo.honors || [];
                        const customHonors = currentHonors.filter(h => !predefinedHonors.includes(h));

                        if (customHonors.length > 0) {
                          return (
                            <div className="custom-honors-section">
                              <small className="custom-honors-label">
                                Additional Achievements (from previous entries):
                              </small>
                              <div className="custom-honors-tags">
                                {customHonors.map((honor, index) => (
                                  <span key={index} className="achievement-tag">
                                    {honor}
                                  </span>
                                ))}
                              </div>
                              <small className="custom-honors-note">
                                These will be preserved when you save.
                              </small>
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="info-list">
                <p><strong>Student ID:</strong> {formData.academicInfo.studentId}</p>
                <p><strong>Course:</strong> {formData.academicInfo.degree}</p>
                <p><strong>Major:</strong> {formData.academicInfo.major}</p>
                <p><strong>Year Graduated:</strong> {formData.academicInfo.graduationYear}</p>
                <p><strong>GPA:</strong> {formData.academicInfo.gpa}</p>
                {formData.academicInfo.honors && formData.academicInfo.honors.length > 0 && (
                  <div className="achievements">
                    <p style={{ gridColumn: '1 / -1', marginBottom: '4px' }}><strong>Achievements:</strong></p>
                    <ul>
                      {formData.academicInfo.honors.map((honor, index) => (
                        <li key={index}>{honor}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Current Information Card */}
          <div className="info-card">
            <h3>Current Information</h3>
            {isEditing ? (
              <div className="edit-form">
                <div className="form-group">
                  <label htmlFor="currentPosition">Current Position</label>
                  <input
                    id="currentPosition"
                    type="text"
                    name="currentJob.title"
                    placeholder="e.g., CEO, Senior Developer, Manager"
                    value={formData.professionalInfo.currentJob.title}
                    onChange={handleInputChange}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="company">Company</label>
                  <input
                    id="company"
                    type="text"
                    name="currentJob.company"
                    placeholder="Enter company name"
                    value={formData.professionalInfo.currentJob.company}
                    onChange={handleInputChange}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="industry">Industry</label>
                  <input
                    id="industry"
                    type="text"
                    name="currentJob.industry"
                    placeholder="e.g., Education, Technology, Healthcare"
                    value={formData.professionalInfo.currentJob.industry}
                    onChange={handleInputChange}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="location">Location</label>
                  <input
                    id="location"
                    type="text"
                    name="currentJob.location"
                    placeholder="Enter work location"
                    value={formData.professionalInfo.currentJob.location}
                    onChange={handleInputChange}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="startDate">Start Date</label>
                  <input
                    id="startDate"
                    type="date"
                    name="currentJob.startDate"
                    placeholder="Select start date"
                    value={formData.professionalInfo.currentJob.startDate}
                    onChange={handleInputChange}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="skills">Skills</label>
                  <input
                    id="skills"
                    type="text"
                    name="currentJob.skills"
                    placeholder="e.g., Network troubleshooting, Web development, Database management"
                    value={skillsInputValue}
                    onChange={handleInputChange}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="certifications">Certifications</label>
                  <textarea
                    id="certifications"
                    name="professionalInfo.certifications"
                    placeholder="e.g., TESDA NC II in Computer Systems Servicing, PMP, Microsoft Azure Fundamentals (separate with commas)"
                    value={certificationsInputValue}
                    onChange={handleInputChange}
                    className="form-input"
                    rows={3}
                  />
                  <small className="form-help-text" style={{ color: '#666' }}>
                    Separate multiple certifications with commas.
                  </small>
                </div>
              </div>
            ) : (
              <div className="info-list">
                <p><strong>Current Position:</strong> {formData.professionalInfo.currentJob.title}</p>
                <p><strong>Company:</strong> {formData.professionalInfo.currentJob.company}</p>
                <p><strong>Industry:</strong> {formData.professionalInfo.currentJob.industry}</p>
                <p><strong>Location:</strong> {formData.professionalInfo.currentJob.location}</p>
                <p><strong>Start Date:</strong> {formatDate(formData.professionalInfo.currentJob.startDate) || 'Not specified'}</p>
                <div className="skills-section">
                  <p style={{ gridColumn: '1 / -1', marginBottom: '4px' }}><strong>Skills:</strong></p>
                  <ul>
                    {formData.professionalInfo.skills && formData.professionalInfo.skills.length > 0 ? (
                      formData.professionalInfo.skills.map((skill, index) => (
                        <li key={index}>{skill}</li>
                      ))
                    ) : (
                      <li>No skills listed</li>
                    )}
                  </ul>
                </div>
                <div className="skills-section">
                  <p style={{ gridColumn: '1 / -1', marginBottom: '4px' }}><strong>Certifications:</strong></p>
                  <ul>
                    {formData.professionalInfo.certifications && formData.professionalInfo.certifications.length > 0 ? (
                      formData.professionalInfo.certifications.map((cert, index) => (
                        <li key={index}>{cert}</li>
                      ))
                    ) : (
                      <li>No certifications listed</li>
                    )}
                  </ul>
                </div>
              </div>
            )}
          </div>

          {/* Save Button and Messages */}
          {isEditing && (
            <div className="save-section">
              <button
                className="save-btn"
                onClick={handleSave}
                disabled={saveLoading || !saveEnabled}
              >
                {saveLoading ? 'Saving...' : 'Save Changes'}
              </button>
              {saveSuccess && (
                <div className="success-message">
                  ✓ Profile updated successfully!
                </div>
              )}
            </div>
          )}
        </div>
      </div>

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
    </div>
  )
}

export default Profile
