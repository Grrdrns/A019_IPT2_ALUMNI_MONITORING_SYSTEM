import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import './ForgotPassword.css'

const ForgotPassword = () => {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsLoading(true)
    setError('')
    setMessage('')

    try {
      const response = await axios.post('/api/auth/forgot-password', {
        email: email.trim()
      })

      if (response.data.success) {
        // Email exists - show success message and redirect
        setMessage(response.data.message)
        setEmail('')

        // Redirect to login after 2 seconds
        setTimeout(() => {
          navigate('/login', {
            state: { message: response.data.message }
          })
        }, 2000)
      } else {
        // Email not found - show error message
        setError(response.data.message || 'Email not found in our system.')
      }
    } catch (error) {
      console.error('Forgot password error:', error)

      if (error.response?.data?.message) {
        setError(error.response.data.message)
      } else {
        setError('Failed to process request. Please try again.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="forgot-password-container">
      <div className="forgot-password-card">
        <div className="forgot-password-header">
          <div className="logo">
            <div className="logo-shield">
              <div className="shield-blue"></div>
              <div className="shield-yellow"></div>
              <div className="shield-red"></div>
            </div>
          </div>
          <h1 className="header-title">BUKSU: Alumni MS</h1>
        </div>

        <h2 className="forgot-password-title">Reset Password</h2>
        <p className="forgot-password-subtitle">
          Enter your email address and we'll send you a link to reset your password.
        </p>

        {message && (
          <div className="success-message">
            {message}
          </div>
        )}

        {error && (
          <div className="error-message">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="forgot-password-form">
          <div className="form-group">
            <input
              type="email"
              name="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="form-input"
              required
              disabled={isLoading}
            />
          </div>

          <button type="submit" className="reset-btn" disabled={isLoading}>
            {isLoading ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>

        <div className="back-to-login">
          <Link to="/login">
            ← Back to Login
          </Link>
        </div>
      </div>
    </div>
  )
}

export default ForgotPassword
