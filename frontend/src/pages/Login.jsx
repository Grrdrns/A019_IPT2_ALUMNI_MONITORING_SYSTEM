import { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import axios from 'axios'
import ReCAPTCHA from 'react-google-recaptcha'
import analytics from '../services/analytics'
import AuthService from '../services/AuthService'
import './Login.css'

// debug: confirm Vite env site key is available in the browser
console.log('RECAPTCHA SITE KEY:', import.meta.env.VITE_RECAPTCHA_SITE_KEY)

const Login = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  })

  const [errors, setErrors] = useState({})
  const [isLoading, setIsLoading] = useState(false)
  const [captchaValue, setCaptchaValue] = useState(null)
  const [showPassword, setShowPassword] = useState(false)

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    })
    // clear error when user starts typing
    if (errors[e.target.name]) {
      setErrors({
        ...errors,
        [e.target.name]: ''
      })
    }
  }

  const handleCaptchaChange = (value) => {
    setCaptchaValue(value)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsLoading(true)
    setErrors({})

    if (!captchaValue) {
      setErrors({ general: 'Please complete the reCAPTCHA' })
      setIsLoading(false)
      return
    }

    try {
      const selectedRole = location.state?.role || 'alumni'

      const response = await axios.post('/api/auth/login', {
        email: formData.email,
        password: formData.password,
        role: selectedRole,
        captcha: captchaValue // send captcha token to backend
      })

      // Use AuthService to set token and sync axios defaults
      // Note: AuthService.login() already handles clearing storage and setting token
      // But since we're using direct axios call here, we need to clear and set manually
      AuthService.clearAllStorage()
      AuthService.setToken(response.data.token)
      localStorage.setItem('user', JSON.stringify(response.data.user))

      // Dispatch event to notify components of account change
      window.dispatchEvent(new CustomEvent('userAccountChanged', {
        detail: { userId: response.data.user.id, user: response.data.user }
      }))

      // Track login in Google Analytics
      analytics.trackLogin('email')

      // Set user role and ID for analytics
      if (response.data.user.role) {
        analytics.setUserRole(response.data.user.role)
      }
      if (response.data.user.id) {
        analytics.setUserId(response.data.user.id)
      }

      // Check if ARU or Course Coordinator user needs to change password on first login
      if (response.data.requirePasswordChange && (response.data.user.role === 'aru' || response.data.user.role === 'course-coordinator')) {
        const changePasswordPath = response.data.user.role === 'aru'
          ? '/aru/change-password'
          : '/course-coordinator/change-password'
        navigate(changePasswordPath, {
          state: {
            message: 'Please change your temporary password before continuing',
            token: response.data.token
          }
        })
        return
      }

      // Redirect based on roles
      if (response.data.user.roles.includes('admin')) {
        navigate('/admin/dashboard')
      } else if (response.data.user.roles.includes('alumni')) {
        navigate('/alumni/dashboard')
      } else if (response.data.user.role === 'aru') {
        navigate('/aru/dashboard')
      } else if (response.data.user.role === 'course-coordinator') {
        navigate('/course-coordinator/dashboard')
      } else {
        navigate('/dashboard')
      }

    } catch (error) {
      console.error('login error:', error)

      // Track login errors
      analytics.trackError('Login failed', 'Login page')

      if (error.response?.data?.message) {
        setErrors({ general: error.response.data.message })
      } else {
        setErrors({ general: 'Login failed. Please check your credentials.' })
      }
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    // Initialize Google Sign-In
    if (window.google) {
      google.accounts.id.initialize({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
        callback: handleGoogleCallback
      });

      google.accounts.id.renderButton(
        document.getElementById("googleSignInButton"),
        { theme: "outline", size: "large", width: document.getElementById("googleSignInButton").offsetWidth }
      );
    }
  }, []);

  const handleGoogleCallback = async (response) => {
    try {
      setIsLoading(true);
      setErrors({});

      const res = await axios.post('http://localhost:5000/api/auth/google', {
        token: response.credential
      });

      // Use AuthService to set token and sync axios defaults
      // Clear all storage before setting new token for Google login
      AuthService.clearAllStorage()
      AuthService.setToken(res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));

      // Dispatch event to notify components of account change
      window.dispatchEvent(new CustomEvent('userAccountChanged', {
        detail: { userId: res.data.user.id, user: res.data.user }
      }))

      // Track Google login in Google Analytics
      analytics.trackLogin('google')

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
      console.error('Google login error:', error);

      // Track Google login errors
      analytics.trackError('Google login failed', 'Login page');

      if (error.response?.data?.message) {
        setErrors({ general: error.response.data.message });
      } else {
        setErrors({ general: 'Google login failed. Please try again.' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-header">
          <div className="logo">
            <div className="logo-shield">
              <div className="shield-blue"></div>
              <div className="shield-yellow"></div>
              <div className="shield-red"></div>
            </div>
          </div>
          <h1 className="header-title">BUKSU: Alumni MS</h1>
        </div>

        <h2 className="login-title">Log In</h2>

        {location.state?.message && (
          <div className="success-message">
            {location.state.message}
          </div>
        )}

        {errors.general && (
          <div className="error-message">
            {errors.general}
          </div>
        )}

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <input
              type="email"
              name="email"
              placeholder="Email Address"
              value={formData.email}
              onChange={handleChange}
              className={`form-input ${errors.email ? 'error' : ''}`}
              required
            />
            {errors.email && <span className="field-error">{errors.email}</span>}
          </div>

          <div className="form-group">
            <div style={{ position: 'relative', width: '100%' }}>
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="Password"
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


          {/* reCAPTCHA */}
          <div className="recaptcha-wrapper">
            <ReCAPTCHA
              sitekey={import.meta.env.VITE_RECAPTCHA_SITE_KEY} // forRecaptcha: use Vite env variable
              onChange={handleCaptchaChange}
            />
          </div>

          <button type="submit" className="login-btn" disabled={isLoading}>
            {isLoading ? 'Logging in...' : 'Log In'}
          </button>
        </form>

        <div className="forgot-password-link">
          <Link to="/forgot-password">
            Forgot Password?
          </Link>
        </div>

        <div className="signup-link">
          <Link
            to="/signup"
            state={{ role: location.state?.role || 'alumni' }}
          >
            Don't have an account? Sign up
          </Link>
        </div>

        <div className="google-signin-container">
          <div
            id="googleSignInButton"
            className="google-button"
          ></div>
        </div>
      </div>
    </div>
  )
}

export default Login
