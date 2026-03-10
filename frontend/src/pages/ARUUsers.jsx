import { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import useAuth from '../hooks/useAuth';
import DashboardLayout from '../components/DashboardLayout';
import { showLoading, hideLoading } from '../utils/alert';
import '../styles/ARUUsers.css';

const ARUUsers = () => {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [filters, setFilters] = useState({
    search: '',
    roleFilter: 'all',
    statusFilter: 'all',
    page: 1,
    limit: 20
  });
  const [pagination, setPagination] = useState({});

  // Define fetchUsers before useEffect that uses it
  const fetchUsers = useCallback(async () => {
    setLoading(true);
    showLoading({ title: 'Loading...', text: 'Loading users' });
    try {
      const params = new URLSearchParams({
        page: filters.page.toString(),
        limit: filters.limit.toString(),
        ...(filters.search && { search: filters.search }),
        ...(filters.roleFilter !== 'all' && { roleFilter: filters.roleFilter }),
        ...(filters.statusFilter !== 'all' && { statusFilter: filters.statusFilter })
      });

      // Add timeout to prevent hanging requests
      const response = await axios.get(`/api/user-management/users?${params}`, {
        timeout: 10000 // 10 second timeout
      });

      // Handle response
      if (response.data && response.data.users) {
        setUsers(response.data.users || []);
        setPagination(response.data.pagination || {});
      } else {
        console.error('Unexpected response format:', response.data);
        setUsers([]);
        setPagination({});
      }
    } catch (error) {
      console.error('Error fetching users:', error);
      console.error('Error details:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status,
        code: error.code // Will show 'ECONNABORTED' for timeout
      });
      setUsers([]);
      setPagination({});

      // Show error message to user
      if (error.code === 'ECONNABORTED' || error.message === 'Network Error') {
        alert('Request timed out. Please check if the backend server is running on port 5000.');
      } else if (error.response?.status === 403) {
        alert('Access denied. You do not have permission to view users.');
        navigate('/unauthorized');
      } else if (error.response?.status === 401) {
        alert('Session expired. Please log in again.');
        navigate('/login');
      } else if (error.response?.status === 404) {
        alert('API endpoint not found. Please check if the backend server is running.');
      } else if (!error.response) {
        alert('Cannot connect to backend server. Please ensure the backend is running on port 5000.');
      }
    } finally {
      setLoading(false);
      hideLoading();
    }
  }, [filters.page, filters.limit, filters.search, filters.roleFilter, filters.statusFilter, navigate]);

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
      path: '/aru/notifications'
    },
    {
      icon: '⚙️',
      label: 'Settings',
      path: '/aru/settings'
    }
  ];

  useEffect(() => {
    // Wait for user to load
    if (!currentUser) {
      return;
    }

    // Check role with backward compatibility
    const roleMap = {
      'admin': 'aru',
      'course-coordinator': 'acc',
      'moderator': 'aru'
    };
    const normalizedRole = roleMap[currentUser.role] || currentUser.role;

    // Allow access if normalized role is 'aru'
    if (normalizedRole !== 'aru') {
      navigate('/unauthorized');
      return;
    }

    fetchUsers();
  }, [fetchUsers, currentUser?.role, navigate]);

  const handleFilterChange = (key, value) => {
    setFilters({ ...filters, [key]: value, page: 1 });
  };

  const getRoleDisplay = (user) => {
    // For course coordinators, check if they have multiple courses
    if (user.role === 'acc' || user.role === 'course-coordinator') {
      // Check if user has multiple courses assigned
      const assignedCourses = user.courses && user.courses.length > 0
        ? user.courses
        : user.course ? [user.course] : [];
      
      // If multiple courses, display as PROGC, otherwise ACC
      if (assignedCourses.length > 1) {
        return 'PROGC';
      }
      return 'ACC';
    }
    
    // For other roles, use the standard mapping
    const roleMap = {
      'aru': 'ARU',
      'alumni': 'Alumni',
      'admin': 'ARU', // Backward compatibility
    };
    return roleMap[user.role] || user.role.toUpperCase();
  };

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      // Check if click is on a menu button or inside a menu dropdown
      const clickedElement = event.target;
      const isMenuButton = clickedElement.closest('button[title="Actions"]');
      const isMenuDropdown = clickedElement.closest('[data-menu-dropdown]');
      const isEditAccessLink = clickedElement.closest('a[href*="/edit"]');
      
      // Don't close if clicking on menu button, dropdown, or Edit Access link
      if (isMenuButton || isMenuDropdown || isEditAccessLink) {
        return;
      }
      
      // Close menu if clicking outside
      setOpenMenuId(null);
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  return (
    <DashboardLayout
      sidebarItems={sidebarItems}
      activeItem="/aru/users"
      headerTitle="BUKSU: ARU"
      sidebarTitle="Alumni Coordination Hub"
      sidebarSubtitle="Administrative Dashboard"
      userEmail={currentUser?.email}
    >
      <div className="aru-users-container" style={{ padding: '16px' }}>
        <div className="page-header" style={{ marginBottom: '16px' }}>
          <h1 style={{ fontSize: '20px', marginBottom: '4px', color: '#1a365d', fontWeight: '600' }}>User Management</h1>
          <p style={{ fontSize: '13px', color: '#666', margin: 0 }}>Manage user roles and access levels</p>
        </div>

        <div className="filters-section" style={{ marginBottom: '16px', gap: '8px' }}>
          <input
            type="text"
            placeholder="Search by email, name..."
            value={filters.search}
            onChange={(e) => handleFilterChange('search', e.target.value)}
            className="search-input"
            style={{
              flex: 1,
              minWidth: '200px',
              padding: '8px 10px',
              border: '1px solid #ddd',
              borderRadius: '4px',
              fontSize: '13px'
            }}
          />

          <select
            value={filters.roleFilter}
            onChange={(e) => handleFilterChange('roleFilter', e.target.value)}
            style={{
              padding: '8px 10px',
              border: '1px solid #ddd',
              borderRadius: '4px',
              fontSize: '13px',
              background: 'white',
              cursor: 'pointer',
              minWidth: '130px'
            }}
          >
            <option value="all">All Roles</option>
            <option value="aru">ARU</option>
            <option value="acc">ACC</option>
            <option value="alumni">Alumni</option>
          </select>

          <select
            value={filters.statusFilter}
            onChange={(e) => handleFilterChange('statusFilter', e.target.value)}
            style={{
              padding: '8px 10px',
              border: '1px solid #ddd',
              borderRadius: '4px',
              fontSize: '13px',
              background: 'white',
              cursor: 'pointer',
              minWidth: '130px'
            }}
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        {!loading && (
          <>
            <div className="users-table" style={{ background: '#ffffff', borderRadius: '6px', overflow: 'hidden', boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', tableLayout: 'fixed' }}>
                <thead>
                  <tr>
                    <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '600', color: '#1a365d', borderBottom: '2px solid #e9ecef', background: '#f8f9fa', fontSize: '12px', width: '20%' }}>Email</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '600', color: '#1a365d', borderBottom: '2px solid #e9ecef', background: '#f8f9fa', fontSize: '12px', width: '15%' }}>Name</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '600', color: '#1a365d', borderBottom: '2px solid #e9ecef', background: '#f8f9fa', fontSize: '12px', width: '10%' }}>Role</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '600', color: '#1a365d', borderBottom: '2px solid #e9ecef', background: '#f8f9fa', fontSize: '12px', width: '25%' }}>Course</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '600', color: '#1a365d', borderBottom: '2px solid #e9ecef', background: '#f8f9fa', fontSize: '12px', width: '10%' }}>Status</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '600', color: '#1a365d', borderBottom: '2px solid #e9ecef', background: '#f8f9fa', fontSize: '12px', width: '12%' }}>Last Modified</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '600', color: '#1a365d', borderBottom: '2px solid #e9ecef', background: '#f8f9fa', fontSize: '12px', width: '8%' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="no-data" style={{ textAlign: 'center', padding: '30px', color: '#999', fontSize: '13px' }}>No users found</td>
                    </tr>
                  ) : (
                    users.map(user => {
                      // Get name from alumniProfile if available, otherwise from user object
                      const firstName = user.alumniProfile?.firstName || user.firstName || '';
                      const lastName = user.alumniProfile?.lastName || user.lastName || '';
                      const fullName = `${firstName} ${lastName}`.trim() || 'N/A';

                      // Get course(s) from user object - check courses array first, then course, then alumniProfile
                      const assignedCourses = user.courses && user.courses.length > 0
                        ? user.courses
                        : user.course ? [user.course] : [];
                      
                      // If no courses from user, check alumniProfile
                      const courseInfo = assignedCourses.length > 0 
                        ? assignedCourses[0]
                        : user.alumniProfile?.course || null;
                      
                      const courseDisplay = assignedCourses.length > 1
                        ? `${assignedCourses.map(c => c.courseName).join(', ')} (${assignedCourses.length})`
                        : courseInfo
                          ? `${courseInfo.courseName}${courseInfo.collegeName ? ` - ${courseInfo.collegeName}` : ''}`
                          : 'N/A';

                      return (
                        <tr key={user._id} style={{ borderBottom: '1px solid #e9ecef' }} onMouseEnter={(e) => e.target.closest('tr').style.background = '#f8f9fa'} onMouseLeave={(e) => e.target.closest('tr').style.background = '#fff'}>
                          <td style={{ padding: '8px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={user.email}>{user.email}</td>
                          <td style={{ padding: '8px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={fullName}>
                            {fullName}
                          </td>
                          <td style={{ padding: '8px 10px' }}>
                            <span className={`role-badge role-${user.role}`} style={{
                              display: 'inline-block',
                              padding: '3px 6px',
                              borderRadius: '4px',
                              fontSize: '11px',
                              fontWeight: '600',
                              textTransform: 'uppercase',
                              whiteSpace: 'nowrap',
                              background: getRoleDisplay(user) === 'PROGC' ? '#e3f2fd' : getRoleDisplay(user) === 'ACC' ? '#f5f5f5' : undefined,
                              color: getRoleDisplay(user) === 'PROGC' ? '#1976d2' : getRoleDisplay(user) === 'ACC' ? '#666' : undefined
                            }}>
                              {getRoleDisplay(user)}
                            </span>
                          </td>
                          <td style={{ padding: '8px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={courseDisplay}>
                            {courseDisplay}
                          </td>
                          <td style={{ padding: '8px 10px' }}>
                            <span className={user.isActive ? 'status-active' : 'status-inactive'} style={{
                              color: user.isActive ? '#28a745' : '#dc3545',
                              fontWeight: '600',
                              fontSize: '12px'
                            }}>
                              {user.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td style={{ padding: '8px 10px', fontSize: '12px', whiteSpace: 'nowrap' }}>
                            {user.roleModifiedAt
                              ? new Date(user.roleModifiedAt).toLocaleDateString()
                              : 'Never'}
                          </td>
                          <td style={{ padding: '8px 10px' }}>
                            <div style={{ position: 'relative' }}>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuId(openMenuId === user._id ? null : user._id);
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
                                  e.target.style.background = '#f1f5f9';
                                  e.target.style.color = '#334155';
                                }}
                                onMouseLeave={(e) => {
                                  e.target.style.background = 'transparent';
                                  e.target.style.color = '#64748b';
                                }}
                              >
                                <span style={{ lineHeight: 1, fontSize: '16px', fontWeight: 'bold' }}>⋮</span>
                              </button>
                              {openMenuId === user._id && (
                                <div
                                  data-menu-dropdown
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
                                  <Link
                                    to={`/aru/users/${user._id}/edit`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      // Small delay to ensure navigation happens before menu closes
                                      setTimeout(() => {
                                        setOpenMenuId(null);
                                      }, 100);
                                    }}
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
                                      whiteSpace: 'nowrap',
                                      textDecoration: 'none'
                                    }}
                                    onMouseEnter={(e) => {
                                      e.target.style.background = '#eff6ff';
                                    }}
                                    onMouseLeave={(e) => {
                                      e.target.style.background = 'transparent';
                                    }}
                                  >
                                    Edit Access
                                  </Link>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {pagination.pages > 1 && (
              <div className="pagination" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', marginTop: '12px' }}>
                <button
                  onClick={() => handleFilterChange('page', pagination.page - 1)}
                  disabled={pagination.page <= 1}
                  style={{
                    padding: '6px 12px',
                    border: '1px solid #ddd',
                    background: pagination.page <= 1 ? '#f5f5f5' : 'white',
                    borderRadius: '4px',
                    cursor: pagination.page <= 1 ? 'not-allowed' : 'pointer',
                    fontSize: '12px',
                    opacity: pagination.page <= 1 ? 0.5 : 1
                  }}
                >
                  Previous
                </button>
                <span style={{ color: '#666', fontSize: '12px' }}>
                  Page {pagination.page} of {pagination.pages}
                </span>
                <button
                  onClick={() => handleFilterChange('page', pagination.page + 1)}
                  disabled={pagination.page >= pagination.pages}
                  style={{
                    padding: '6px 12px',
                    border: '1px solid #ddd',
                    background: pagination.page >= pagination.pages ? '#f5f5f5' : 'white',
                    borderRadius: '4px',
                    cursor: pagination.page >= pagination.pages ? 'not-allowed' : 'pointer',
                    fontSize: '12px',
                    opacity: pagination.page >= pagination.pages ? 0.5 : 1
                  }}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
};

export default ARUUsers;

