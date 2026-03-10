import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { ToastProvider } from './context/ToastContext'
import PageViewTracker from './components/PageViewTracker'
import ValidatedIdRoute from './components/ValidatedIdRoute'
import ProtectedRoute from './components/ProtectedRoute'
import NotFound from './pages/NotFound'
import Unauthorized from './pages/Unauthorized'

// Auth pages
import Signup from './pages/Signup'
import Login from './pages/Login'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import ARUChangePassword from './pages/ARUChangePassword'
import CourseCoordinatorChangePassword from './pages/CourseCoordinatorChangePassword'

// Alumni pages
import Dashboard from './pages/Dashboard'
import Profile from './pages/Profile'
import Tracer from './pages/Tracer'
import Settings from './pages/Settings'
import Notifications from './pages/Notifications'

// ARU pages
import ARUDashboard from './pages/ARUDashboard'
import ARUAlumniAccounts from './pages/ARUAlumniAccounts'
import ARUAlumniAccountDetails from './pages/ARUAlumniAccountDetails'
import ARUCourseCoordinators from './pages/ARUCourseCoordinators'
import ARUNotifications from './pages/ARUNotifications'
import ARUSettings from './pages/ARUSettings'
import ARUProfile from './pages/ARUProfile'
import ARUUsers from './pages/ARUUsers'
import ARUEditUserAccess from './pages/ARUEditUserAccess'
import ARUPermissionManagement from './pages/ARUPermissionManagement'

// Course Coordinator pages
import CourseCoordinatorDashboard from './pages/CourseCoordinatorDashboard'
import CourseCoordinatorAlumni from './pages/CourseCoordinatorAlumni'
import CourseCoordinatorAlumniDetails from './pages/CourseCoordinatorAlumniDetails'
import CourseCoordinatorNotifications from './pages/CourseCoordinatorNotifications'
import CourseCoordinatorSettings from './pages/CourseCoordinatorSettings'
import CourseCoordinatorProfile from './pages/CourseCoordinatorProfile'
import './App.css'

function App() {
  return (
    <Router>
      <PageViewTracker />
      <ToastProvider>
        <div className="App">
          <Routes>
            {/* Root redirect */}
            <Route path="/" element={<Navigate to="/login" replace />} />

            {/* Authentication Routes - Static */}
            <Route path="/login" element={<Login />} />
            <Route path="/alumni/login" element={<Login />} />
            <Route path="/acc/login" element={<Login />} />
            <Route path="/aru/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/aru/change-password" element={<ARUChangePassword />} />
            <Route path="/course-coordinator/change-password" element={<CourseCoordinatorChangePassword />} />

            {/* Error Pages - Static */}
            <Route path="/unauthorized" element={<Unauthorized />} />

            {/* Alumni Routes - Static List Pages */}
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/alumni/dashboard" element={<Dashboard />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/alumni/profile" element={<Profile />} />
            <Route path="/tracer" element={<Tracer />} />
            <Route path="/alumni/tracer" element={<Tracer />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/alumni/settings" element={<Settings />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/alumni/notifications" element={<Notifications />} />

            {/* ARU Routes - Static List Pages */}
            <Route path="/aru/dashboard" element={<ARUDashboard />} />
            <Route path="/aru/profile" element={<ARUProfile />} />
            <Route path="/aru/settings" element={<ARUSettings />} />
            <Route path="/aru/notifications" element={<ARUNotifications />} />
            <Route path="/aru/course-coordinators" element={<ARUCourseCoordinators />} />
            <Route path="/aru/alumni-accounts" element={<ARUAlumniAccounts />} />
            <Route 
              path="/aru/users" 
              element={
                <ProtectedRoute allowedRoles={['aru']}>
                  <ARUUsers />
                </ProtectedRoute>
              } 
            />
            <Route 
              path="/aru/users/:id/edit" 
              element={
                <ProtectedRoute allowedRoles={['aru']}>
                  <ARUEditUserAccess />
                </ProtectedRoute>
              } 
            />
            <Route 
              path="/aru/permissions" 
              element={
                <ProtectedRoute allowedRoles={['aru']}>
                  <ARUPermissionManagement />
                </ProtectedRoute>
              } 
            />
            
            {/* ARU Detail Pages - Dynamic with ID Validation */}
            <Route 
              path="/aru/alumni-accounts/:alumniId" 
              element={
                <ValidatedIdRoute 
                  Component={ARUAlumniAccountDetails} 
                  idParamName="alumniId" 
                />
              } 
            />

            {/* Course Coordinator Routes - Static List Pages */}
            <Route path="/course-coordinator/dashboard" element={<CourseCoordinatorDashboard />} />
            <Route path="/course-coordinator/profile" element={<CourseCoordinatorProfile />} />
            <Route path="/course-coordinator/settings" element={<CourseCoordinatorSettings />} />
            <Route path="/course-coordinator/notifications" element={<CourseCoordinatorNotifications />} />
            <Route path="/course-coordinator/alumni" element={<CourseCoordinatorAlumni />} />
            
            {/* Course Coordinator Detail Pages - Dynamic with ID Validation */}
            <Route 
              path="/course-coordinator/alumni/:alumniId" 
              element={
                <ValidatedIdRoute 
                  Component={CourseCoordinatorAlumniDetails} 
                  idParamName="alumniId" 
                />
              } 
            />

            {/* 404 - Catch all unmatched routes */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
      </ToastProvider>
    </Router>
  )
}

export default App
