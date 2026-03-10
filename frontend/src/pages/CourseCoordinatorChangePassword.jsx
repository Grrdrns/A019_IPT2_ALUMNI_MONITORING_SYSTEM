import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import axios from 'axios'
import Swal from 'sweetalert2'
import './ARUChangePassword.css'
import '../styles/alerts.css'

const CourseCoordinatorChangePassword = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [formData, setFormData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  })
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  // Handle navigation messages from location.state
  useEffect(() => {
    if (location.state?.message) {
      Swal.fire({
        icon: 'info',
        title: 'Information',
        text: location.state.message,
        confirmButtonColor: '#3b82f6',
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

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    })
    // clear error when user starts typing
    if (error) {
      setError('')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsLoading(true)
    setError('')

    // validate passwords match
    if (formData.newPassword !== formData.confirmPassword) {
      const errorMsg = 'New passwords do not match'
      setError(errorMsg)
      await Swal.fire({
        icon: 'error',
        title: 'Validation Error',
        text: errorMsg,
        confirmButtonColor: '#ef4444',
        confirmButtonText: 'OK',
        customClass: {
          popup: 'swal-popup',
          title: 'swal-title',
          confirmButton: 'swal-btn swal-btn--danger'
        }
      })
      setIsLoading(false)
      return
    }

    // validate password length
    if (formData.newPassword.length < 6) {
      const errorMsg = 'New password must be at least 6 characters long'
      setError(errorMsg)
      await Swal.fire({
        icon: 'error',
        title: 'Validation Error',
        text: errorMsg,
        confirmButtonColor: '#ef4444',
        confirmButtonText: 'OK',
        customClass: {
          popup: 'swal-popup',
          title: 'swal-title',
          confirmButton: 'swal-btn swal-btn--danger'
        }
      })
      setIsLoading(false)
      return
    }

    // validate current password is provided
    if (!formData.currentPassword) {
      const errorMsg = 'Please enter your current password'
      setError(errorMsg)
      await Swal.fire({
        icon: 'error',
        title: 'Validation Error',
        text: errorMsg,
        confirmButtonColor: '#ef4444',
        confirmButtonText: 'OK',
        customClass: {
          popup: 'swal-popup',
          title: 'swal-title',
          confirmButton: 'swal-btn swal-btn--danger'
        }
      })
      setIsLoading(false)
      return
    }

    try {
      const token = localStorage.getItem('token') || location.state?.token

      if (!token) {
        const errorMsg = 'Authentication required. Please log in again.'
        setError(errorMsg)
        await Swal.fire({
          icon: 'error',
          title: 'Authentication Required',
          text: errorMsg,
          confirmButtonColor: '#ef4444',
          confirmButtonText: 'OK',
          customClass: {
            popup: 'swal-popup',
            title: 'swal-title',
            confirmButton: 'swal-btn swal-btn--danger'
          }
        })
        setTimeout(() => {
          navigate('/login')
        }, 2000)
        return
      }

      await axios.put(
        'http://localhost:5000/api/auth/change-password',
        {
          currentPassword: formData.currentPassword,
          newPassword: formData.newPassword
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      )

      await Swal.fire({
        icon: 'success',
        title: 'Success',
        text: 'Password changed successfully! Redirecting to dashboard...',
        confirmButtonColor: '#10b981',
        confirmButtonText: 'OK',
        timer: 2000,
        timerProgressBar: true,
        customClass: {
          popup: 'swal-popup',
          title: 'swal-title',
          confirmButton: 'swal-btn swal-btn--primary'
        }
      })

      // redirect to Course Coordinator dashboard after 2 seconds
      setTimeout(() => {
        navigate('/course-coordinator/dashboard', {
          state: { message: 'Password changed successfully!' }
        })
      }, 2000)

    } catch (error) {
      console.error('Change password error:', error)

      const errorMsg = error.response?.data?.message || 'Failed to change password. Please try again.'
      setError(errorMsg)
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: errorMsg,
        confirmButtonColor: '#ef4444',
        confirmButtonText: 'OK',
        customClass: {
          popup: 'swal-popup',
          title: 'swal-title',
          confirmButton: 'swal-btn swal-btn--danger'
        }
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="aru-change-password-container">
      <div className="aru-change-password-card">
        <div className="change-password-header">
          <div className="logo">
            <div className="logo-shield">
              <div className="shield-blue"></div>
              <div className="shield-yellow"></div>
              <div className="shield-red"></div>
            </div>
          </div>
          <h1 className="header-title">BUKSU: Alumni MS</h1>
          <p className="subtitle">Course Coordinator</p>
        </div>

        <h2 className="change-password-title">Change Your Password</h2>

        {error && (
          <div className="alert alert-error">
            {error}
          </div>
        )}

        <div className="warning-box">
          <p><strong>⚠️ Security Notice:</strong></p>
          <p>You are using a temporary password. Please change it to a secure password of your choice.</p>
        </div>

        <form onSubmit={handleSubmit} className="change-password-form">
          <div className="form-group">
            <label>Current Password (Temporary Password)</label>
            <input
              type="password"
              name="currentPassword"
              placeholder="Enter your current temporary password"
              value={formData.currentPassword}
              onChange={handleChange}
              className="form-input"
              required
              disabled={isLoading}
            />
          </div>

          <div className="form-group">
            <label>New Password</label>
            <input
              type="password"
              name="newPassword"
              placeholder="Enter your new password (min. 6 characters)"
              value={formData.newPassword}
              onChange={handleChange}
              className="form-input"
              required
              disabled={isLoading}
              minLength={6}
            />
            <small className="form-hint">Password must be at least 6 characters long</small>
          </div>

          <div className="form-group">
            <label>Confirm New Password</label>
            <input
              type="password"
              name="confirmPassword"
              placeholder="Confirm your new password"
              value={formData.confirmPassword}
              onChange={handleChange}
              className="form-input"
              required
              disabled={isLoading}
              minLength={6}
            />
          </div>

          <button type="submit" className="change-password-btn" disabled={isLoading}>
            {isLoading ? 'Changing Password...' : 'Change Password'}
          </button>
        </form>

        <div className="help-text">
          <p>After changing your password, you will be redirected to your dashboard.</p>
        </div>
      </div>
    </div>
  )
}

export default CourseCoordinatorChangePassword

