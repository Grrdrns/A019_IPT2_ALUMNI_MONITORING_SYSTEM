import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import useAuth from '../hooks/useAuth';
import DashboardLayout from '../components/DashboardLayout';
import '../styles/ARUEditUserAccess.css';

const ARUEditUserAccess = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(null);
  const [courses, setCourses] = useState([]);
  const [formData, setFormData] = useState({
    role: 'alumni',
    courseId: '',
    courseIds: [],
    isActive: true
  });
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [permissions, setPermissions] = useState({});
  const [resources, setResources] = useState([]);
  const [actions, setActions] = useState(['create', 'read', 'update']);
  const [editablePermissions, setEditablePermissions] = useState({});
  const [permissionsChanged, setPermissionsChanged] = useState(false);
  const isFetchingPermissionsRef = useRef(false);

  const fetchRolePermissions = async (role, userData = null) => {
    // Prevent concurrent fetches for the same role
    if (isFetchingPermissionsRef.current) {
      return;
    }
    
    if (!role) {
      console.warn('No role provided to fetchRolePermissions');
      return;
    }
    
    isFetchingPermissionsRef.current = true;
    
    try {
      const response = await axios.get(`/api/user-management/permissions/${role}`);
      if (response.data && response.data.success) {
        const rolePermissions = response.data.permissions || {};
        setPermissions(rolePermissions);
        const fetchedResources = response.data.resources || [];
        setResources(fetchedResources);
        // Filter out 'delete' action from backend response
        const backendActions = response.data.actions || ['create', 'read', 'update'];
        setActions(backendActions.filter(action => action !== 'delete'));

        // Initialize editable permissions
        // Use userData parameter if provided, otherwise use user state
        const userToCheck = userData || user;
        console.log('Loading permissions for user:', {
          hasUserData: !!userData,
          hasUser: !!user,
          userPermissions: userToCheck?.permissions,
          permissionsLength: userToCheck?.permissions?.length
        });
        
        if (userToCheck && userToCheck.permissions && Array.isArray(userToCheck.permissions) && userToCheck.permissions.length > 0) {
          // Check if permissions are in custom format (resource.action) or old format
          const hasCustomFormat = userToCheck.permissions.some(perm => typeof perm === 'string' && perm.includes('.'));

          if (hasCustomFormat) {
            // Parse user's custom permissions (format: "resource.action")
            const customPerms = {};
            userToCheck.permissions.forEach(perm => {
              if (typeof perm === 'string' && perm.includes('.')) {
                const [resource, action] = perm.split('.');
                if (resource && action) {
                  if (!customPerms[resource]) {
                    customPerms[resource] = {};
                  }
                  customPerms[resource][action] = true;
                }
              }
            });
            console.log('Loaded custom permissions:', customPerms);
            setEditablePermissions(customPerms);
          } else {
            // Old format or no custom permissions, use role-based
            console.log('Using role-based permissions');
            setEditablePermissions(rolePermissions);
          }
        } else {
          // No custom permissions, use role-based permissions
          console.log('No user permissions found, using role-based permissions');
          setEditablePermissions(rolePermissions);
        }
        setPermissionsChanged(false);
        
        // Clear any previous errors if permissions loaded successfully
        if (error && error.includes('permissions')) {
          setError(null);
        }
      } else {
        console.error('Unexpected response format:', response.data);
        setError('Failed to load permissions: Invalid response format');
      }
    } catch (error) {
      console.error('Error fetching permissions:', error);
      const errorMessage = error.response?.data?.message || error.message || 'Failed to load permissions. Please try again.';
      setError(`Failed to load permissions: ${errorMessage}`);
      // Set empty arrays to prevent rendering issues
      setResources([]);
      setActions([]);
    } finally {
      isFetchingPermissionsRef.current = false;
    }
  };

  const getPermissionValue = (resource, action) => {
    // Use editable permissions if they exist, otherwise fall back to role permissions
    if (editablePermissions[resource] && editablePermissions[resource].hasOwnProperty(action)) {
      return editablePermissions[resource][action] || false;
    }
    if (!permissions[resource]) {
      return false;
    }
    return permissions[resource][action] || false;
  };

  // Convert editablePermissions to permissions array format
  const convertPermissionsToArray = (editablePerms) => {
    const permissionsArray = [];
    Object.keys(editablePerms).forEach(resource => {
      Object.keys(editablePerms[resource]).forEach(action => {
        if (editablePerms[resource][action] === true) {
          permissionsArray.push(`${resource}.${action}`);
        }
      });
    });
    return permissionsArray;
  };

  // Update user state with new permissions
  const updateUserPermissions = (newEditablePerms) => {
    const permissionsArray = convertPermissionsToArray(newEditablePerms);
    setUser(prevUser => {
      if (!prevUser) return prevUser;
      return {
        ...prevUser,
        permissions: permissionsArray
      };
    });
  };

  const handlePermissionChange = (resource, action, checked) => {
    console.log('Permission change:', { resource, action, checked });
    setEditablePermissions(prev => {
      const newPerms = { ...prev };
      if (!newPerms[resource]) {
        newPerms[resource] = {};
      }
      newPerms[resource][action] = checked;
      console.log('Updated editablePermissions:', newPerms);
      
      // Update user state immediately to reflect permission changes
      updateUserPermissions(newPerms);
      
      return newPerms;
    });
    setPermissionsChanged(true);
  };

  const handleGrantAllChange = (checked) => {
    const newPerms = {};
    resources.forEach(resource => {
      newPerms[resource] = {};
      actions.forEach(action => {
        newPerms[resource][action] = checked;
      });
    });
    setEditablePermissions(newPerms);
    
    // Update user state immediately to reflect permission changes
    updateUserPermissions(newPerms);
    
    setPermissionsChanged(true);
  };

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

    fetchUserData();
    fetchCourses();
  }, [id, currentUser, navigate]);

  // Fetch permissions when formData.role changes (but only if user is already loaded)
  // Only trigger when role changes, not when user object changes to avoid infinite loops
  useEffect(() => {
    if (formData.role && user) {
      fetchRolePermissions(formData.role, user);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.role]); // Only depend on formData.role, not user to prevent loops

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

  const fetchUserData = async () => {
    try {
      const response = await axios.get(`/api/user-management/users/${id}`);
      const fetchedUser = response.data.user;
      setUser(fetchedUser);
      const userCourses = fetchedUser.courses || [];
      const userCourseIds = userCourses.length > 0
        ? userCourses.map(c => c._id || c.toString())
        : (fetchedUser.course?._id ? [fetchedUser.course._id] : []);

      const newFormData = {
        role: fetchedUser.role,
        courseId: fetchedUser.course?._id || '',
        courseIds: userCourseIds,
        isActive: fetchedUser.isActive
      };
      setFormData(newFormData);

      // Fetch permissions immediately after user data is loaded
      // This ensures it works regardless of filter state or timing issues
      if (fetchedUser.role) {
        await fetchRolePermissions(fetchedUser.role, fetchedUser);
      }
    } catch (error) {
      console.error('Error fetching user:', error);
      setError('Failed to load user data');
    } finally {
      setLoading(false);
    }
  };

  const fetchCourses = async () => {
    try {
      const response = await axios.get('/api/admin/courses');
      setCourses(response.data.courses || []);
    } catch (error) {
      console.error('Error fetching courses:', error);
    }
  };

  const handleRoleChange = (e) => {
    const newRole = e.target.value;
    setFormData({
      ...formData,
      role: newRole,
      // Clear course if not ACC (ACC and course-coordinator are the same)
      courseId: (newRole === 'acc') ? formData.courseId : '',
      courseIds: (newRole === 'acc') ? formData.courseIds : []
    });
  };

  const actionDisplayNames = {
    'create': 'Add',
    'read': 'View',
    'update': 'Edit'
  };

  const resourceDisplayNames = {
    'user': 'User',
    'role': 'Role',
    'alumni': 'Alumni',
    'document': 'Document',
    'course': 'Course',
    'analytics': 'Analytics',
    'courseCoordinator': 'Course Coordinator',
    'notification': 'Notification',
    'profile': 'Profile',
    'documentRequest': 'Document Request'
  };

  const getPermissionDescription = (resource, action) => {
    const resourceName = resourceDisplayNames[resource] || resource;
    const actionName = actionDisplayNames[action] || action;
    return `${actionName} ${resourceName}`;
  };

  // Save permissions independently
  const handleSavePermissions = async () => {
    if (!permissionsChanged) {
      setError('No permission changes to save');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const permissionsArray = convertPermissionsToArray(editablePermissions);
      const response = await axios.put(`/api/user-management/users/${id}/permissions`, {
        permissions: permissionsArray
      });

      // Update user state with saved permissions from backend response
      const updatedPermissions = response.data?.user?.permissions || permissionsArray;
      
      if (response.data && response.data.user) {
        setUser(prevUser => {
          if (!prevUser) return prevUser;
          return {
            ...prevUser,
            permissions: updatedPermissions
          };
        });
      } else {
        // Fallback to manual update if response doesn't include user
        setUser(prevUser => {
          if (!prevUser) return prevUser;
          return {
            ...prevUser,
            permissions: permissionsArray
          };
        });
      }

      // Update editable permissions to match saved permissions
      // This ensures the UI immediately reflects the saved state
      const savedPerms = {};
      updatedPermissions.forEach(perm => {
        if (typeof perm === 'string' && perm.includes('.')) {
          const [resource, action] = perm.split('.');
          if (resource && action) {
            if (!savedPerms[resource]) {
              savedPerms[resource] = {};
            }
            savedPerms[resource][action] = true;
          }
        }
      });
      setEditablePermissions(savedPerms);

      // Refetch user data to ensure everything is in sync
      await fetchUserData();

      setPermissionsChanged(false);
      setSuccess('Permissions updated successfully!');
      
      // Clear success message after 3 seconds
      setTimeout(() => {
        setSuccess(null);
      }, 3000);
    } catch (error) {
      console.error('Error updating permissions:', error);
      setError(error.response?.data?.message || 'Failed to update permissions');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      // Validate course selection for ACC
      if (formData.role === 'acc') {
        if (!formData.courseIds || formData.courseIds.length === 0) {
          setError('At least one course must be selected for ACC role');
          setSaving(false);
          return;
        }

        // Validate all selected courses belong to same college
        const selectedCourses = courses.filter(c => formData.courseIds.includes(c._id));
        if (selectedCourses.length > 0) {
          const collegeNames = [...new Set(selectedCourses.map(c => c.collegeName))];
          if (collegeNames.length > 1) {
            setError('All courses must belong to the same department/college');
            setSaving(false);
            return;
          }
        }
      }

      // Update role
      // Note: ACC and course-coordinator are the same role, we use ACC
      const roleData = {
        role: formData.role,
        ...(formData.role === 'acc' && formData.courseIds && formData.courseIds.length > 0 ? { courseIds: formData.courseIds } : {})
      };

      await axios.put(`/api/user-management/users/${id}/role`, roleData);

      // Update status if changed
      if (formData.isActive !== user.isActive) {
        await axios.put(`/api/user-management/users/${id}/status`, {
          isActive: formData.isActive
        });
      }

      // We no longer edit per-user custom permissions here.
      // Access is determined by the selected role and course assignments.
      setSuccess('User role and status updated successfully!');

      setTimeout(() => {
        navigate('/aru/users');
      }, 1500);
    } catch (error) {
      console.error('Error updating user:', error);
      setError(error.response?.data?.message || 'Failed to update user access');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout
        sidebarItems={sidebarItems}
        activeItem="/aru/users"
        headerTitle="BUKSU: ARU"
        sidebarTitle="Alumni Coordination Hub"
        sidebarSubtitle="Administrative Dashboard"
        userEmail={currentUser?.email}
      >
        <div className="loading-container">Loading...</div>
      </DashboardLayout>
    );
  }

  if (!user) {
    return (
      <DashboardLayout
        sidebarItems={sidebarItems}
        activeItem="/aru/users"
        headerTitle="BUKSU: ARU"
        sidebarTitle="Alumni Coordination Hub"
        sidebarSubtitle="Administrative Dashboard"
        userEmail={currentUser?.email}
      >
        <div className="error-container">User not found</div>
      </DashboardLayout>
    );
  }

  const getRoleDisplay = (role) => {
    const roleMap = {
      'aru': 'ARU',
      'acc': 'ACC', // ACC and course-coordinator are the same
      'alumni': 'Alumni',
      'admin': 'ARU',
      'course-coordinator': 'ACC' // Display as ACC
    };
    return roleMap[role] || role.toUpperCase();
  };

  return (
    <DashboardLayout
      sidebarItems={sidebarItems}
      activeItem="/aru/users"
      headerTitle="BUKSU: ARU"
      sidebarTitle="Alumni Coordination Hub"
      sidebarSubtitle="Administrative Dashboard"
      userEmail={currentUser?.email}
    >
      <div className="edit-user-access-container">
        <div className="edit-user-access-header">
          <button onClick={() => navigate('/aru/users')} className="btn-back">
            ← Back
          </button>
          <h1>Edit User Access</h1>
          <div className="user-info-item">
            <span className="user-email">{user.email}</span>
            <span className={`role-badge role-${user.role}`}>
              {getRoleDisplay(user.role)}
            </span>
            <span className={user.isActive ? 'status-active' : 'status-inactive'}>
              {user.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="edit-user-form">
          <div className="form-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', width: '170%', gap: '48px' }}>
              <div className="form-group" style={{ marginBottom: 0, flex: '0 0 auto' }}>
                <label htmlFor="role">Role</label>
                <select
                  id="role"
                  value={formData.role}
                  onChange={handleRoleChange}
                  required
                  style={{ minWidth: '200px' }}
                >
                  <option value="">Select Role</option>
                  <option value="alumni">Alumni</option>
                  <option value="acc">ACC</option>
                  <option value="aru">ARU</option>
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: 0, flex: '0 0 auto', marginLeft: 'auto' }}>
                <label style={{ marginBottom: '8px', display: 'block' }}>Status</label>
                <div className="checkbox-group">
                  <input
                    type="checkbox"
                    id="isActive"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  />
                  <label htmlFor="isActive" className="checkbox-label">
                    Active
                  </label>
                </div>
              </div>
            </div>

            {/* ACC role is the same as course-coordinator, so this section is removed */}
          </div>

          {/* Courses Selection Section - Full Width */}
          {formData.role === 'acc' && (
            <div className="form-section" style={{ gridColumn: '1 / -1', marginTop: '24px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: '500', marginBottom: '16px', color: '#111827' }}>Courses</h3>
              <div style={{
                border: '1px solid #e5e7eb',
                borderRadius: '4px',
                padding: '20px',
                maxHeight: '320px',
                overflowY: 'auto',
                background: 'white',
                width: '100%',
                boxSizing: 'border-box'
              }}>
                {(() => {
                  // Group courses by college and level
                  const grouped = courses.reduce((acc, course) => {
                    const college = course.collegeName || 'Other';
                    const level = course.level || 'Other';
                    const key = `${college}-${level}`;
                    if (!acc[key]) {
                      acc[key] = { college, level, courses: [] };
                    }
                    acc[key].courses.push(course);
                    return acc;
                  }, {});

                  const sortedGroups = Object.values(grouped).sort((a, b) => {
                    if (a.college !== b.college) return a.college.localeCompare(b.college);
                    return a.level.localeCompare(b.level);
                  });

                  // Filter courses based on selected courses' college
                  let availableCourses = courses;
                  if (formData.courseIds && formData.courseIds.length > 0) {
                    const selectedCourse = courses.find(c => formData.courseIds.includes(c._id));
                    if (selectedCourse) {
                      availableCourses = courses.filter(c => c.collegeName === selectedCourse.collegeName);
                    }
                  }

                  return sortedGroups.map((group, groupIndex) => {
                    const groupCourses = group.courses.filter(c => availableCourses.includes(c));
                    if (groupCourses.length === 0) return null;

                    return (
                      <div key={`${group.college}-${group.level}-${groupIndex}`} style={{ marginBottom: '20px' }}>
                        <div style={{ fontWeight: '500', fontSize: '14px', marginBottom: '12px', color: '#6b7280', paddingBottom: '8px', borderBottom: '1px solid #e5e7eb' }}>
                          {group.college} - {group.level}
                        </div>
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                          gap: '12px',
                          paddingTop: '4px'
                        }}>
                          {groupCourses.map(course => {
                            const isChecked = formData.courseIds && formData.courseIds.includes(course._id);
                            return (
                              <label
                                key={course._id}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '10px',
                                  padding: '8px 12px',
                                  cursor: 'pointer',
                                  fontSize: '14px',
                                  borderRadius: '4px',
                                  transition: 'background-color 0.2s',
                                  backgroundColor: isChecked ? '#f3f4f6' : 'transparent',
                                  border: isChecked ? '1px solid #d1d5db' : '1px solid transparent'
                                }}
                                onMouseEnter={(e) => {
                                  if (!isChecked) e.currentTarget.style.backgroundColor = '#f9fafb';
                                }}
                                onMouseLeave={(e) => {
                                  if (!isChecked) e.currentTarget.style.backgroundColor = 'transparent';
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    const newCourseIds = e.target.checked
                                      ? [...(formData.courseIds || []), course._id]
                                      : (formData.courseIds || []).filter(id => id !== course._id);
                                    setFormData(prev => ({
                                      ...prev,
                                      courseIds: newCourseIds,
                                      courseId: newCourseIds.length === 1 ? newCourseIds[0] : (newCourseIds.length > 0 ? newCourseIds[0] : '')
                                    }));
                                  }}
                                  style={{ width: '18px', height: '18px', cursor: 'pointer', flexShrink: 0 }}
                                />
                                <span style={{ flex: 1 }}>{course.courseName}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
              {formData.courseIds && formData.courseIds.length > 0 && (
                <small style={{ color: '#6b7280', marginTop: '12px', display: 'block', fontSize: '13px' }}>
                  {formData.courseIds.length} selected
                </small>
              )}
            </div>
          )}

          {/* Permissions Section - simplified: permissions follow the selected role */}
          <div className="form-section permissions-preview-section">
            <h3>Permissions</h3>
            <p className="permissions-description" style={{ color: '#6b7280', fontSize: '14px', marginBottom: '8px' }}>
              Permissions are automatically determined by the user&apos;s role (Alumni, ACC, or ARU).
            </p>
            <p className="permissions-description" style={{ color: '#6b7280', fontSize: '13px' }}>
              To adjust what a role can do globally, update the role-based rules in the system. This screen is now focused on
              changing the user&apos;s role, assigned courses, and active status.
            </p>
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          <div className="form-actions">
            <button
              type="button"
              onClick={() => navigate('/aru/users')}
              className="btn btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>

      </div>
    </DashboardLayout>
  );
};

export default ARUEditUserAccess;

