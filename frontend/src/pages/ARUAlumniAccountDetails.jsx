import { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import DashboardLayout from '../components/DashboardLayout'
import { useToast } from '../context/ToastContext'
import { useAccountChange } from '../hooks/useAccountChange'
import { showAlert } from '../utils/alert'
import './Dashboard.css'
import '../styles/alerts.css'

const ARUAlumniAccountDetails = () => {
  // Note: alumniId is already validated by ValidatedIdRoute wrapper
  // It will be a valid MongoDB ObjectId format or the component won't render
  const { alumniId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()

  const [user, setUser] = useState(null)
  const [alumni, setAlumni] = useState(null)
  const [tracer, setTracer] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [activityLogs, setActivityLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [isEditingStatus, setIsEditingStatus] = useState(false)
  const [statusSaving, setStatusSaving] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  // Define fetch functions using useCallback
  const fetchUserData = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        setError('Authentication required')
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
    } catch (err) {
      console.error('Error fetching user data:', err)
      setError('Failed to load user data')
      setLoading(false)
    }
  }, [])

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

  const fetchAlumniDetails = useCallback(async (skipErrorHandling = false) => {
    try {
      setLoading(true)
      const token = localStorage.getItem('token')
      if (!token) {
        if (!skipErrorHandling) {
          setError('Authentication required')
        }
        setLoading(false)
        return
      }

      const response = await axios.get(`http://localhost:5000/api/admin/alumni/${alumniId}`, {
        headers: { Authorization: `Bearer ${token}` }
      })

      if (!response.data?.alumni) {
        if (!skipErrorHandling) {
          setError('Alumni record not found')
        }
      } else {
        setAlumni(response.data.alumni)
        setTracer(response.data.tracer || {})
        setActivityLogs(response.data.activityLogs || [])
        setError(null)
      }
    } catch (err) {
      console.error('Error fetching alumni details:', err)
      if (!skipErrorHandling) {
        const errorMessage = err.response?.data?.message || 'Failed to load alumni details'
        setError(errorMessage)
        toast.show(errorMessage, 'error')
      }
    } finally {
      setLoading(false)
    }
  }, [alumniId, toast])

  // Detect account changes and refresh data
  useAccountChange(
    ({ userId, user: newUser }) => {
      // Account changed - clear all state and refetch data
      setUser(null)
      setAlumni(null)
      setActivityLogs([])
      setUnreadCount(0)
      setError(null)
      setLoading(true)
      // Refetch data for new account
      fetchUserData()
      fetchUnreadCount()
      if (alumniId) {
        fetchAlumniDetails()
      }
    },
    () => {
      // User logged out - clear state
      setUser(null)
      setAlumni(null)
      setActivityLogs([])
      navigate('/aru/login')
    }
  )

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
      fetchUserData()
      fetchUnreadCount()
    } else {
      setError('Authentication required')
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchUserData, fetchUnreadCount])

  useEffect(() => {
    if (user && alumniId) {
      fetchAlumniDetails()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, alumniId, fetchAlumniDetails])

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

  const handleRefresh = async () => {
    await Promise.all([fetchAlumniDetails(), fetchUnreadCount()])
  }

  const updateVerificationStatus = async (status) => {
    setMenuOpen(false)
    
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
        `http://localhost:5000/api/admin/alumni/${alumniId}/verification-status`,
        { status },
        { headers: { Authorization: `Bearer ${token}` } }
      )

      console.log('Status update response:', response.data)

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

        // Refresh alumni details without error handling - update was successful
        await fetchAlumniDetails(true)
      } else {
        throw new Error(response.data?.message || 'Update failed')
      }
    } catch (err) {
      console.error('Error updating verification status:', err)
      console.error('Error response:', err.response?.data)
      console.error('Error status:', err.response?.status)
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
      
      // Log more details in development
      if (process.env.NODE_ENV === 'development') {
        console.error('Full error details:', {
          message: err.message,
          response: err.response?.data,
          status: err.response?.status,
          statusText: err.response?.statusText
        })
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

  const formatAddress = (address) => {
    if (!address) return 'N/A'
    if (typeof address === 'string') return address || 'N/A'
    const parts = [address.street, address.city, address.state, address.zipCode, address.country].filter(Boolean)
    return parts.length ? parts.join(', ') : 'N/A'
  }

  const renderList = (items, emptyText = 'No data provided') => {
    if (!items || items.length === 0) {
      return <p style={{ margin: 0, color: '#64748b', fontSize: '12px' }}>{emptyText}</p>
    }
    return (
      <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12px', color: '#475569' }}>
        {items.map((item, index) => (
          <li key={`${item}-${index}`} style={{ marginBottom: '2px' }}>{item}</li>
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

  const detailGridStyle = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: '8px',
    marginTop: '8px'
  }

  const detailCardStyle = {
    background: '#f8fafc',
    padding: '8px 10px',
    borderRadius: '6px',
    border: '1px solid #e2e8f0'
  }

  const detailLabelStyle = {
    fontSize: '10px',
    textTransform: 'uppercase',
    color: '#64748b',
    marginBottom: '3px',
    letterSpacing: '0.05em',
    fontWeight: 600
  }

  const detailValueStyle = {
    margin: 0,
    fontSize: '12px',
    fontWeight: 500,
    color: '#1e293b'
  }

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
      icon: '📄',
      label: 'Approval of Documents',
      path: '/aru/approval-documents'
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
      activeItem="/aru/alumni-accounts"
      headerTitle="BUKSU: ARU"
      sidebarTitle="Alumni Coordination Hub"
      sidebarSubtitle="Administrative Dashboard"
      userEmail={user?.email}
      loading={loading}
    >
      <div className="dashboard-content" style={{ position: 'relative', paddingTop: '50px' }}>
        <button
          type="button"
          onClick={() => navigate('/aru/alumni-accounts')}
          style={{
            position: 'absolute',
            top: '24px',
            left: '12px',
            padding: '6px 10px',
            fontSize: '12px',
            background: 'transparent',
            border: '1px solid #e2e8f0',
            borderRadius: '4px',
            color: '#475569',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
            zIndex: 10
          }}
          onMouseEnter={(e) => {
            e.target.style.background = '#f8fafc'
            e.target.style.borderColor = '#cbd5e1'
          }}
          onMouseLeave={(e) => {
            e.target.style.background = 'transparent'
            e.target.style.borderColor = '#e2e8f0'
          }}
        >
          ← Back to Alumni List
        </button>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '12px', padding: '8px 12px', fontSize: '12px' }}>
            {error}
          </div>
        )}

        {!alumni && !loading && (
          <div className="info-card">
            <p style={{ margin: 0 }}>No alumni information available.</p>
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
                    {alumni.academicInfo?.degree || 'Program not specified'} • {alumni.academicInfo?.major || 'Major not specified'}
                  </p>
                  <p style={{ margin: 0, color: '#475569', fontSize: '11px' }}>
                    Student ID: {alumni.academicInfo?.studentId || 'N/A'} · Email: {alumni.userId?.email || 'N/A'}
                  </p>
                  {isEditingStatus && (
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
                      >
                        {statusSaving ? 'Saving...' : 'Mark Pending'}
                      </button>
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '8px', position: 'relative' }}>
                  {renderStatusBadge(alumni)}
                  {!isEditingStatus && (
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
                            onClick={() => {
                              setMenuOpen(false)
                              setIsEditingStatus(true)
                            }}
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
                            onClick={() => updateVerificationStatus('dominary')}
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
                  {isEditingStatus && (
                    <button
                      type="button"
                      onClick={() => setIsEditingStatus(false)}
                      style={{
                        padding: '6px 12px',
                        background: '#ffffff',
                        color: '#64748b',
                        border: '1px solid #e2e8f0',
                        borderRadius: '4px',
                        fontSize: '12px',
                        fontWeight: 500,
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
                        minWidth: '80px'
                      }}
                      onMouseEnter={(e) => {
                        e.target.style.background = '#f8fafc'
                        e.target.style.borderColor = '#cbd5e1'
                      }}
                      onMouseLeave={(e) => {
                        e.target.style.background = '#ffffff'
                        e.target.style.borderColor = '#e2e8f0'
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="info-card" style={{ marginBottom: '12px' }}>
              <h3 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '8px', color: '#1e293b' }}>Personal Information</h3>
              <div style={detailGridStyle}>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>First Name</div>
                  <p style={detailValueStyle}>{alumni.personalInfo?.firstName || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Middle Name</div>
                  <p style={detailValueStyle}>{alumni.personalInfo?.middleName || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Last Name</div>
                  <p style={detailValueStyle}>{alumni.personalInfo?.lastName || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Gender</div>
                  <p style={detailValueStyle}>{alumni.personalInfo?.gender || 'N/A'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Date of Birth</div>
                  <p style={detailValueStyle}>{formatDate(alumni.personalInfo?.dateOfBirth)}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Phone</div>
                  <p style={detailValueStyle}>{alumni.personalInfo?.phone || 'N/A'}</p>
                </div>
                <div style={{ ...detailCardStyle, gridColumn: '1 / -1' }}>
                  <div style={detailLabelStyle}>Address</div>
                  <p style={detailValueStyle}>{formatAddress(alumni.personalInfo?.address)}</p>
                </div>
              </div>
            </div>

            <div className="info-card" style={{ marginBottom: '12px' }}>
              <h3 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '8px', color: '#1e293b' }}>Academic Information</h3>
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
                  <p style={detailValueStyle}>{alumni.academicInfo?.gpa ?? 'N/A'}</p>
                </div>
              </div>
              <div style={{ marginTop: '10px' }}>
                <div style={detailLabelStyle}>Honors & Achievements</div>
                {renderList(alumni.academicInfo?.honors, 'No honors recorded')}
              </div>
            </div>

            <div className="info-card" style={{ marginBottom: '12px' }}>
              <h3 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '8px', color: '#1e293b' }}>Professional Information</h3>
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
              <div style={{ marginTop: '10px' }}>
                <div style={detailLabelStyle}>Job Description</div>
                <p style={{ ...detailValueStyle, fontWeight: 400, fontSize: '12px' }}>
                  {alumni.professionalInfo?.currentJob?.description || 'No description provided'}
                </p>
              </div>
              <div style={{ marginTop: '10px' }}>
                <div style={detailLabelStyle}>Skills</div>
                {renderList(alumni.professionalInfo?.skills, 'No skills listed')}
              </div>
              <div style={{ marginTop: '10px' }}>
                <div style={detailLabelStyle}>Certifications</div>
                {renderList(alumni.professionalInfo?.certifications, 'No certifications recorded')}
              </div>
            </div>

            {alumni.contactPreferences && (
              <div className="info-card" style={{ marginBottom: '12px' }}>
                <h3 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '8px', color: '#1e293b' }}>Communication Preferences</h3>
                <div style={detailGridStyle}>
                  <div style={detailCardStyle}>
                    <div style={detailLabelStyle}>Email Notifications</div>
                    <p style={detailValueStyle}>{alumni.contactPreferences.emailNotifications ? 'Enabled' : 'Disabled'}</p>
                  </div>
                  <div style={detailCardStyle}>
                    <div style={detailLabelStyle}>Notifications Muted</div>
                    <p style={detailValueStyle}>{alumni.contactPreferences.notificationsMuted ? 'Muted' : 'Active'}</p>
                  </div>
                </div>
              </div>
            )}

            {tracer && Object.keys(tracer).length > 0 && (
              <div className="info-card" style={{ marginBottom: '12px' }}>
                <h3 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '8px', color: '#1e293b' }}>Alumni Tracer Information</h3>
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

            <div className="info-card" style={{ marginBottom: '12px' }}>
              <h3 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '8px', color: '#1e293b' }}>Account Timeline</h3>
              <div style={detailGridStyle}>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Profile Status</div>
                  <p style={detailValueStyle}>{alumni.isProfileComplete ? 'Verified' : 'Pending'}</p>
                </div>
                <div style={detailCardStyle}>
                  <div style={detailLabelStyle}>Registered</div>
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
              </div>
            </div>

            <div className="info-card">
              <h3 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '8px', color: '#1e293b' }}>Recent Activity Logs</h3>
              {activityLogs.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12px' }}>
                  {activityLogs.map((log, index) => (
                    <li key={`${log._id}-${index}`} style={{ marginBottom: '6px' }}>
                      <p style={{ margin: 0, fontWeight: 500, fontSize: '12px', color: '#1e293b' }}>{log.description || log.action}</p>
                      <small style={{ color: '#64748b', fontSize: '10px' }}>{formatDateTime(log.timestamp)}</small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ color: '#64748b', margin: 0, fontSize: '12px' }}>No recent activity logs available.</p>
              )}
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  )
}

export default ARUAlumniAccountDetails


