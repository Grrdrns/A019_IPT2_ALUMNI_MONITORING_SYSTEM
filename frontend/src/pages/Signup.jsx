import { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import axios from 'axios'
import { validatePhoneNumber, formatPhoneNumberAsYouType } from '../utils/phoneValidator'
import { validateEmail } from '../utils/emailValidator'
import analytics from '../services/analytics'
import AuthService from '../services/AuthService'
import './Signup.css'

const Signup = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    firstName: '',
    lastName: '',
    phone: '',
    dateOfBirth: '',
    gender: '',
    studentId: '',
    graduationYear: '',
    degree: '',
    major: ''
  })

  const [errors, setErrors] = useState({})
  const [isLoading, setIsLoading] = useState(false)
  const [courses, setCourses] = useState([])
  const [loadingCourses, setLoadingCourses] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  // Fetch courses on component mount
  useEffect(() => {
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
    fetchCourses()
  }, [])

  // Get unique degree levels
  const degreeOptions = ['Undergraduate', 'Postgraduate']

  // Get courses filtered by selected degree
  const getFilteredCourses = () => {
    if (!formData.degree) {
      return courses
    }
    return courses.filter(course => course.level === formData.degree)
  }

  // Group courses by college (similar to ARUCourseCoordinators)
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

  const handleChange = (e) => {
    let value = e.target.value

    // Auto-format phone numbers as user types
    if (e.target.name === 'phone') {
      const formatted = formatPhoneNumberAsYouType(value, 'PH')
      value = formatted
    }

    // Real-time email validation
    if (e.target.name === 'email') {
      // Real-time email validation (don't normalize while typing)
      if (value && value.trim().length > 0) {
        const emailValidation = validateEmail(value)
        setErrors(prev => {
          if (!emailValidation.isValid) {
            // Show error immediately if email is invalid
            return {
              ...prev,
              email: emailValidation.error
            }
          } else {
            // Clear error if email becomes valid
            if (prev.email && prev.email !== 'email is required') {
              return {
                ...prev,
                email: ''
              }
            }
          }
          return prev
        })
      } else {
        // Clear error if email field is empty (but don't clear required error)
        setErrors(prev => {
          if (prev.email && prev.email !== 'email is required') {
            return {
              ...prev,
              email: ''
            }
          }
          return prev
        })
      }
    }

    // If degree changes, reset major if it's not valid for the new degree
    if (e.target.name === 'degree') {
      const filteredCourses = courses.filter(course => course.level === value)
      const validMajors = filteredCourses.map(c => c.courseName)
      if (formData.major && !validMajors.includes(formData.major)) {
        setFormData(prev => ({
          ...prev,
          [e.target.name]: value,
          major: ''
        }))
        // Clear major error when resetting
        if (errors.major) {
          setErrors(prev => ({
            ...prev,
            major: ''
          }))
        }
        // Clear degree error
        if (errors.degree) {
          setErrors(prev => ({
            ...prev,
            degree: ''
          }))
        }
        return // Exit early to avoid double update
      }
    }

    setFormData({
      ...formData,
      [e.target.name]: value
    })

    // clear error when user starts typing (except for email which is handled above)
    if (e.target.name !== 'email' && errors[e.target.name]) {
      setErrors({
        ...errors,
        [e.target.name]: ''
      })
    }
  }

  const validateForm = () => {
    const newErrors = {}

    // basic validation
    if (!formData.email) newErrors.email = 'email is required'
    if (!formData.password) newErrors.password = 'password is required'
    if (formData.password.length < 6) newErrors.password = 'password must be at least 6 characters'
    if (formData.password !== formData.confirmPassword) newErrors.confirmPassword = 'passwords do not match'
    if (!formData.firstName) newErrors.firstName = 'first name is required'
    if (!formData.lastName) newErrors.lastName = 'last name is required'
    if (!formData.phone || !formData.phone.trim()) newErrors.phone = 'phone number is required'
    if (!formData.dateOfBirth) newErrors.dateOfBirth = 'date of birth is required'
    if (!formData.gender) newErrors.gender = 'gender is required'
    if (!formData.studentId) newErrors.studentId = 'student id is required'
    if (!formData.graduationYear) newErrors.graduationYear = 'graduation year is required'
    if (!formData.degree) newErrors.degree = 'degree is required'
    if (!formData.major) newErrors.major = 'major is required'

    // email validation
    if (formData.email && formData.email.trim()) {
      const emailValidation = validateEmail(formData.email)
      if (!emailValidation.isValid) {
        newErrors.email = emailValidation.error
      }
    }

    // phone validation
    if (formData.phone && formData.phone.trim()) {
      const phoneValidation = validatePhoneNumber(formData.phone, 'PH')
      if (!phoneValidation.isValid) {
        newErrors.phone = phoneValidation.error
      }
    }

    // graduation year validation
    const currentYear = new Date().getFullYear()
    if (formData.graduationYear && (formData.graduationYear < 1950 || formData.graduationYear > currentYear + 5)) {
      newErrors.graduationYear = 'invalid graduation year'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    setIsLoading(true)
    setErrors({})

    try {
      // Get role from navigation state, default to 'alumni'
      const selectedRole = location.state?.role || 'alumni'

      // Normalize email to lowercase before sending (best practice)
      const normalizedEmail = formData.email ? formData.email.trim().toLowerCase() : formData.email

      const response = await axios.post('http://localhost:5000/api/auth/register', {
        email: normalizedEmail,
        password: formData.password,
        firstName: formData.firstName,
        lastName: formData.lastName,
        phone: formData.phone,
        dateOfBirth: formData.dateOfBirth,
        gender: formData.gender,
        studentId: formData.studentId,
        graduationYear: parseInt(formData.graduationYear),
        degree: formData.degree,
        major: formData.major,
        role: selectedRole
      })

      // Track signup in Google Analytics
      analytics.trackSignup('email')

      // Set user role for analytics
      analytics.setUserRole(selectedRole)

      // Set user ID if available
      if (response.data.user?.id) {
        analytics.setUserId(response.data.user.id)
      }

      // redirect to login page based on role
      const loginPath = selectedRole === 'aru' ? '/aru/login' :
        selectedRole === 'acc' ? '/acc/login' :
          '/alumni/login'

      navigate(loginPath, {
        state: {
          role: selectedRole,
          message: 'Account created successfully! Please log in with your credentials.'
        }
      })

    } catch (error) {
      console.error('registration error:', error)

      // Track signup errors
      analytics.trackError('Signup failed', 'Signup page')

      if (error.response?.data?.message) {
        setErrors({ general: error.response.data.message })
      } else if (error.response?.data?.errors) {
        // handle validation errors from server
        const serverErrors = {}
        error.response.data.errors.forEach(err => {
          serverErrors[err.param] = err.msg
        })
        setErrors(serverErrors)
      } else {
        setErrors({ general: 'registration failed. please try again.' })
      }
    } finally {
      setIsLoading(false)
    }
  }

  const handleGoogleCallback = async (response) => {
    try {
      setIsLoading(true);
      setErrors({});

      const res = await axios.post('http://localhost:5000/api/auth/google', {
        token: response.credential
      });

      // Use AuthService to set token and sync axios defaults
      // Clear all storage before setting new token for Google signup
      AuthService.clearAllStorage()
      AuthService.setToken(res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));

      // Dispatch event to notify components of account change
      window.dispatchEvent(new CustomEvent('userAccountChanged', {
        detail: { userId: res.data.user.id, user: res.data.user }
      }))

      // Track Google signup in Google Analytics
      analytics.trackSignup('google')

      // Set user role and ID for analytics
      if (res.data.user.role) {
        analytics.setUserRole(res.data.user.role)
      }
      if (res.data.user.id) {
        analytics.setUserId(res.data.user.id)
      }

      // Redirect based on roles (Google Auth doesn't support ARU, so no password change check needed)
      if (res.data.user.roles.includes('admin')) {
        navigate('/admin/dashboard');
      } else if (res.data.user.roles.includes('alumni')) {
        navigate('/alumni/dashboard');
      } else if (res.data.user.role === 'aru') {
        navigate('/aru/dashboard');
      } else {
        navigate('/dashboard');
      }
    } catch (error) {
      console.error('Google signup error:', error);

      // Track Google signup errors
      analytics.trackError('Google signup failed', 'Signup page');

      if (error.response?.data?.message) {
        setErrors({ general: error.response.data.message });
      } else {
        setErrors({ general: 'Google signup failed. Please try again.' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    // Initialize Google Sign-In
    const initGoogleSignIn = () => {
      if (window.google) {
        const buttonElement = document.getElementById("googleSignUpButton");
        if (buttonElement) {
          google.accounts.id.initialize({
            client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
            callback: handleGoogleCallback
          });

          google.accounts.id.renderButton(
            buttonElement,
            { theme: "outline", size: "large", width: buttonElement.offsetWidth || 400 }
          );
        }
      }
    };

    // Wait a bit for the DOM to be ready
    const timer = setTimeout(initGoogleSignIn, 100);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="signup-container">
      <div className="signup-card">
        {/* header with logo */}
        <div className="signup-header">
          <div className="logo">
            <div className="logo-shield">
              <div className="shield-blue"></div>
              <div className="shield-yellow"></div>
              <div className="shield-red"></div>
            </div>
          </div>
          <h1 className="header-title">BUKSU: Alumni MS</h1>
        </div>

        {/* signup title */}
        <h2 className="signup-title">Sign Up</h2>

        {/* error message */}
        {errors.general && (
          <div className="error-message">
            {errors.general}
          </div>
        )}

        {/* signup form */}
        <form onSubmit={handleSubmit} className="signup-form">
          {/* personal information */}
          <div className="form-section">
            <h3 className="section-title">personal information</h3>

            <div className="form-row">
              <div className="form-group">
                <input
                  type="text"
                  name="firstName"
                  placeholder="first name"
                  value={formData.firstName}
                  onChange={handleChange}
                  className={`form-input ${errors.firstName ? 'error' : ''}`}
                  required
                />
                {errors.firstName && <span className="field-error">{errors.firstName}</span>}
              </div>

              <div className="form-group">
                <input
                  type="text"
                  name="lastName"
                  placeholder="last name"
                  value={formData.lastName}
                  onChange={handleChange}
                  className={`form-input ${errors.lastName ? 'error' : ''}`}
                  required
                />
                {errors.lastName && <span className="field-error">{errors.lastName}</span>}
              </div>
            </div>

            <div className="form-group">
              <input
                type="email"
                name="email"
                placeholder="email address"
                value={formData.email}
                onChange={handleChange}
                onBlur={(e) => {
                  // Normalize email to lowercase when user leaves the field
                  if (e.target.value && e.target.value.trim()) {
                    const normalized = e.target.value.trim().toLowerCase()
                    if (normalized !== e.target.value) {
                      handleChange({ target: { name: 'email', value: normalized } })
                    }
                  }
                }}
                className={`form-input ${errors.email ? 'error' : ''}`}
                autoComplete="email"
                required
              />
              {errors.email && <span className="field-error">{errors.email}</span>}
            </div>

            <div className="form-group">
              <input
                type="tel"
                name="phone"
                placeholder="phone number"
                value={formData.phone}
                onChange={handleChange}
                className={`form-input ${errors.phone ? 'error' : ''}`}
                required
              />
              {errors.phone && <span className="field-error">{errors.phone}</span>}
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="dateOfBirth" className="form-label">
                  Date of Birth
                </label>
                <input
                  type="date"
                  id="dateOfBirth"
                  name="dateOfBirth"
                  value={formData.dateOfBirth}
                  onChange={handleChange}
                  className={`form-input ${errors.dateOfBirth ? 'error' : ''}`}
                  required
                />
                {errors.dateOfBirth && <span className="field-error">{errors.dateOfBirth}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="gender" className="form-label">
                  Gender
                </label>
                <select
                  id="gender"
                  name="gender"
                  value={formData.gender}
                  onChange={handleChange}
                  className={`form-input ${errors.gender ? 'error' : ''}`}
                  required
                >
                  <option value="">select gender</option>
                  <option value="male">male</option>
                  <option value="female">female</option>
                  <option value="other">other</option>
                </select>
                {errors.gender && <span className="field-error">{errors.gender}</span>}
              </div>
            </div>
          </div>

          {/* academic information */}
          <div className="form-section">
            <h3 className="section-title">academic information</h3>

            <div className="form-group">
              <input
                type="text"
                name="studentId"
                placeholder="student id"
                value={formData.studentId}
                onChange={handleChange}
                className={`form-input ${errors.studentId ? 'error' : ''}`}
                required
              />
              {errors.studentId && <span className="field-error">{errors.studentId}</span>}
            </div>

            <div className="form-row">
              <div className="form-group">
                <input
                  type="number"
                  name="graduationYear"
                  placeholder="graduation year"
                  value={formData.graduationYear}
                  onChange={handleChange}
                  className={`form-input ${errors.graduationYear ? 'error' : ''}`}
                  min="1950"
                  max="2030"
                  required
                />
                {errors.graduationYear && <span className="field-error">{errors.graduationYear}</span>}
              </div>

              <div className="form-group">
                <select
                  name="degree"
                  value={formData.degree}
                  onChange={handleChange}
                  className={`form-input ${errors.degree ? 'error' : ''}`}
                  required
                >
                  <option value="">select degree</option>
                  {degreeOptions.map(degree => (
                    <option key={degree} value={degree}>{degree}</option>
                  ))}
                </select>
                {errors.degree && <span className="field-error">{errors.degree}</span>}
              </div>
            </div>

            <div className="form-group">
              <select
                name="major"
                value={formData.major}
                onChange={handleChange}
                className={`form-input ${errors.major ? 'error' : ''}`}
                required
                disabled={!formData.degree || loadingCourses}
              >
                <option value="">select major/course</option>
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
              {!formData.degree && (
                <span style={{ fontSize: '12px', color: '#666', marginTop: '4px', display: 'block' }}>
                  Please select a degree first
                </span>
              )}
              {errors.major && <span className="field-error">{errors.major}</span>}
            </div>
          </div>

          {/* account information */}
          <div className="form-section">
            <h3 className="section-title">account information</h3>

            <div className="form-group">
              <div style={{ position: 'relative', width: '100%' }}>
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  placeholder="password"
                  value={formData.password}
                  onChange={handleChange}
                  className={`form-input ${errors.password ? 'error' : ''}`}
                  required
                  style={{
                    paddingRight: '40px',
                    width: '100%',
                    boxSizing: 'border-box'
                  }}
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowPassword(!showPassword);
                  }}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#64748b',
                    width: '20px',
                    height: '20px',
                    pointerEvents: 'auto',
                    zIndex: 10
                  }}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = '#334155';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = '#64748b';
                  }}
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block' }}>
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                      <line x1="1" y1="1" x2="23" y2="23"></line>
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block' }}>
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                      <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                  )}
                </button>
              </div>
              {errors.password && <span className="field-error">{errors.password}</span>}
            </div>

            <div className="form-group">
              <div style={{ position: 'relative', width: '100%' }}>
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  name="confirmPassword"
                  placeholder="confirm password"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  className={`form-input ${errors.confirmPassword ? 'error' : ''}`}
                  required
                  style={{
                    paddingRight: '40px',
                    width: '100%',
                    boxSizing: 'border-box'
                  }}
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowConfirmPassword(!showConfirmPassword);
                  }}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#64748b',
                    width: '20px',
                    height: '20px',
                    pointerEvents: 'auto',
                    zIndex: 10
                  }}
                  title={showConfirmPassword ? 'Hide password' : 'Show password'}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = '#334155';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = '#64748b';
                  }}
                  tabIndex={-1}
                >
                  {showConfirmPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block' }}>
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                      <line x1="1" y1="1" x2="23" y2="23"></line>
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block' }}>
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                      <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                  )}
                </button>
              </div>
              {errors.confirmPassword && <span className="field-error">{errors.confirmPassword}</span>}
            </div>
          </div>

          <button type="submit" className="signup-btn" disabled={isLoading}>
            {isLoading ? 'creating account...' : 'sign up'}
          </button>
        </form>

        {/* login link */}
        <div className="login-link">
          <Link
            to={location.state?.role === 'aru' ? '/aru/login' :
              location.state?.role === 'acc' ? '/acc/login' :
                '/alumni/login'}
            state={{ role: location.state?.role || 'alumni' }}
          >
            Hey there, alumnus! Log in
          </Link>
        </div>

        {/* google signup button */}
        <div className="google-signup-container">
          <div
            id="googleSignUpButton"
            className="google-button"
          ></div>
        </div>
      </div>
    </div>
  )
}

export default Signup
