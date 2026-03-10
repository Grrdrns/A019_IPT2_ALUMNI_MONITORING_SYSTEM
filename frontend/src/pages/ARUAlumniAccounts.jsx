import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import DashboardLayout from '../components/DashboardLayout'
import { useToast } from '../context/ToastContext'
import { useAccountChange } from '../hooks/useAccountChange'
import { showLoading, hideLoading } from '../utils/alert'
import './Dashboard.css'
import '../styles/alerts.css'

const ARUAlumniAccounts = () => {
  const navigate = useNavigate()
  const toast = useToast()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [alumni, setAlumni] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [statistics, setStatistics] = useState({
    totalUsers: 0,
    totalAlumniAccounts: 0,
    totalAdminAccounts: 0,
    activeUsers: 0,
    inactiveUsers: 0,
    pendingAccounts: 0
  })
  const [alumniStatus, setAlumniStatus] = useState({
    total: 0,
    verified: 0,
    pending: 0
  })
  const [pagination, setPagination] = useState({
    currentPage: 1,
    totalPages: 1,
    total: 0
  })
  const [search, setSearch] = useState('')
  const [searchField, setSearchField] = useState('all') // 'all', 'name', 'email', 'studentId', 'course'
  const [statusFilter, setStatusFilter] = useState('all') // 'all', 'verified', 'pending'
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const [loadingAlumni, setLoadingAlumni] = useState(false)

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

      // Verify user is ARU
      if (response.data.role !== 'aru') {
        setError('Unauthorized access')
        setLoading(false)
        return
      }

      setUser(response.data)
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

  const fetchStatistics = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        setLoading(false)
        return
      }

      const headers = { Authorization: `Bearer ${token}` }

      const [systemStatsRes, alumniStatusRes] = await Promise.all([
        axios.get('http://localhost:5000/api/admin/system-statistics', { headers }),
        axios.get('http://localhost:5000/api/admin/alumni-statistics', { headers })
      ])

      setStatistics(systemStatsRes.data || {})
      setAlumniStatus(alumniStatusRes.data || { total: 0, verified: 0, pending: 0 })
    } catch (err) {
      console.error('Error fetching statistics:', err)
      if (err.response?.status === 401 || err.response?.status === 403) {
        setError('Failed to load statistics. Please check your authentication.')
      } else {
        setError('Failed to load system statistics')
      }
    } finally {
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

  // Detect account changes and refresh data
  useAccountChange(
    ({ userId, user: newUser }) => {
      // Account changed - clear all state and refetch data
      setUser(null)
      setAlumni([])
      setStatistics({ totalUsers: 0, totalAlumniAccounts: 0, totalAdminAccounts: 0, activeUsers: 0, inactiveUsers: 0, pendingAccounts: 0 })
      setAlumniStatus({ total: 0, verified: 0, pending: 0 })
      setPagination({ currentPage: 1, totalPages: 1, total: 0 })
      setUnreadCount(0)
      setError(null)
      setLoading(true)
      // Refetch data for new account
      fetchUserData()
      fetchUnreadCount()
      fetchStatistics()
    },
    () => {
      // User logged out - clear state
      setUser(null)
      setAlumni([])
      navigate('/aru/login')
    }
  )

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
      if (loading) {
        showLoading({ title: 'Loading...', text: 'Loading alumni accounts' })
      }
      fetchUserData()
      fetchUnreadCount()
      fetchStatistics()
    } else {
      setLoading(false)
      hideLoading()
    }
  }, [fetchUserData, fetchUnreadCount, fetchStatistics])

  useEffect(() => {
    if (!loading) {
      hideLoading()
    }
  }, [loading])


  useEffect(() => {
    if (user) {
      fetchAlumni()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagination.currentPage, search, searchField, statusFilter, sortBy, sortOrder, user])

  const fetchAlumni = async () => {
    try {
      setLoadingAlumni(true)
      showLoading({ title: 'Loading...', text: 'Loading alumni data' })
      const token = localStorage.getItem('token')
      if (!token) return

      const response = await axios.get('http://localhost:5000/api/admin/alumni', {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          page: pagination.currentPage,
          limit: 10,
          search,
          searchField: searchField !== 'all' ? searchField : undefined,
          statusFilter: statusFilter !== 'all' ? statusFilter : undefined,
          sortBy,
          sortOrder
        }
      })

      setAlumni(response.data.alumni || [])
      setPagination({
        currentPage: parseInt(response.data.currentPage) || 1,
        totalPages: parseInt(response.data.totalPages) || 1,
        total: parseInt(response.data.total) || 0
      })
    } catch (err) {
      console.error('Error fetching alumni:', err)
      if (err.response?.status === 401) {
        setError('Authentication failed')
      } else {
        setError('Failed to load alumni data')
      }
    } finally {
      setLoadingAlumni(false)
      hideLoading()
    }
  }


  const handleSearch = (e) => {
    e.preventDefault()
    setPagination(prev => ({ ...prev, currentPage: 1 }))
  }

  const handleResetFilters = () => {
    setSearch('')
    setSearchField('all')
    setStatusFilter('all')
    setPagination(prev => ({ ...prev, currentPage: 1 }))
  }

  const handlePageChange = (page) => {
    setPagination(prev => ({ ...prev, currentPage: page }))
  }

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder('asc')
    }
  }

  const handleRefresh = async () => {
    await Promise.all([
      fetchStatistics(),
      fetchAlumni(),
      fetchUnreadCount()
    ])
  }

  const handleGenerateReportPDF = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        toast.show('Authentication required', 'error')
        return
      }

      const params = new URLSearchParams({
        statusFilter: statusFilter !== 'all' ? statusFilter : 'all',
        search: search || '',
        limit: '1000'
      })

      const response = await axios.get(
        `http://localhost:5000/api/admin/alumni-report/pdf?${params.toString()}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          responseType: 'blob'
        }
      )

      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `alumni-report-${Date.now()}.pdf`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)

      toast.show('Report generated successfully', 'success')
    } catch (error) {
      console.error('Error generating report:', error)
      if (error.response?.data?.message) {
        toast.show(error.response.data.message, 'error')
      } else {
        toast.show('Failed to generate report', 'error')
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

  return (
    <DashboardLayout
      sidebarItems={sidebarItems}
      activeItem="/aru/alumni-accounts"
      headerTitle="BUKSU: ARU"
      sidebarTitle="Alumni Coordination Hub"
      sidebarSubtitle="Administrative Dashboard"
      userEmail={user?.email}
      loading={loading || loadingAlumni}
    >
      <div className="dashboard-content">
        <div className="welcome-section" style={{ marginBottom: '12px', textAlign: 'left' }}>
          <h2 style={{ fontSize: '16px', marginBottom: '2px', color: '#1e293b' }}>Alumni Accounts & Profile</h2>
          <p style={{ fontSize: '12px', color: '#64748b', margin: 0 }}>View and manage all alumni accounts in the system</p>
        </div>

        {error && (
          <div className="alert alert-error">{error}</div>
        )}

        {/* Statistics Summary Cards */}
        {!loading && (
          <div className="dashboard-cards" style={{ marginBottom: '12px' }}>
            {/* Total Alumni Accounts */}
            <div className="dashboard-card" style={{ padding: '10px' }}>
              <div className="card-icon" style={{ fontSize: '18px', marginBottom: '3px' }}>👥</div>
              <h3 style={{ fontSize: '12px', marginBottom: '3px' }}>Total Alumni</h3>
              <p className="stat-number" style={{ fontSize: '18px', marginBottom: '2px' }}>{alumniStatus.total || pagination.total}</p>
              <p style={{ fontSize: '10px', margin: 0 }}>All alumni accounts</p>
            </div>

            {/* Verified Accounts */}
            <div className="dashboard-card" style={{ padding: '10px' }}>
              <div className="card-icon" style={{ fontSize: '18px', marginBottom: '3px' }}>✅</div>
              <h3 style={{ fontSize: '12px', marginBottom: '3px' }}>Verified Alumni</h3>
              <p className="stat-number" style={{ fontSize: '18px', marginBottom: '2px' }}>{alumniStatus.verified}</p>
              <p style={{ fontSize: '10px', margin: 0 }}>Profiles completed</p>
            </div>

            {/* Pending Accounts */}
            <div className="dashboard-card" style={{ padding: '10px' }}>
              <div className="card-icon" style={{ fontSize: '18px', marginBottom: '3px' }}>⏳</div>
              <h3 style={{ fontSize: '12px', marginBottom: '3px' }}>Pending Accounts</h3>
              <p className="stat-number" style={{ fontSize: '18px', marginBottom: '2px' }}>{alumniStatus.pending || statistics.pendingAccounts}</p>
              <p style={{ fontSize: '10px', margin: 0 }}>Awaiting completion</p>
            </div>
          </div>
        )}

        {/* Enhanced Search and Filters */}
        <div className="search-section" style={{ marginBottom: '12px', background: '#ffffff', padding: '10px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
          <form onSubmit={handleSearch}>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap' }}>
              {/* Search Field Selector */}
              <select
                value={searchField}
                onChange={(e) => setSearchField(e.target.value)}
                style={{
                  padding: '6px 8px',
                  border: '1px solid #e2e8f0',
                  borderRadius: '4px',
                  fontSize: '12px',
                  background: 'white',
                  cursor: 'pointer',
                  minWidth: '120px'
                }}
              >
                <option value="all">All Fields</option>
                <option value="name">Name</option>
                <option value="email">Email</option>
                <option value="studentId">Student ID</option>
                <option value="course">Course</option>
              </select>

              {/* Search Input */}
              <input
                type="text"
                placeholder={
                  searchField === 'all'
                    ? 'Search by name, email, student ID, or course...'
                    : searchField === 'name'
                      ? 'Search by first or last name...'
                      : searchField === 'email'
                        ? 'Search by email address...'
                        : searchField === 'studentId'
                          ? 'Search by student ID...'
                          : 'Search by course name...'
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  border: '1px solid #e2e8f0',
                  borderRadius: '4px',
                  fontSize: '12px',
                  minWidth: '200px'
                }}
              />

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setPagination(prev => ({ ...prev, currentPage: 1 }))
                }}
                style={{
                  padding: '6px 8px',
                  border: '1px solid #e2e8f0',
                  borderRadius: '4px',
                  fontSize: '12px',
                  background: 'white',
                  cursor: 'pointer',
                  minWidth: '120px'
                }}
              >
                <option value="all">All Status</option>
                <option value="verified">Verified</option>
                <option value="pending">Pending</option>
              </select>

              {/* Search Button */}
              <button
                type="submit"
                className="card-button"
                style={{ padding: '6px 12px', width: 'auto', minWidth: '80px', fontSize: '12px' }}
              >
                🔍 Search
              </button>

              {/* Reset Button */}
              {(search || searchField !== 'all' || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  style={{
                    padding: '6px 12px',
                    background: '#64748b',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    minWidth: '80px',
                    fontSize: '12px'
                  }}
                >
                  Reset
                </button>
              )}

              {/* Generate PDF Report Button */}

            </div>

            {/* Search Results Count */}
            {!loadingAlumni && (search || statusFilter !== 'all') && (
              <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                Found {pagination.total} result{pagination.total !== 1 ? 's' : ''}
                {search && ` matching "${search}"`}
                {statusFilter !== 'all' && ` with status: ${statusFilter}`}
              </div>
            )}
          </form>
        </div>

        {/* Alumni Table */}
        <div className="info-card" style={{ overflowX: 'auto', padding: '12px' }}>
          {alumni.length === 0 && !loading && !loadingAlumni ? (
            <div style={{ textAlign: 'center', padding: '20px', color: '#64748b', fontSize: '12px' }}>
              No alumni found.
            </div>
          ) : (
            <>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', tableLayout: 'fixed' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                    <th
                      style={{ padding: '8px 10px', textAlign: 'left', cursor: 'pointer', width: '25%', fontSize: '11px', fontWeight: '600' }}
                      onClick={() => handleSort('personalInfo.firstName')}
                    >
                      Name {sortBy === 'personalInfo.firstName' && (sortOrder === 'asc' ? '↑' : '↓')}
                    </th>
                    <th
                      style={{ padding: '8px 10px', textAlign: 'left', cursor: 'pointer', width: '15%', fontSize: '11px', fontWeight: '600' }}
                      onClick={() => handleSort('academicInfo.studentId')}
                    >
                      Student ID {sortBy === 'academicInfo.studentId' && (sortOrder === 'asc' ? '↑' : '↓')}
                    </th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: '30%', fontSize: '11px', fontWeight: '600' }}>Email</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: '15%', fontSize: '11px', fontWeight: '600' }}>Status</th>
                    <th
                      style={{ padding: '8px 10px', textAlign: 'left', cursor: 'pointer', width: '15%', fontSize: '11px', fontWeight: '600' }}
                      onClick={() => handleSort('createdAt')}
                    >
                      Registered {sortBy === 'createdAt' && (sortOrder === 'asc' ? '↑' : '↓')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {alumni.map((alum) => {
                    const profileStatus = alum.isProfileComplete ? 'Verified' : 'Pending'
                    const statusColor = profileStatus === 'Verified' ? '#28a745' : '#ffc107'
                    const statusText = profileStatus

                    return (
                      <tr
                        key={alum._id}
                        style={{
                          borderBottom: '1px solid #e2e8f0',
                          background: '#fff',
                          cursor: 'pointer'
                        }}
                        onClick={() => navigate(`/aru/alumni-accounts/${alum._id}`)}
                      >
                        <td style={{ padding: '8px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '12px' }} title={`${alum.personalInfo?.firstName} ${alum.personalInfo?.lastName}`}>
                          {alum.personalInfo?.firstName} {alum.personalInfo?.lastName}
                        </td>
                        <td style={{ padding: '8px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '12px' }} title={alum.academicInfo?.studentId || 'N/A'}>
                          {alum.academicInfo?.studentId || 'N/A'}
                        </td>
                        <td style={{ padding: '8px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '12px' }} title={alum.userId?.email || 'N/A'}>
                          {alum.userId?.email || 'N/A'}
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          <span
                            style={{
                              padding: '2px 6px',
                              borderRadius: '3px',
                              fontSize: '10px',
                              fontWeight: '600',
                              background: statusColor === '#6c757d' ? '#e2e8f0' : statusColor === '#dc3545' ? '#fee' : statusColor === '#28a745' ? '#dcfce7' : '#fef3c7',
                              color: statusColor === '#6c757d' ? '#475569' : statusColor === '#dc3545' ? '#991b1b' : statusColor === '#28a745' ? '#166534' : '#854d0e',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {statusText}
                          </span>
                        </td>
                        <td style={{ padding: '8px 10px', fontSize: '11px', whiteSpace: 'nowrap' }}>
                          {alum.createdAt ? new Date(alum.createdAt).toLocaleDateString() : 'N/A'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>

              {/* Pagination */}
              {pagination.totalPages > 1 && (
                <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'center', gap: '6px', alignItems: 'center' }}>
                  <button
                    onClick={() => handlePageChange(pagination.currentPage - 1)}
                    disabled={pagination.currentPage === 1}
                    style={{
                      padding: '5px 10px',
                      border: '1px solid #e2e8f0',
                      borderRadius: '4px',
                      background: pagination.currentPage === 1 ? '#f1f5f9' : 'white',
                      cursor: pagination.currentPage === 1 ? 'not-allowed' : 'pointer',
                      fontSize: '11px'
                    }}
                  >
                    Previous
                  </button>
                  <span style={{ fontSize: '11px', color: '#64748b' }}>
                    Page {pagination.currentPage} of {pagination.totalPages}
                  </span>
                  <button
                    onClick={() => handlePageChange(pagination.currentPage + 1)}
                    disabled={pagination.currentPage === pagination.totalPages}
                    style={{
                      padding: '5px 10px',
                      border: '1px solid #e2e8f0',
                      borderRadius: '4px',
                      background: pagination.currentPage === pagination.totalPages ? '#f1f5f9' : 'white',
                      cursor: pagination.currentPage === pagination.totalPages ? 'not-allowed' : 'pointer',
                      fontSize: '11px'
                    }}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </DashboardLayout>
  )
}

export default ARUAlumniAccounts
