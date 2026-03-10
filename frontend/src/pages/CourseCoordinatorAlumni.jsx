import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import DashboardLayout from '../components/DashboardLayout'
// cspell:ignore Swal sweetalert swal
import Swal from 'sweetalert2'
import { useAccountChange } from '../hooks/useAccountChange'
import { useQueryParams } from '../utils/queryParams'
import './Dashboard.css'
import '../styles/alerts.css'

const CourseCoordinatorAlumni = () => {
  const navigate = useNavigate()

  // Query parameters - synced with URL
  const [queryParams, setQueryParams] = useQueryParams({
    page: '1',
    search: '',
    searchField: 'all',
    status: 'all',
    sortBy: 'createdAt',
    sortOrder: 'desc',
    courseId: 'all'
  })

  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [alumni, setAlumni] = useState([])
  const [course, setCourse] = useState(null)
  const [courses, setCourses] = useState([])
  const [pagination, setPagination] = useState({
    currentPage: 1,
    totalPages: 1,
    total: 0
  })
  const [loadingAlumni, setLoadingAlumni] = useState(false)
  const [pdfUrl, setPdfUrl] = useState(null)
  const [showPdfViewer, setShowPdfViewer] = useState(false)

  // Derived state from query params (for backward compatibility)
  const search = queryParams.search
  const searchField = queryParams.searchField
  const statusFilter = queryParams.status
  const sortBy = queryParams.sortBy
  const sortOrder = queryParams.sortOrder

  // Detect account changes and refresh data
  useAccountChange(
    ({ userId, user: newUser }) => {
      // Account changed - clear all state and refetch data
      setUser(null)
      setAlumni([])
      setCourse(null)
      setError(null)
      setPagination({ currentPage: 1, totalPages: 1, total: 0 })
      setLoading(true)
      // Refetch data for new account
      fetchUserData()
    },
    () => {
      // User logged out - clear state
      setUser(null)
      setAlumni([])
      setCourse(null)
      setPagination({ currentPage: 1, totalPages: 1, total: 0 })
    }
  )

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
      fetchUserData()
    } else {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (user) {
      fetchAlumni()
    }
  }, [user, queryParams.page, queryParams.search, queryParams.searchField, queryParams.status, queryParams.sortBy, queryParams.sortOrder, queryParams.courseId])

  const fetchUserData = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        setLoading(false)
        return
      }

      const response = await axios.get('http://localhost:5000/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      })

      // Verify user is course coordinator
      if (response.data.role !== 'course-coordinator') {
        setError('Unauthorized access')
        setLoading(false)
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
      if (err.response?.status === 401 || err.response?.status === 403) {
        setError('Authentication failed')
      } else {
        setError('Failed to load user data')
      }
      setLoading(false)
    }
  }

  const fetchAlumni = async () => {
    try {
      setLoadingAlumni(true)
      const token = localStorage.getItem('token')
      if (!token) return

      const params = new URLSearchParams({
        page: queryParams.page,
        limit: '10',
        search: queryParams.search,
        searchField: queryParams.searchField,
        statusFilter: queryParams.status,
        sortBy: queryParams.sortBy,
        sortOrder: queryParams.sortOrder
      })
      // Add courseId filter if not "all"
      if (queryParams.courseId && queryParams.courseId !== 'all') {
        params.append('courseId', queryParams.courseId)
      }

      const response = await axios.get(`http://localhost:5000/api/course-coordinator/alumni?${params}`, {
        headers: { Authorization: `Bearer ${token}` }
      })

      setAlumni(response.data.alumni || [])
      const newPagination = response.data.pagination || {
        currentPage: 1,
        totalPages: 1,
        total: 0
      }
      setPagination(newPagination)

      // Sync pagination with query params if they differ
      const currentPage = parseInt(queryParams.page) || 1
      if (newPagination.currentPage !== currentPage) {
        setQueryParams({ page: newPagination.currentPage.toString() })
      }
      // Update courses from response
      if (response.data.courses && response.data.courses.length > 0) {
        setCourses(response.data.courses)
        // If filtering by specific course, set that course; otherwise use first course
        if (queryParams.courseId && queryParams.courseId !== 'all') {
          const filteredCourse = response.data.courses.find(c => c.id === queryParams.courseId)
          setCourse(filteredCourse || response.data.courses[0])
        } else {
          setCourse(response.data.courses[0])
        }
      } else if (response.data.course) {
        setCourse(response.data.course)
        setCourses([response.data.course])
      }
    } catch (err) {
      console.error('Error fetching alumni:', err)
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
        let errorMsg = err.response?.data?.message || 'Access denied. You do not have permission to view this data.'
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
        setError('Failed to load alumni data')
        await Swal.fire({
          icon: 'error',
          title: 'Error',
          text: 'Failed to load alumni data',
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
      setLoadingAlumni(false)
      setLoading(false)
    }
  }

  const handleSearch = (e) => {
    e.preventDefault()
    // Reset to page 1 when searching
    setQueryParams({ page: '1' })
  }

  const handlePageChange = (newPage) => {
    setQueryParams({ page: newPage.toString() })
  }

  const handleSearchChange = (value) => {
    setQueryParams({ search: value, page: '1' })
  }

  const handleSearchFieldChange = (value) => {
    setQueryParams({ searchField: value, page: '1' })
  }

  const handleStatusFilterChange = (value) => {
    setQueryParams({ status: value, page: '1' })
  }

  const handleSortChange = (field, order) => {
    setQueryParams({ sortBy: field, sortOrder: order })
  }

  const handleCourseFilterChange = (value) => {
    setQueryParams({ courseId: value, page: '1' })
  }

  // Determine if PROGC (multiple courses)
  const isPROGC = courses.length > 1

  const handleRowClick = (alumniId) => {
    if (!alumniId) return
    navigate(`/course-coordinator/alumni/${alumniId}`)
  }

  const handleRefresh = async () => {
    await fetchAlumni()
  }

  const handleGenerateReportPDF = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        await Swal.fire({
          icon: 'error',
          title: 'Authentication Required',
          text: 'Please login again',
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

      const params = new URLSearchParams({
        search: search || ''
      })

      const response = await axios.get(
        `http://localhost:5000/api/course-coordinator/alumni/pdf?${params.toString()}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          responseType: 'blob'
        }
      )

      // Check if response is actually a PDF
      if (!response.data || response.data.size === 0) {
        throw new Error('PDF generation returned empty data')
      }

      // Create blob URL and show in browser instead of auto-downloading
      const blob = new Blob([response.data], { type: 'application/pdf' })
      const url = window.URL.createObjectURL(blob)
      
      console.log('PDF generated successfully, size:', blob.size, 'bytes')
      setPdfUrl(url)
      setShowPdfViewer(true)
    } catch (error) {
      console.error('Error generating report:', error)
      const errorMessage = error.response?.data?.message || error.message || 'Failed to generate report'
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
  }

  const handleDownloadPDF = () => {
    if (pdfUrl) {
      const link = document.createElement('a')
      link.href = pdfUrl
      link.download = `alumni-report-${Date.now()}.pdf`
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

  if (loading) {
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
          <div className="loading">Loading...</div>
        </div>
      </DashboardLayout>
    )
  }

  if (error && !user) {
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
          <div className="alert alert-error">{error}</div>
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
      loading={loadingAlumni}
    >
      <div className="dashboard-content" style={{ paddingTop: '16px' }}>
        <div className="welcome-section">
          <h2>Alumni from {queryParams.courseId && queryParams.courseId !== 'all' && courses.length > 1
            ? courses.find(c => c.id === queryParams.courseId)?.courseName || course?.courseName || 'Your Course'
            : isPROGC ? 'All Your Courses' : course?.courseName || 'Your Course'}</h2>
          <p>View and manage alumni from {queryParams.courseId && queryParams.courseId !== 'all' && courses.length > 1
            ? courses.find(c => c.id === queryParams.courseId)?.courseName || 'your assigned course'
            : isPROGC ? 'all your assigned courses' : 'your assigned course'}.</p>
        </div>

        {error && (
          <div className="alert alert-error">{error}</div>
        )}

        {/* Search and Filter Section */}
        <div className="info-card" style={{ marginBottom: '12px' }}>
          <form onSubmit={handleSearch} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ flex: '1', minWidth: '200px' }}>
              <label style={{ display: 'block', marginBottom: '4px', fontWeight: '500', color: '#4b5563', fontSize: '11px' }}>Search</label>
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search alumni..."
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  border: '1px solid #ddd',
                  borderRadius: '6px',
                  fontSize: '12px',
                  transition: 'border-color 0.2s ease'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#999'
                  e.target.style.outline = 'none'
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = '#ddd'
                }}
              />
            </div>
            <div style={{ minWidth: '120px' }}>
              <label style={{ display: 'block', marginBottom: '4px', fontWeight: '500', color: '#4b5563', fontSize: '11px' }}>Search Field</label>
              <select
                value={searchField}
                onChange={(e) => handleSearchFieldChange(e.target.value)}
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  border: '1px solid #ddd',
                  borderRadius: '6px',
                  fontSize: '12px',
                  transition: 'border-color 0.2s ease',
                  cursor: 'pointer'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#999'
                  e.target.style.outline = 'none'
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = '#ddd'
                }}
              >
                <option value="all">All Fields</option>
                <option value="name">Name</option>
                <option value="studentId">Student ID</option>
                <option value="phone">Phone</option>
              </select>
            </div>
            <div style={{ minWidth: '120px' }}>
              <label style={{ display: 'block', marginBottom: '4px', fontWeight: '500', color: '#4b5563', fontSize: '11px' }}>Status</label>
              <select
                value={statusFilter}
                onChange={(e) => handleStatusFilterChange(e.target.value)}
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  border: '1px solid #ddd',
                  borderRadius: '6px',
                  fontSize: '12px',
                  transition: 'border-color 0.2s ease',
                  cursor: 'pointer'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#999'
                  e.target.style.outline = 'none'
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = '#ddd'
                }}
              >
                <option value="all">All</option>
                <option value="verified">Verified</option>
                <option value="pending">Pending</option>
              </select>
            </div>
            {courses.length > 1 && (
              <div style={{ minWidth: '150px' }}>
                <label style={{ display: 'block', marginBottom: '4px', fontWeight: '500', color: '#4b5563', fontSize: '11px' }}>Course</label>
                <select
                  value={queryParams.courseId || 'all'}
                  onChange={(e) => handleCourseFilterChange(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '6px 10px',
                    border: '1px solid #ddd',
                    borderRadius: '6px',
                    fontSize: '12px',
                    transition: 'border-color 0.2s ease',
                    cursor: 'pointer'
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = '#999'
                    e.target.style.outline = 'none'
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = '#ddd'
                  }}
                >
                  <option value="all">All Courses</option>
                  {courses.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.courseName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button
              type="submit"
              style={{
                padding: '6px 12px',
                background: 'transparent',
                color: '#4b5563',
                border: '1px solid #ddd',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 400,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                minWidth: '70px'
              }}
              onMouseEnter={(e) => {
                e.target.style.borderColor = '#999'
                e.target.style.color = '#374151'
                e.target.style.background = 'rgba(0, 0, 0, 0.02)'
              }}
              onMouseLeave={(e) => {
                e.target.style.borderColor = '#ddd'
                e.target.style.color = '#4b5563'
                e.target.style.background = 'transparent'
              }}
            >
              Search
            </button>
          </form>
          <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={handleGenerateReportPDF}
              style={{
                padding: '6px 12px',
                background: 'transparent',
                color: '#4b5563',
                border: '1px solid #ddd',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 400,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                e.target.style.borderColor = '#999'
                e.target.style.color = '#374151'
                e.target.style.background = 'rgba(0, 0, 0, 0.02)'
              }}
              onMouseLeave={(e) => {
                e.target.style.borderColor = '#ddd'
                e.target.style.color = '#4b5563'
                e.target.style.background = 'transparent'
              }}
              title="Generate PDF report of alumni from your course"
            >
              Generate PDF Report
            </button>
          </div>
        </div>

        {/* Alumni List */}
        <div className="info-card">
          <h3 style={{ marginTop: 0, marginBottom: '10px', fontSize: '14px' }}>
            Alumni ({pagination.total})
          </h3>

          {loadingAlumni ? (
            <div className="loading">Loading alumni...</div>
          ) : alumni.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '30px', color: '#666', fontSize: '12px' }}>
              No alumni found for {course?.courseName || 'your course'}.
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #e9ecef', background: '#f8f9fa' }}>
                      <th style={{ padding: '8px 10px', textAlign: 'left', fontSize: '11px', fontWeight: '600' }}>Name</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', fontSize: '11px', fontWeight: '600' }}>Email</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', fontSize: '11px', fontWeight: '600' }}>Student ID</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', fontSize: '11px', fontWeight: '600' }}>Major</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', fontSize: '11px', fontWeight: '600' }}>Graduation Year</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', fontSize: '11px', fontWeight: '600' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {alumni.map((alum) => {
                      const rowId = alum.id || alum._id
                      return (
                        <tr
                          key={rowId}
                          style={{ borderBottom: '1px solid #e9ecef', cursor: 'pointer' }}
                          onClick={() => handleRowClick(rowId)}
                        >
                          <td style={{ padding: '8px 10px', fontSize: '12px' }}>
                            {alum.firstName} {alum.lastName}
                          </td>
                          <td style={{ padding: '8px 10px', fontSize: '12px' }}>{alum.email}</td>
                          <td style={{ padding: '8px 10px', fontSize: '12px' }}>{alum.studentId}</td>
                          <td style={{ padding: '8px 10px', fontSize: '12px' }}>{alum.major}</td>
                          <td style={{ padding: '8px 10px', fontSize: '12px' }}>{alum.graduationYear}</td>
                          <td style={{ padding: '8px 10px' }}>
                            <span
                              style={{
                                padding: '3px 8px',
                                borderRadius: '4px',
                                fontSize: '11px',
                                fontWeight: '500',
                                background: alum.isActive && alum.isProfileComplete ? '#dfd' : '#fee',
                                color: alum.isActive && alum.isProfileComplete ? '#155724' : '#721c24'
                              }}
                            >
                              {alum.isActive && alum.isProfileComplete ? 'Verified' : alum.isActive ? 'Pending' : 'Blocked'}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {pagination.totalPages > 1 && (
                <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'center', gap: '8px', alignItems: 'center' }}>
                  <button
                    onClick={() => handlePageChange(pagination.currentPage - 1)}
                    disabled={pagination.currentPage === 1}
                    className="card-button"
                    style={{ minWidth: '70px', padding: '6px 12px', fontSize: '12px' }}
                  >
                    Previous
                  </button>
                  <span style={{ fontSize: '12px' }}>
                    Page {pagination.currentPage} of {pagination.totalPages}
                  </span>
                  <button
                    onClick={() => handlePageChange(pagination.currentPage + 1)}
                    disabled={pagination.currentPage === pagination.totalPages}
                    className="card-button"
                    style={{ minWidth: '70px', padding: '6px 12px', fontSize: '12px' }}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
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
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '500', color: '#111827' }}>Alumni Report PDF</h3>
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
                  onMouseEnter={(e) => e.target.style.backgroundColor = '#1f2937'}
                  onMouseLeave={(e) => e.target.style.backgroundColor = '#111827'}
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
                  onMouseEnter={(e) => e.target.style.backgroundColor = '#4b5563'}
                  onMouseLeave={(e) => e.target.style.backgroundColor = '#6b7280'}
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
              title="PDF Viewer"
            />
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}

export default CourseCoordinatorAlumni

