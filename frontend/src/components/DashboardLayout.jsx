import { useNavigate } from 'react-router-dom'
import AuthService from '../services/AuthService'
import Swal from 'sweetalert2'
import './DashboardLayout.css'

const DashboardLayout = ({
  children,
  sidebarItems,
  activeItem,
  headerTitle = "BUKSU: Alumni MS",
  sidebarTitle = "Hello, Achievers!",
  sidebarSubtitle = "Let's Stay Connected.",
  userEmail = null,
  onRefresh = null,
  loading = false
}) => {
  const navigate = useNavigate()

  const handleLogout = async () => {
    const result = await Swal.fire({
      title: 'Confirm Logout',
      text: 'Are you sure you want to log out?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Logout',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      customClass: {
        popup: 'swal-popup',
        title: 'swal-title',
        confirmButton: 'swal-btn swal-btn--danger',
        cancelButton: 'swal-btn swal-btn--secondary'
      }
    })

    if (result.isConfirmed) {
      AuthService.logout(navigate)
    }
  }

  return (
    <div className="dashboard-container">
      {/* Sidebar */}
      <div className="sidebar">
        <div className="sidebar-header">
          <div className="logo">
            <div className="logo-shield">
              <div className="shield-blue"></div>
              <div className="shield-yellow"></div>
              <div className="shield-red"></div>
            </div>
          </div>
          <h2>{sidebarTitle}</h2>
          <p>{sidebarSubtitle}</p>
        </div>

        <nav className="sidebar-nav">
          {sidebarItems.map((item, index) => (
            <button
              key={index}
              className={`nav-item ${activeItem === item.path ? 'active' : ''}`}
              onClick={() => item.onClick ? item.onClick() : navigate(item.path)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
              {item.badge !== undefined && item.badge > 0 && (
                <span className="badge">{item.badge}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button className="logout-btn" onClick={handleLogout}>
            <span className="nav-icon">←</span>
            Log out
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="main-content">
        <header className="main-header">
          <div className="header-logo">
            <div className="logo-shield">
              <div className="shield-blue"></div>
              <div className="shield-yellow"></div>
              <div className="shield-red"></div>
            </div>
            <h1>{headerTitle}</h1>
          </div>
          <div className="header-actions">
            {onRefresh && (
              <button className="refresh-btn" onClick={onRefresh} disabled={loading}>
                {loading ? 'Refreshing...' : '🔄 Refresh'}
              </button>
            )}
          </div>
        </header>

        {children}
      </div>
    </div>
  )
}

export default DashboardLayout

