import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import useAuth from '../hooks/useAuth';
import DashboardLayout from '../components/DashboardLayout';
import '../styles/ARUPermissionManagement.css';

const ARUPermissionManagement = () => {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const [selectedRole, setSelectedRole] = useState('aru');
  const [permissions, setPermissions] = useState({});
  const [resources, setResources] = useState([]);
  const [actions, setActions] = useState(['create', 'read', 'update']);
  const [loading, setLoading] = useState(true);

  const roleDisplayNames = {
    'aru': 'ARU (Administrator)',
    'acc': 'ACC (Course Coordinator)',
    'alumni': 'Alumni'
  };

  const actionDisplayNames = {
    'create': 'Add',
    'read': 'View',
    'update': 'Edit'
  };

  const getPermissionDescription = (resource, action) => {
    const resourceName = resourceDisplayNames[resource] || resource;
    const actionName = actionDisplayNames[action] || action;
    return `${actionName} ${resourceName}`;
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

  const fetchPermissions = useCallback(async () => {
    setLoading(true);
    try {
      const response = await axios.get('/api/user-management/permissions');

      if (response.data && response.data.success) {
        setPermissions(response.data.permissions || {});
        setResources(response.data.resources || []);
        // Filter out 'delete' action from backend response
        const backendActions = response.data.actions || ['create', 'read', 'update'];
        setActions(backendActions.filter(action => action !== 'delete'));
      } else {
        console.error('Unexpected response format:', response.data);
      }
    } catch (error) {
      console.error('Error fetching permissions:', error);
      if (error.response?.status === 403) {
        alert('Access denied. You do not have permission to view permissions.');
        navigate('/unauthorized');
      } else if (error.response?.status === 401) {
        alert('Session expired. Please log in again.');
        navigate('/login');
      }
    } finally {
      setLoading(false);
    }
  }, [navigate]);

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

    fetchPermissions();
  }, [currentUser, fetchPermissions, navigate]);

  const handleRoleChange = (role) => {
    setSelectedRole(role);
  };

  const getPermissionValue = (role, resource, action) => {
    if (!permissions[role] || !permissions[role][resource]) {
      return false;
    }
    return permissions[role][resource][action] || false;
  };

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

  // Split resources into four columns for better space utilization
  const columnCount = 4;
  const resourcesPerColumn = Math.ceil(resources.length / columnCount);
  const column1Resources = resources.slice(0, resourcesPerColumn);
  const column2Resources = resources.slice(resourcesPerColumn, resourcesPerColumn * 2);
  const column3Resources = resources.slice(resourcesPerColumn * 2, resourcesPerColumn * 3);
  const column4Resources = resources.slice(resourcesPerColumn * 3);

  return (
    <DashboardLayout
      sidebarItems={sidebarItems}
      activeItem="/aru/permissions"
      headerTitle="BUKSU: ARU"
      sidebarTitle="Alumni Coordination Hub"
      sidebarSubtitle="Administrative Dashboard"
      userEmail={currentUser?.email}
    >
      <div className="permission-management-container">
        <div className="page-header">
          <h1>Permission Management</h1>
          <p>Manage role-based permissions for ARU, ACC, and Alumni</p>
          <div className="permissions-legend" style={{ marginTop: '8px', padding: '8px 10px', backgroundColor: '#f8f9fa', borderRadius: '4px', fontSize: '12px' }}>
            <strong>Permission Guide:</strong>
            <ul style={{ margin: '4px 0 0 16px', padding: 0, fontSize: '12px' }}>
              <li><strong>Add:</strong> Create new records</li>
              <li><strong>View:</strong> Read and see information</li>
              <li><strong>Edit:</strong> Modify existing records</li>
            </ul>
          </div>
        </div>

        {/* Role Selector */}
        <div className="role-selector">
          {['aru', 'acc', 'alumni'].map(role => (
            <button
              key={role}
              className={`role-tab ${selectedRole === role ? 'active' : ''}`}
              onClick={() => handleRoleChange(role)}
            >
              {roleDisplayNames[role]}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="loading">Loading permissions...</div>
        ) : (
          <div className="permissions-content">
            <div className="permissions-grid">
              {/* Column 1 */}
              <div className="permissions-column">
                {column1Resources.map(resource => {
                  const resourceName = resourceDisplayNames[resource] || resource;
                  const hasAnyPermission = actions.some(action => getPermissionValue(selectedRole, resource, action));

                  return (
                    <div key={resource} className="resource-group">
                      <div className="resource-header">
                        <label className="resource-checkbox">
                          <input
                            type="checkbox"
                            checked={hasAnyPermission}
                            readOnly
                          />
                          <span className="resource-name-bold">{resourceName}</span>
                        </label>
                      </div>
                      <div className="resource-items">
                        {actions.map(action => {
                          const hasPermission = getPermissionValue(selectedRole, resource, action);
                          return (
                            <label key={action} className="resource-item">
                              <input
                                type="checkbox"
                                checked={hasPermission}
                                readOnly
                              />
                              <span title={`${resource}.${action}`}>{getPermissionDescription(resource, action)}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Column 2 */}
              <div className="permissions-column">
                {column2Resources.map(resource => {
                  const resourceName = resourceDisplayNames[resource] || resource;
                  const hasAnyPermission = actions.some(action => getPermissionValue(selectedRole, resource, action));

                  return (
                    <div key={resource} className="resource-group">
                      <div className="resource-header">
                        <label className="resource-checkbox">
                          <input
                            type="checkbox"
                            checked={hasAnyPermission}
                            readOnly
                          />
                          <span className="resource-name-bold">{resourceName}</span>
                        </label>
                      </div>
                      <div className="resource-items">
                        {actions.map(action => {
                          const hasPermission = getPermissionValue(selectedRole, resource, action);
                          return (
                            <label key={action} className="resource-item">
                              <input
                                type="checkbox"
                                checked={hasPermission}
                                readOnly
                              />
                              <span title={`${resource}.${action}`}>{getPermissionDescription(resource, action)}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Column 3 */}
              <div className="permissions-column">
                {column3Resources.map(resource => {
                  const resourceName = resourceDisplayNames[resource] || resource;
                  const hasAnyPermission = actions.some(action => getPermissionValue(selectedRole, resource, action));

                  return (
                    <div key={resource} className="resource-group">
                      <div className="resource-header">
                        <label className="resource-checkbox">
                          <input
                            type="checkbox"
                            checked={hasAnyPermission}
                            readOnly
                          />
                          <span className="resource-name-bold">{resourceName}</span>
                        </label>
                      </div>
                      <div className="resource-items">
                        {actions.map(action => {
                          const hasPermission = getPermissionValue(selectedRole, resource, action);
                          return (
                            <label key={action} className="resource-item">
                              <input
                                type="checkbox"
                                checked={hasPermission}
                                readOnly
                              />
                              <span title={`${resource}.${action}`}>{getPermissionDescription(resource, action)}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Column 4 */}
              <div className="permissions-column">
                {column4Resources.map(resource => {
                  const resourceName = resourceDisplayNames[resource] || resource;
                  const hasAnyPermission = actions.some(action => getPermissionValue(selectedRole, resource, action));

                  return (
                    <div key={resource} className="resource-group">
                      <div className="resource-header">
                        <label className="resource-checkbox">
                          <input
                            type="checkbox"
                            checked={hasAnyPermission}
                            readOnly
                          />
                          <span className="resource-name-bold">{resourceName}</span>
                        </label>
                      </div>
                      <div className="resource-items">
                        {actions.map(action => {
                          const hasPermission = getPermissionValue(selectedRole, resource, action);
                          return (
                            <label key={action} className="resource-item">
                              <input
                                type="checkbox"
                                checked={hasPermission}
                                readOnly
                              />
                              <span title={`${resource}.${action}`}>{getPermissionDescription(resource, action)}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default ARUPermissionManagement;

