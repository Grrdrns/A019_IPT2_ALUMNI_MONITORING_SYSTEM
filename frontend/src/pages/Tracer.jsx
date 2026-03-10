import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import AuthService from '../services/AuthService'
import { showLoading, hideLoading } from '../utils/alert'
import { useAccountChange } from '../hooks/useAccountChange'
import './Tracer.css'
import '../styles/alerts.css'

const Tracer = () => {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [isEditing, setIsEditing] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [saveLoading, setSaveLoading] = useState(false)
  const [formData, setFormData] = useState({
    firstJobInfo: {
      jobRelatedToCourse: '',
      reasonsForAccepting: [],
      reasonsForAcceptingOther: '',
      howFoundJob: '',
      timeToLandJob: '',
      positionLevel: '',
      curriculumRelevant: '',
      competenciesUseful: [],
      competenciesUsefulOther: '',
      employmentHistory: ''
    },
    curriculumImprovement: {
      programStrength: [],
      programStrengthOther: '',
      overallExperienceRating: '',
      suggestionsForImprovement: '',
      competenciesUsefulInEmployment: [],
      competenciesUsefulInEmploymentOther: '',
      waysToGiveBack: [],
      waysToGiveBackOther: ''
    },
    currentEmployment: {
      businessAgencyName: '',
      withinBukidnonProvince: '',
      provinceOrCountry: '',
      rankPosition: '',
      employmentStatus: '',
      monthlyGrossIncomeRange: '',
      companyId: '',
      jobConnectionToEnvironment: ''
    },
    voluntaryWork: [],
    trainings: [{ name: '', provider: '', dateEarned: '' }],
    licensure: {
      eligibilityType: [],
      eligibilityTypeOther: '',
      certificationName: '',
      monthYearPassed: '',
      passingRate: '',
      otherEligibility: ''
    },
    lawDegree: {
      courseProgram: '',
      yearCompleted: ''
    },
    educationalBackground: {
      highestEducationAttained: '',
      courseDegree: '',
      highestEducationInBukSU: '',
      campus: ''
    }
  })

  const fetchTracerData = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        navigate('/')
        return
      }

      const response = await axios.get('http://localhost:5000/api/alumni/tracer', {
        headers: { Authorization: `Bearer ${token}` }
      })

      // The backend returns { success: true, tracer: {...} }
      const tracer = response.data.tracer || {}

      if (tracer && Object.keys(tracer).length > 0) {

        // Initialize form data with fetched data or defaults
        setFormData({
          firstJobInfo: {
            jobRelatedToCourse: tracer.firstJobInfo?.jobRelatedToCourse || '',
            reasonsForAccepting: tracer.firstJobInfo?.reasonsForAccepting || [],
            reasonsForAcceptingOther: tracer.firstJobInfo?.reasonsForAcceptingOther || '',
            howFoundJob: tracer.firstJobInfo?.howFoundJob || '',
            timeToLandJob: tracer.firstJobInfo?.timeToLandJob || '',
            positionLevel: tracer.firstJobInfo?.positionLevel || '',
            curriculumRelevant: tracer.firstJobInfo?.curriculumRelevant || '',
            competenciesUseful: tracer.firstJobInfo?.competenciesUseful || [],
            competenciesUsefulOther: tracer.firstJobInfo?.competenciesUsefulOther || '',
            employmentHistory: tracer.firstJobInfo?.employmentHistory || ''
          },
          curriculumImprovement: {
            programStrength: tracer.curriculumImprovement?.programStrength || [],
            programStrengthOther: tracer.curriculumImprovement?.programStrengthOther || '',
            overallExperienceRating: tracer.curriculumImprovement?.overallExperienceRating || '',
            suggestionsForImprovement: tracer.curriculumImprovement?.suggestionsForImprovement || '',
            competenciesUsefulInEmployment: tracer.curriculumImprovement?.competenciesUsefulInEmployment || [],
            competenciesUsefulInEmploymentOther: tracer.curriculumImprovement?.competenciesUsefulInEmploymentOther || '',
            waysToGiveBack: tracer.curriculumImprovement?.waysToGiveBack || [],
            waysToGiveBackOther: tracer.curriculumImprovement?.waysToGiveBackOther || ''
          },
          currentEmployment: {
            businessAgencyName: tracer.currentEmployment?.businessAgencyName || '',
            withinBukidnonProvince: tracer.currentEmployment?.withinBukidnonProvince || '',
            provinceOrCountry: tracer.currentEmployment?.provinceOrCountry || '',
            rankPosition: tracer.currentEmployment?.rankPosition || '',
            employmentStatus: tracer.currentEmployment?.employmentStatus || '',
            monthlyGrossIncomeRange: tracer.currentEmployment?.monthlyGrossIncomeRange || '',
            companyId: tracer.currentEmployment?.companyId || '',
            jobConnectionToEnvironment: tracer.currentEmployment?.jobConnectionToEnvironment || ''
          },
          voluntaryWork: tracer.voluntaryWork && tracer.voluntaryWork.length > 0
            ? tracer.voluntaryWork
            : [{ organizationName: '', monthYearStarted: '', positionNatureOfInvolvement: '', projectsActivelyJoined: '' }],
          trainings: tracer.trainings && tracer.trainings.length > 0
            ? tracer.trainings
            : [{ name: '', provider: '', dateEarned: '' }],
          licensure: {
            eligibilityType: tracer.licensure?.eligibilityType || [],
            eligibilityTypeOther: tracer.licensure?.eligibilityTypeOther || '',
            certificationName: tracer.licensure?.certificationName || '',
            monthYearPassed: tracer.licensure?.monthYearPassed || '',
            passingRate: tracer.licensure?.passingRate || '',
            otherEligibility: tracer.licensure?.otherEligibility || ''
          },
          lawDegree: {
            courseProgram: tracer.lawDegree?.courseProgram || '',
            yearCompleted: tracer.lawDegree?.yearCompleted || ''
          },
          educationalBackground: {
            highestEducationAttained: tracer.educationalBackground?.highestEducationAttained || '',
            courseDegree: tracer.educationalBackground?.courseDegree || '',
            highestEducationInBukSU: tracer.educationalBackground?.highestEducationInBukSU || '',
            campus: tracer.educationalBackground?.campus || ''
          }
        })
      }
    } catch (err) {
      console.error('Error fetching tracer data:', err)
      if (err.response?.status === 401) {
        AuthService.logout(navigate)
        return
      } else if (err.response?.data?.message) {
        setError(err.response.data.message)
      } else {
        setError('Failed to load tracer data. Please try again.')
      }
    } finally {
      setLoading(false)
      hideLoading()
    }
  }, [navigate])

  const fetchUnreadCount = useCallback(async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) return

      const response = await axios.get('http://localhost:5000/api/alumni/notifications/unread-count', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setUnreadCount(response.data.unreadCount || 0)
    } catch (err) {
      console.error('Error fetching unread count:', err)
    }
  }, [])

  useAccountChange(
    () => {
      setFormData({
        firstJobInfo: {
          jobRelatedToCourse: '',
          reasonsForAccepting: [],
          reasonsForAcceptingOther: '',
          howFoundJob: '',
          timeToLandJob: '',
          positionLevel: '',
          curriculumRelevant: '',
          competenciesUseful: [],
          competenciesUsefulOther: '',
          employmentHistory: ''
        },
        curriculumImprovement: {
          programStrength: [],
          programStrengthOther: '',
          overallExperienceRating: '',
          suggestionsForImprovement: '',
          competenciesUsefulInEmployment: [],
          competenciesUsefulInEmploymentOther: '',
          waysToGiveBack: [],
          waysToGiveBackOther: ''
        },
        currentEmployment: {
          businessAgencyName: '',
          withinBukidnonProvince: '',
          provinceOrCountry: '',
          rankPosition: '',
          employmentStatus: '',
          monthlyGrossIncomeRange: '',
          companyId: '',
          jobConnectionToEnvironment: ''
        },
        voluntaryWork: [{ organizationName: '', monthYearStarted: '', positionNatureOfInvolvement: '', projectsActivelyJoined: '' }],
        trainings: [{ name: '', provider: '', dateEarned: '' }],
        licensure: {
          eligibilityType: [],
          eligibilityTypeOther: '',
          certificationName: '',
          monthYearPassed: '',
          passingRate: '',
          otherEligibility: ''
        },
        lawDegree: {
          courseProgram: '',
          yearCompleted: ''
        },
        educationalBackground: {
          highestEducationAttained: '',
          courseDegree: '',
          highestEducationInBukSU: '',
          campus: ''
        }
      })
      setLoading(true)
      showLoading({ title: 'Loading...', text: 'Refreshing tracer data' })
      fetchTracerData()
      fetchUnreadCount()
    },
    () => {
      navigate('/login')
    }
  )

  useEffect(() => {
    if (loading) {
      showLoading({ title: 'Loading...', text: 'Loading tracer data' })
    }
    fetchTracerData()
    fetchUnreadCount()

    const interval = setInterval(() => {
      fetchUnreadCount()
    }, 30000)

    return () => clearInterval(interval)
  }, [fetchTracerData, fetchUnreadCount])

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target
    const nameParts = name.split('.')

    if (nameParts.length === 1) {
      setFormData(prev => ({
        ...prev,
        [name]: value
      }))
    } else if (nameParts.length === 2) {
      setFormData(prev => ({
        ...prev,
        [nameParts[0]]: {
          ...prev[nameParts[0]],
          [nameParts[1]]: value
        }
      }))
    } else if (nameParts.length === 3) {
      setFormData(prev => ({
        ...prev,
        [nameParts[0]]: {
          ...prev[nameParts[0]],
          [nameParts[1]]: {
            ...prev[nameParts[0]][nameParts[1]],
            [nameParts[2]]: value
          }
        }
      }))
    }
  }

  const handleCheckboxChange = (section, field, value) => {
    setFormData(prev => {
      const currentArray = prev[section][field] || []
      const isChecked = currentArray.includes(value)

      return {
        ...prev,
        [section]: {
          ...prev[section],
          [field]: isChecked
            ? currentArray.filter(item => item !== value)
            : [...currentArray, value]
        }
      }
    })
  }

  const handleArrayInputChange = (section, index, field, value) => {
    setFormData(prev => {
      const newArray = [...prev[section]]
      newArray[index] = {
        ...newArray[index],
        [field]: value
      }
      return {
        ...prev,
        [section]: newArray
      }
    })
  }

  const addArrayItem = (section, defaultItem) => {
    setFormData(prev => ({
      ...prev,
      [section]: [...prev[section], defaultItem]
    }))
  }

  const removeArrayItem = (section, index) => {
    setFormData(prev => ({
      ...prev,
      [section]: prev[section].filter((_, i) => i !== index)
    }))
  }

  const handleSave = async () => {
    try {
      setSaveLoading(true)
      setSaveSuccess(false)
      setError(null)
      const token = localStorage.getItem('token')

      if (!token) {
        setError('Authentication required. Please log in again.')
        return
      }

      // Clean up empty arrays for voluntaryWork and trainings
      // Convert overallExperienceRating to number if it exists
      const cleanedData = {
        ...formData,
        curriculumImprovement: {
          ...formData.curriculumImprovement,
          overallExperienceRating: formData.curriculumImprovement.overallExperienceRating 
            ? Number(formData.curriculumImprovement.overallExperienceRating) 
            : undefined
        },
        voluntaryWork: formData.voluntaryWork.filter(item =>
          item.organizationName || item.monthYearStarted || item.positionNatureOfInvolvement || item.projectsActivelyJoined
        ),
        trainings: formData.trainings.filter(item =>
          item.name || item.provider || item.dateEarned
        )
      }

      // Process data: convert empty strings to null for clearing fields, but keep nested objects as objects
      const processDataForSave = (obj) => {
        if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
          // For arrays, process each item
          if (Array.isArray(obj)) {
            return obj.map(item => typeof item === 'object' && item !== null ? processDataForSave(item) : item)
          }
          return obj
        }
        
        const processed = {}
        for (const [key, value] of Object.entries(obj)) {
          if (value === '') {
            // Convert empty strings to null to explicitly clear the field
            processed[key] = null
          } else if (Array.isArray(value)) {
            // Keep arrays as-is (even if empty, they're valid)
            processed[key] = value
          } else if (typeof value === 'object' && value !== null) {
            // Recursively process nested objects
            const nested = processDataForSave(value)
            // Always include nested objects, even if empty, to avoid "Cast to Object failed" errors
            processed[key] = nested
          } else {
            processed[key] = value
          }
        }
        return processed
      }

      // Ensure required nested objects exist (even if empty) to prevent "Cast to Object failed" errors
      const ensureNestedObjects = (data) => {
        const requiredNestedObjects = ['lawDegree', 'educationalBackground', 'firstJobInfo', 'curriculumImprovement', 'currentEmployment', 'licensure']
        
        const ensured = { ...data }
        
        for (const key of requiredNestedObjects) {
          if (!ensured[key] || typeof ensured[key] !== 'object' || Array.isArray(ensured[key])) {
            // If it doesn't exist or isn't an object, set it to an empty object
            ensured[key] = {}
          }
        }
        
        return ensured
      }

      const processed = processDataForSave(cleanedData)
      const finalData = ensureNestedObjects(processed)

      const response = await axios.put('http://localhost:5000/api/alumni/tracer', finalData, {
        headers: { Authorization: `Bearer ${token}` }
      })

      // Refresh tracer data to get updated values
      await fetchTracerData()

      // Store a flag to indicate tracer was updated (for dashboard refresh)
      localStorage.setItem('tracerUpdated', Date.now().toString())

      setSaveSuccess(true)
      setIsEditing(false)
      setTimeout(() => setSaveSuccess(false), 3000)
    } catch (err) {
      console.error('Error saving tracer data:', err)
      console.error('Error response:', err.response?.data)
      
      if (err.response?.status === 401) {
        setError('Authentication failed. Please log in again.')
        AuthService.logout(navigate)
      } else if (err.response?.data?.message === 'Validation Error') {
        // Show detailed validation errors
        const errorDetails = err.response.data.error || err.response.data.message
        const fields = err.response.data.fields || []
        let errorMsg = 'Validation Error: '
        
        if (err.response.data.details) {
          const details = Object.entries(err.response.data.details)
            .map(([field, msg]) => `${field}: ${msg}`)
            .join('; ')
          errorMsg += details
        } else {
          errorMsg += errorDetails
        }
        
        setError(errorMsg)
      } else if (err.response?.data?.message) {
        setError(err.response.data.message)
      } else if (err.response?.data?.error) {
        setError(err.response.data.error)
      } else if (err.message) {
        setError(`Failed to save tracer data: ${err.message}`)
      } else {
        setError('Failed to save tracer data. Please try again.')
      }
    } finally {
      setSaveLoading(false)
    }
  }

  const handleSidebarClick = (path) => {
    navigate(path)
  }

  // Check if tracer data is empty
  const isTracerEmpty = () => {
    // Check if any meaningful data exists
    const hasFirstJobInfo = formData.firstJobInfo.jobRelatedToCourse ||
      formData.firstJobInfo.reasonsForAccepting.length > 0 ||
      formData.firstJobInfo.howFoundJob ||
      formData.firstJobInfo.timeToLandJob ||
      formData.firstJobInfo.positionLevel ||
      formData.firstJobInfo.curriculumRelevant ||
      formData.firstJobInfo.competenciesUseful.length > 0 ||
      formData.firstJobInfo.employmentHistory

    const hasCurriculumImprovement = formData.curriculumImprovement.programStrength.length > 0 ||
      formData.curriculumImprovement.overallExperienceRating ||
      formData.curriculumImprovement.suggestionsForImprovement ||
      formData.curriculumImprovement.competenciesUsefulInEmployment.length > 0 ||
      formData.curriculumImprovement.waysToGiveBack.length > 0

    const hasCurrentEmployment = formData.currentEmployment.businessAgencyName ||
      formData.currentEmployment.withinBukidnonProvince ||
      formData.currentEmployment.rankPosition ||
      formData.currentEmployment.employmentStatus ||
      formData.currentEmployment.monthlyGrossIncomeRange ||
      formData.currentEmployment.companyId ||
      formData.currentEmployment.jobConnectionToEnvironment

    const hasVoluntaryWork = formData.voluntaryWork.some(work =>
      work.organizationName || work.monthYearStarted || work.positionNatureOfInvolvement || work.projectsActivelyJoined
    )

    const hasTrainings = formData.trainings.some(training =>
      training.name || training.provider || training.dateEarned
    )

    const hasLicensure = formData.licensure.eligibilityType.length > 0 ||
      formData.licensure.certificationName ||
      formData.licensure.monthYearPassed ||
      formData.licensure.passingRate ||
      formData.licensure.otherEligibility

    const hasLawDegree = formData.lawDegree.courseProgram || formData.lawDegree.yearCompleted

    const hasEducationalBackground = formData.educationalBackground.highestEducationAttained ||
      formData.educationalBackground.courseDegree ||
      formData.educationalBackground.highestEducationInBukSU ||
      formData.educationalBackground.campus

    return !(hasFirstJobInfo || hasCurriculumImprovement || hasCurrentEmployment ||
      hasVoluntaryWork || hasTrainings || hasLicensure || hasLawDegree || hasEducationalBackground)
  }

  const handleGetStarted = () => {
    setIsEditing(true)
  }

  if (loading) {
    return <div className="tracer-container">Loading...</div>
  }

  return (
    <div className="tracer-container">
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
          <h2>Hello, Achievers!</h2>
          <p>Let's Stay Connected.</p>
        </div>

        <nav className="sidebar-nav">
          <button className="nav-item" onClick={() => handleSidebarClick('/alumni/dashboard')}>
            <span className="nav-icon">📊</span>
            Dashboard
          </button>
          <button className="nav-item" onClick={() => handleSidebarClick('/alumni/profile')}>
            <span className="nav-icon">👤</span>
            Profile
          </button>
          <button className="nav-item active" onClick={() => handleSidebarClick('/alumni/tracer')}>
            <span className="nav-icon">📋</span>
            Alumni Tracer
          </button>
          <button className="nav-item" onClick={() => handleSidebarClick('/alumni/notifications')}>
            <span className="nav-icon">🔔</span>
            Notifications
            {unreadCount > 0 && <span className="badge">{unreadCount}</span>}
          </button>
          <button className="nav-item" onClick={() => handleSidebarClick('/alumni/settings')}>
            <span className="nav-icon">⚙️</span>
            Settings
          </button>
        </nav>

        <div className="sidebar-footer">
          <button className="logout-btn" onClick={() => AuthService.logout(navigate)}>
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
            <h1>BUKSU: Alumni MS</h1>
          </div>
        </header>

        <div className="tracer-content">
          <div className="page-header">
            <h2>Alumni Tracer</h2>
            <div className="header-actions">
              {isEditing ? (
                <div className="action-buttons">
                  <button onClick={() => setIsEditing(false)} className="btn-secondary">
                    Cancel
                  </button>
                  <button onClick={handleSave} className="btn-primary" disabled={saveLoading}>
                    {saveLoading ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              ) : (
                <button onClick={() => setIsEditing(true)} className="btn-primary">
                  Edit Tracer
                </button>
              )}
            </div>
          </div>

          {saveSuccess && (
            <div className="alert alert-success">
              Tracer data saved successfully!
            </div>
          )}

          {error && (
            <div className="alert alert-error">
              {error}
            </div>
          )}

          {isTracerEmpty() && !isEditing ? (
            <div className="get-started-container">
              <div className="get-started-content">
                <div className="get-started-icon">📋</div>
                <h2>Get Started with Alumni Tracer</h2>
                <p>Start filling out your alumni tracer information to help us track your career progress and improve our programs.</p>
                <button onClick={handleGetStarted} className="btn-get-started">
                  Get Started
                </button>
              </div>
            </div>
          ) : (
            <div className="tracer-cards">
              {/* Current Employment Information Card - Priority 1 */}
              <div className="tracer-card">
                <h3>Current Employment Information</h3>
                {isEditing ? (
                  <div className="edit-form">
                    <div className="form-group">
                      <label>Business/Agency Name</label>
                      <input
                        type="text"
                        name="currentEmployment.businessAgencyName"
                        placeholder="Business/Agency Name"
                        value={formData.currentEmployment.businessAgencyName}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>

                    <div className="form-group">
                      <label>Is the Business/Agency within the Province of Bukidnon?</label>
                      <select
                        name="currentEmployment.withinBukidnonProvince"
                        value={formData.currentEmployment.withinBukidnonProvince}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="Yes">Yes</option>
                        <option value="No">No</option>
                      </select>
                    </div>

                    {formData.currentEmployment.withinBukidnonProvince === 'No' && (
                      <div className="form-group">
                        <label>Province/Country</label>
                        <input
                          type="text"
                          name="currentEmployment.provinceOrCountry"
                          placeholder="Province/Country"
                          value={formData.currentEmployment.provinceOrCountry}
                          onChange={handleInputChange}
                          className="form-input"
                        />
                      </div>
                    )}

                    <div className="form-group">
                      <label>Rank/Position</label>
                      <input
                        type="text"
                        name="currentEmployment.rankPosition"
                        placeholder="Rank/Position"
                        value={formData.currentEmployment.rankPosition}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>

                    <div className="form-group">
                      <label>Employment Status</label>
                      <select
                        name="currentEmployment.employmentStatus"
                        value={formData.currentEmployment.employmentStatus}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="Regular/Permanent/Tenured">Regular/Permanent/Tenured</option>
                        <option value="Temporary">Temporary</option>
                        <option value="Casual">Casual</option>
                        <option value="Contractual">Contractual</option>
                        <option value="Self-employed">Self-employed</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Monthly Gross Income Range</label>
                      <select
                        name="currentEmployment.monthlyGrossIncomeRange"
                        value={formData.currentEmployment.monthlyGrossIncomeRange}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="Below 10,000 pesos">Below 10,000 pesos</option>
                        <option value="10,000 to 20,000 pesos">10,000 to 20,000 pesos</option>
                        <option value="21,000 to 30,000 pesos">21,000 to 30,000 pesos</option>
                        <option value="31,000 to 40,000 pesos">31,000 to 40,000 pesos</option>
                        <option value="41,000 to 50,000 pesos">41,000 to 50,000 pesos</option>
                        <option value="51,000 to 70,000 pesos">51,000 to 70,000 pesos</option>
                        <option value="71,000 to 100,000 pesos">71,000 to 100,000 pesos</option>
                        <option value="Above 100,000 pesos">Above 100,000 pesos</option>
                        <option value="I would rather not tell">I would rather not tell</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Company ID</label>
                      <input
                        type="text"
                        name="currentEmployment.companyId"
                        placeholder="Company ID"
                        value={formData.currentEmployment.companyId}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>

                    <div className="form-group">
                      <label>Is your job connected to the environment?</label>
                      <select
                        name="currentEmployment.jobConnectionToEnvironment"
                        value={formData.currentEmployment.jobConnectionToEnvironment}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="Yes">Yes</option>
                        <option value="No">No</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="info-list">
                    <p><strong>Business/Agency Name:</strong> {formData.currentEmployment.businessAgencyName || 'Not specified'}</p>
                    <p><strong>Within Bukidnon Province:</strong> {formData.currentEmployment.withinBukidnonProvince || 'Not specified'}</p>
                    {formData.currentEmployment.provinceOrCountry && <p><strong>Province/Country:</strong> {formData.currentEmployment.provinceOrCountry}</p>}
                    <p><strong>Rank/Position:</strong> {formData.currentEmployment.rankPosition || 'Not specified'}</p>
                    <p><strong>Employment Status:</strong> {formData.currentEmployment.employmentStatus || 'Not specified'}</p>
                    <p><strong>Monthly Gross Income Range:</strong> {formData.currentEmployment.monthlyGrossIncomeRange || 'Not specified'}</p>
                    <p><strong>Company ID:</strong> {formData.currentEmployment.companyId || 'Not specified'}</p>
                    <p><strong>Job Connection to Environment:</strong> {formData.currentEmployment.jobConnectionToEnvironment || 'Not specified'}</p>
                  </div>
                )}
              </div>

              {/* Educational Background Card - Priority 2 */}
              <div className="tracer-card">
                <h3>Educational Background</h3>
                {isEditing ? (
                  <div className="edit-form">
                    <div className="form-group">
                      <label>Highest Education Attained</label>
                      <select
                        name="educationalBackground.highestEducationAttained"
                        value={formData.educationalBackground.highestEducationAttained}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="PhD/MD Degree">PhD/MD Degree</option>
                        <option value="Master's Degree">Master's Degree</option>
                        <option value="Law Degree">Law Degree</option>
                        <option value="Undergraduate/College Degree">Undergraduate/College Degree</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Kindly provide the course/degree</label>
                      <input
                        type="text"
                        name="educationalBackground.courseDegree"
                        placeholder="Course/Degree"
                        value={formData.educationalBackground.courseDegree}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>

                    <div className="form-group">
                      <label>Highest Education in BukSU</label>
                      <select
                        name="educationalBackground.highestEducationInBukSU"
                        value={formData.educationalBackground.highestEducationInBukSU}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="PhD">PhD</option>
                        <option value="Master's Degree">Master's Degree</option>
                        <option value="Law Degree">Law Degree</option>
                        <option value="Undergraduate/College">Undergraduate/College</option>
                        <option value="Short Course/Diploma Course">Short Course/Diploma Course</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Campus</label>
                      <select
                        name="educationalBackground.campus"
                        value={formData.educationalBackground.campus}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="Main Campus (Malaybalay City)">Main Campus (Malaybalay City)</option>
                        <option value="Satellite/ External Studies Center">Satellite/ External Studies Center</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="info-list">
                    <p><strong>Highest Education Attained:</strong> {formData.educationalBackground.highestEducationAttained || 'Not specified'}</p>
                    <p><strong>Course/Degree:</strong> {formData.educationalBackground.courseDegree || 'Not specified'}</p>
                    <p><strong>Highest Education in BukSU:</strong> {formData.educationalBackground.highestEducationInBukSU || 'Not specified'}</p>
                    <p><strong>Campus:</strong> {formData.educationalBackground.campus || 'Not specified'}</p>
                  </div>
                )}
              </div>

              {/* First Job Information Card - Priority 3 */}
              <div className="tracer-card">
                <h3>First Job Information</h3>
                {isEditing ? (
                  <div className="edit-form">
                    <div className="form-group">
                      <label>Was your first job related to your course?</label>
                      <select
                        name="firstJobInfo.jobRelatedToCourse"
                        value={formData.firstJobInfo.jobRelatedToCourse}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Reasons for Accepting the Job (check all that apply):</label>
                      {['Salaries and benefits', 'Career challenges', 'Related to specific skills', 'Proximity to residence', 'other'].map(option => (
                        <label key={option} className="checkbox-label">
                          <input
                            type="checkbox"
                            checked={formData.firstJobInfo.reasonsForAccepting.includes(option)}
                            onChange={() => handleCheckboxChange('firstJobInfo', 'reasonsForAccepting', option)}
                          />
                          {option}
                        </label>
                      ))}
                      {formData.firstJobInfo.reasonsForAccepting.includes('other') && (
                        <input
                          type="text"
                          name="firstJobInfo.reasonsForAcceptingOther"
                          placeholder="Please specify"
                          value={formData.firstJobInfo.reasonsForAcceptingOther}
                          onChange={handleInputChange}
                          className="form-input"
                        />
                      )}
                    </div>

                    <div className="form-group">
                      <label>How did you find your first job?</label>
                      <select
                        name="firstJobInfo.howFoundJob"
                        value={formData.firstJobInfo.howFoundJob}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="Response to an advertisement">Response to an advertisement</option>
                        <option value="As walk-in applicant">As walk-in applicant</option>
                        <option value="Recommend by someone">Recommend by someone</option>
                        <option value="Information from friends">Information from friends</option>
                        <option value="Arrange by school's job placement officer">Arrange by school's job placement officer</option>
                        <option value="Family business">Family business</option>
                        <option value="Job fair or public employment service officer (PESO)">Job fair or public employment service officer (PESO)</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Time to Land Job</label>
                      <select
                        name="firstJobInfo.timeToLandJob"
                        value={formData.firstJobInfo.timeToLandJob}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="Less than a month">Less than a month</option>
                        <option value="1 to 6 months">1 to 6 months</option>
                        <option value="7 to 11 months">7 to 11 months</option>
                        <option value="1 year to less than 2 years">1 year to less than 2 years</option>
                        <option value="2 years to less than 3 years">2 years to less than 3 years</option>
                        <option value="3 years to less than 4 years">3 years to less than 4 years</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Position Level</label>
                      <input
                        type="text"
                        name="firstJobInfo.positionLevel"
                        placeholder="Position Level"
                        value={formData.firstJobInfo.positionLevel}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>

                    <div className="form-group">
                      <label>Was the curriculum relevant to your first job?</label>
                      <select
                        name="firstJobInfo.curriculumRelevant"
                        value={formData.firstJobInfo.curriculumRelevant}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Which competencies learned in college have been useful? (check all that apply):</label>
                      {['Communication skills', 'Human Relations Skills', 'Entrepreneurial Skills', 'Problem-solving skills', 'critical thinking skills', 'ICT skills', 'others'].map(option => (
                        <label key={option} className="checkbox-label">
                          <input
                            type="checkbox"
                            checked={formData.firstJobInfo.competenciesUseful.includes(option)}
                            onChange={() => handleCheckboxChange('firstJobInfo', 'competenciesUseful', option)}
                          />
                          {option}
                        </label>
                      ))}
                      {formData.firstJobInfo.competenciesUseful.includes('others') && (
                        <input
                          type="text"
                          name="firstJobInfo.competenciesUsefulOther"
                          placeholder="Please specify"
                          value={formData.firstJobInfo.competenciesUsefulOther}
                          onChange={handleInputChange}
                          className="form-input"
                        />
                      )}
                    </div>

                    <div className="form-group">
                      <label>Employment History</label>
                      <select
                        name="firstJobInfo.employmentHistory"
                        value={formData.firstJobInfo.employmentHistory}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="My first company/agency has been my only employer">My first company/agency has been my only employer</option>
                        <option value="I have been self-employed after graduation">I have been self-employed after graduation</option>
                        <option value="I have worked in other company(ies) before landing my current job">I have worked in other company(ies) before landing my current job</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="info-list">
                    <p><strong>Job Related to Course:</strong> {formData.firstJobInfo.jobRelatedToCourse || 'Not specified'}</p>
                    {formData.firstJobInfo.reasonsForAccepting.length > 0 && (
                      <p><strong>Reasons for Accepting:</strong> {formData.firstJobInfo.reasonsForAccepting.join(', ')}</p>
                    )}
                    {formData.firstJobInfo.reasonsForAcceptingOther && (
                      <p><strong>Other Reason:</strong> {formData.firstJobInfo.reasonsForAcceptingOther}</p>
                    )}
                    <p><strong>How Found Job:</strong> {formData.firstJobInfo.howFoundJob || 'Not specified'}</p>
                    <p><strong>Time to Land Job:</strong> {formData.firstJobInfo.timeToLandJob || 'Not specified'}</p>
                    <p><strong>Position Level:</strong> {formData.firstJobInfo.positionLevel || 'Not specified'}</p>
                    <p><strong>Curriculum Relevant:</strong> {formData.firstJobInfo.curriculumRelevant || 'Not specified'}</p>
                    {formData.firstJobInfo.competenciesUseful.length > 0 && (
                      <p><strong>Competencies Useful:</strong> {formData.firstJobInfo.competenciesUseful.join(', ')}</p>
                    )}
                    {formData.firstJobInfo.competenciesUsefulOther && (
                      <p><strong>Other Competency:</strong> {formData.firstJobInfo.competenciesUsefulOther}</p>
                    )}
                    <p><strong>Employment History:</strong> {formData.firstJobInfo.employmentHistory || 'Not specified'}</p>
                  </div>
                )}
              </div>

              {/* Licensure/Eligibility Card - Priority 4 */}
              <div className="tracer-card">
                <h3>Licensure/Eligibility Certification</h3>
                {isEditing ? (
                  <div className="edit-form">
                    <div className="form-group">
                      <label>Eligibilities Granted under Special Laws and CSC Issuances (check all that apply):</label>
                      {['Bar/Board Eligibility (RA 1080)', 'Barangay Health Worker Eligibility (RA 7883)', 'Barangay Nutrition Scholar Eligibility (PD 1569)', 'Barangay Official Eligibility (RA 7160)', 'Electronic Data Processing Specialist Eligibility (CSC Res. 90-083)', 'Foreign School Honor Graduate Eligibility (CSC Res. 1302714)', 'Honor Graduate Eligibility (PD 907)', 'Sanggunian Member Eligibility (RA 10156)', 'Scientific and Technological Specialist Eligibility (PD 997)', 'Skills Eligibility - Category II (CSC MC11, s. 1996, as Amended)', 'Veteran Preference Rating (EO 132/790)', 'Career Service Eligibility - Preference Rating (CSE-PR)', 'Other'].map(option => (
                        <label key={option} className="checkbox-label">
                          <input
                            type="checkbox"
                            checked={formData.licensure.eligibilityType.includes(option)}
                            onChange={() => handleCheckboxChange('licensure', 'eligibilityType', option)}
                          />
                          {option}
                        </label>
                      ))}
                      {formData.licensure.eligibilityType.includes('Other') && (
                        <input
                          type="text"
                          name="licensure.eligibilityTypeOther"
                          placeholder="Please specify"
                          value={formData.licensure.eligibilityTypeOther}
                          onChange={handleInputChange}
                          className="form-input"
                        />
                      )}
                    </div>

                    <div className="form-group">
                      <label>Name of Licensure/Eligibility Certification (e.g. LET, CSC)</label>
                      <input
                        type="text"
                        name="licensure.certificationName"
                        placeholder="Name of Licensure/Eligibility Certification"
                        value={formData.licensure.certificationName}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>

                    <div className="form-group">
                      <label>Month and Year Passed</label>
                      <input
                        type="text"
                        name="licensure.monthYearPassed"
                        placeholder="Month and Year Passed (e.g., January 2020)"
                        value={formData.licensure.monthYearPassed}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>

                    <div className="form-group">
                      <label>Passing Rate</label>
                      <input
                        type="text"
                        name="licensure.passingRate"
                        placeholder="Passing Rate"
                        value={formData.licensure.passingRate}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>

                    <div className="form-group">
                      <label>Other Eligibility</label>
                      <input
                        type="text"
                        name="licensure.otherEligibility"
                        placeholder="Other Eligibility"
                        value={formData.licensure.otherEligibility}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="info-list">
                    <p><strong>Eligibility Type:</strong> {formData.licensure.eligibilityType.length > 0 ? formData.licensure.eligibilityType.join(', ') : 'Not specified'}</p>
                    {formData.licensure.eligibilityTypeOther && <p><strong>Other Eligibility Type:</strong> {formData.licensure.eligibilityTypeOther}</p>}
                    <p><strong>Certification Name:</strong> {formData.licensure.certificationName || 'Not specified'}</p>
                    <p><strong>Month and Year Passed:</strong> {formData.licensure.monthYearPassed || 'Not specified'}</p>
                    <p><strong>Passing Rate:</strong> {formData.licensure.passingRate || 'Not specified'}</p>
                    <p><strong>Other Eligibility:</strong> {formData.licensure.otherEligibility || 'Not specified'}</p>
                  </div>
                )}
              </div>

              {/* Relevant Trainings Card - Priority 5 */}
              <div className="tracer-card">
                <h3>Relevant Trainings</h3>
                {isEditing ? (
                  <div className="edit-form">
                    {formData.trainings.map((training, index) => (
                      <div key={index} className="array-item">
                        <h4>Training {index + 1}</h4>
                        <div className="form-group">
                          <label>Name of Training</label>
                          <input
                            type="text"
                            placeholder="Name of Training"
                            value={training.name || ''}
                            onChange={(e) => handleArrayInputChange('trainings', index, 'name', e.target.value)}
                            className="form-input"
                          />
                        </div>
                        <div className="form-group">
                          <label>Training/Certificate Provider</label>
                          <input
                            type="text"
                            placeholder="Training/Certificate Provider"
                            value={training.provider || ''}
                            onChange={(e) => handleArrayInputChange('trainings', index, 'provider', e.target.value)}
                            className="form-input"
                          />
                        </div>
                        <div className="form-group">
                          <label>Date Earned (mm/dd/yyyy)</label>
                          <input
                            type="text"
                            placeholder="Date Earned (mm/dd/yyyy)"
                            value={training.dateEarned || ''}
                            onChange={(e) => handleArrayInputChange('trainings', index, 'dateEarned', e.target.value)}
                            className="form-input"
                          />
                        </div>
                        {formData.trainings.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeArrayItem('trainings', index)}
                            className="btn-remove"
                          >
                            Remove Training
                          </button>
                        )}
                      </div>
                    ))}
                    {formData.trainings.length < 3 && (
                      <button
                        type="button"
                        onClick={() => addArrayItem('trainings', { name: '', provider: '', dateEarned: '' })}
                        className="btn-add"
                      >
                        Add Training
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="info-list">
                    {formData.trainings && formData.trainings.length > 0 && formData.trainings.some(t => t.name || t.provider || t.dateEarned) ? (
                      formData.trainings.map((training, index) => (
                        <div key={index} className="array-item-display">
                          <h4>Training {index + 1}</h4>
                          <p><strong>Name:</strong> {training.name || 'Not specified'}</p>
                          <p><strong>Provider:</strong> {training.provider || 'Not specified'}</p>
                          <p><strong>Date Earned:</strong> {training.dateEarned || 'Not specified'}</p>
                        </div>
                      ))
                    ) : (
                      <p>No trainings recorded</p>
                    )}
                  </div>
                )}
              </div>

              {/* Licensure/Eligibility Card */}
              <div className="tracer-card">
                <h3>Licensure/Eligibility Certification</h3>
                {isEditing ? (
                  <div className="edit-form">
                    <div className="form-group">
                      <label>Eligibilities Granted under Special Laws and CSC Issuances (check all that apply):</label>
                      {['Bar/Board Eligibility (RA 1080)', 'Barangay Health Worker Eligibility (RA 7883)', 'Barangay Nutrition Scholar Eligibility (PD 1569)', 'Barangay Official Eligibility (RA 7160)', 'Electronic Data Processing Specialist Eligibility (CSC Res. 90-083)', 'Foreign School Honor Graduate Eligibility (CSC Res. 1302714)', 'Honor Graduate Eligibility (PD 907)', 'Sanggunian Member Eligibility (RA 10156)', 'Scientific and Technological Specialist Eligibility (PD 997)', 'Skills Eligibility - Category II (CSC MC11, s. 1996, as Amended)', 'Veteran Preference Rating (EO 132/790)', 'Career Service Eligibility - Preference Rating (CSE-PR)', 'Other'].map(option => (
                        <label key={option} className="checkbox-label">
                          <input
                            type="checkbox"
                            checked={formData.licensure.eligibilityType.includes(option)}
                            onChange={() => handleCheckboxChange('licensure', 'eligibilityType', option)}
                          />
                          {option}
                        </label>
                      ))}
                      {formData.licensure.eligibilityType.includes('Other') && (
                        <input
                          type="text"
                          name="licensure.eligibilityTypeOther"
                          placeholder="Please specify"
                          value={formData.licensure.eligibilityTypeOther}
                          onChange={handleInputChange}
                          className="form-input"
                        />
                      )}
                    </div>

                    <div className="form-group">
                      <label>Name of Licensure/Eligibility Certification (e.g. LET, CSC)</label>
                      <input
                        type="text"
                        name="licensure.certificationName"
                        placeholder="Name of Licensure/Eligibility Certification"
                        value={formData.licensure.certificationName}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>

                    <div className="form-group">
                      <label>Month and Year Passed</label>
                      <input
                        type="text"
                        name="licensure.monthYearPassed"
                        placeholder="Month and Year Passed (e.g., January 2020)"
                        value={formData.licensure.monthYearPassed}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>

                    <div className="form-group">
                      <label>Passing Rate</label>
                      <input
                        type="text"
                        name="licensure.passingRate"
                        placeholder="Passing Rate"
                        value={formData.licensure.passingRate}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>

                    <div className="form-group">
                      <label>Other Eligibility</label>
                      <input
                        type="text"
                        name="licensure.otherEligibility"
                        placeholder="Other Eligibility"
                        value={formData.licensure.otherEligibility}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="info-list">
                    <p><strong>Eligibility Type:</strong> {formData.licensure.eligibilityType.length > 0 ? formData.licensure.eligibilityType.join(', ') : 'Not specified'}</p>
                    {formData.licensure.eligibilityTypeOther && <p><strong>Other Eligibility Type:</strong> {formData.licensure.eligibilityTypeOther}</p>}
                    <p><strong>Certification Name:</strong> {formData.licensure.certificationName || 'Not specified'}</p>
                    <p><strong>Month and Year Passed:</strong> {formData.licensure.monthYearPassed || 'Not specified'}</p>
                    <p><strong>Passing Rate:</strong> {formData.licensure.passingRate || 'Not specified'}</p>
                    <p><strong>Other Eligibility:</strong> {formData.licensure.otherEligibility || 'Not specified'}</p>
                  </div>
                )}
              </div>

              {/* Curriculum Improvement Card - Priority 6 */}
              <div className="tracer-card">
                <h3>Curriculum Improvement</h3>
                {isEditing ? (
                  <div className="edit-form">
                    <div className="form-group">
                      <label>Program Strength (check all that apply):</label>
                      {['Curriculum and Instructional Quality', 'Faculty and Staff Expertise', 'Student Achievement and Outcomes', 'Innovation and Flexibility', 'Research and Development', 'Industry Partnerships and Collaboration', 'Resources and Infrastructure', 'Community Engagement and Outreach', 'Accreditation and Recognition', 'Diversity and Inclusion', 'Sustainability and Growth', 'Student Support Services', 'Student Services', 'Other'].map(option => (
                        <label key={option} className="checkbox-label">
                          <input
                            type="checkbox"
                            checked={formData.curriculumImprovement.programStrength.includes(option)}
                            onChange={() => handleCheckboxChange('curriculumImprovement', 'programStrength', option)}
                          />
                          {option}
                        </label>
                      ))}
                      {formData.curriculumImprovement.programStrength.includes('Other') && (
                        <input
                          type="text"
                          name="curriculumImprovement.programStrengthOther"
                          placeholder="Please specify"
                          value={formData.curriculumImprovement.programStrengthOther}
                          onChange={handleInputChange}
                          className="form-input"
                        />
                      )}
                    </div>

                    <div className="form-group">
                      <label>Overall Experience Rating (1-5):</label>
                      <div className="rating-group">
                        {[1, 2, 3, 4, 5].map(rating => (
                          <label key={rating} className="radio-label">
                            <input
                              type="radio"
                              name="curriculumImprovement.overallExperienceRating"
                              value={String(rating)}
                              checked={String(formData.curriculumImprovement.overallExperienceRating) === String(rating)}
                              onChange={handleInputChange}
                            />
                            {rating}
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="form-group">
                      <label>Suggestions for Improvement</label>
                      <textarea
                        name="curriculumImprovement.suggestionsForImprovement"
                        placeholder="Suggestions for Improvement"
                        value={formData.curriculumImprovement.suggestionsForImprovement}
                        onChange={handleInputChange}
                        className="form-input"
                        rows={4}
                      />
                    </div>

                    <div className="form-group">
                      <label>Which competencies learned in college have been useful in your employment? (check all that apply):</label>
                      {['Communication skills', 'Human Relations skills', 'Entrepreneurial skills', 'Problem-solving skills', 'Critical Thinking skills', 'ICT skills', 'Other'].map(option => (
                        <label key={option} className="checkbox-label">
                          <input
                            type="checkbox"
                            checked={formData.curriculumImprovement.competenciesUsefulInEmployment.includes(option)}
                            onChange={() => handleCheckboxChange('curriculumImprovement', 'competenciesUsefulInEmployment', option)}
                          />
                          {option}
                        </label>
                      ))}
                      {formData.curriculumImprovement.competenciesUsefulInEmployment.includes('Other') && (
                        <input
                          type="text"
                          name="curriculumImprovement.competenciesUsefulInEmploymentOther"
                          placeholder="Please specify"
                          value={formData.curriculumImprovement.competenciesUsefulInEmploymentOther}
                          onChange={handleInputChange}
                          className="form-input"
                        />
                      )}
                    </div>

                    <div className="form-group">
                      <label>Ways to Give Back (check all that apply):</label>
                      {['Through Donations', 'Help boost the positive image of the university through social media posts', 'Through mentoring students or faculty', 'Through active participation in Alumni Related activities and events', 'Through volunteer works like leading or taking part in an event committee, and other service projects', 'By hiring BukSU graduates for Internships or Jobs', 'By sharing my expertise', 'By participating in outreach programs and activities', 'By sponsoring for selected BukSU students in their academic endeavor', 'Other'].map(option => (
                        <label key={option} className="checkbox-label">
                          <input
                            type="checkbox"
                            checked={formData.curriculumImprovement.waysToGiveBack.includes(option)}
                            onChange={() => handleCheckboxChange('curriculumImprovement', 'waysToGiveBack', option)}
                          />
                          {option}
                        </label>
                      ))}
                      {formData.curriculumImprovement.waysToGiveBack.includes('Other') && (
                        <input
                          type="text"
                          name="curriculumImprovement.waysToGiveBackOther"
                          placeholder="Please specify"
                          value={formData.curriculumImprovement.waysToGiveBackOther}
                          onChange={handleInputChange}
                          className="form-input"
                        />
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="info-list">
                    <p><strong>Program Strength:</strong> {formData.curriculumImprovement.programStrength.length > 0 ? formData.curriculumImprovement.programStrength.join(', ') : 'Not specified'}</p>
                    {formData.curriculumImprovement.programStrengthOther && <p><strong>Other Strength:</strong> {formData.curriculumImprovement.programStrengthOther}</p>}
                    <p><strong>Overall Experience Rating:</strong> {formData.curriculumImprovement.overallExperienceRating || 'Not specified'}</p>
                    <p><strong>Suggestions for Improvement:</strong> {formData.curriculumImprovement.suggestionsForImprovement || 'Not specified'}</p>
                    <p><strong>Competencies Useful in Employment:</strong> {formData.curriculumImprovement.competenciesUsefulInEmployment.length > 0 ? formData.curriculumImprovement.competenciesUsefulInEmployment.join(', ') : 'Not specified'}</p>
                    {formData.curriculumImprovement.competenciesUsefulInEmploymentOther && <p><strong>Other Competency:</strong> {formData.curriculumImprovement.competenciesUsefulInEmploymentOther}</p>}
                    <p><strong>Ways to Give Back:</strong> {formData.curriculumImprovement.waysToGiveBack.length > 0 ? formData.curriculumImprovement.waysToGiveBack.join(', ') : 'Not specified'}</p>
                    {formData.curriculumImprovement.waysToGiveBackOther && <p><strong>Other Way:</strong> {formData.curriculumImprovement.waysToGiveBackOther}</p>}
                  </div>
                )}
              </div>

              {/* Voluntary Work Card - Priority 7 */}
              <div className="tracer-card">
                <h3>Voluntary Work</h3>
                {isEditing ? (
                  <div className="edit-form">
                    {formData.voluntaryWork.map((work, index) => (
                      <div key={index} className="array-item">
                        <div className="form-group">
                          <label>Organization Name</label>
                          <input
                            type="text"
                            placeholder="Organization Name"
                            value={work.organizationName || ''}
                            onChange={(e) => handleArrayInputChange('voluntaryWork', index, 'organizationName', e.target.value)}
                            className="form-input"
                          />
                        </div>
                        <div className="form-group">
                          <label>Month and Year Started</label>
                          <input
                            type="text"
                            placeholder="Month and Year Started (e.g., January 2020)"
                            value={work.monthYearStarted || ''}
                            onChange={(e) => handleArrayInputChange('voluntaryWork', index, 'monthYearStarted', e.target.value)}
                            className="form-input"
                          />
                        </div>
                        <div className="form-group">
                          <label>Position/Nature of Involvement</label>
                          <input
                            type="text"
                            placeholder="Position/Nature of Involvement"
                            value={work.positionNatureOfInvolvement || ''}
                            onChange={(e) => handleArrayInputChange('voluntaryWork', index, 'positionNatureOfInvolvement', e.target.value)}
                            className="form-input"
                          />
                        </div>
                        <div className="form-group">
                          <label>Projects Actively Joined</label>
                          <textarea
                            placeholder="Projects Actively Joined"
                            value={work.projectsActivelyJoined || ''}
                            onChange={(e) => handleArrayInputChange('voluntaryWork', index, 'projectsActivelyJoined', e.target.value)}
                            className="form-input"
                            rows={3}
                          />
                        </div>
                        {formData.voluntaryWork.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeArrayItem('voluntaryWork', index)}
                            className="btn-remove"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => addArrayItem('voluntaryWork', { organizationName: '', monthYearStarted: '', positionNatureOfInvolvement: '', projectsActivelyJoined: '' })}
                      className="btn-add"
                    >
                      Add Voluntary Work
                    </button>
                  </div>
                ) : (
                  <div className="info-list">
                    {formData.voluntaryWork && formData.voluntaryWork.length > 0 && formData.voluntaryWork.some(w => w.organizationName || w.monthYearStarted || w.positionNatureOfInvolvement || w.projectsActivelyJoined) ? (
                      formData.voluntaryWork.map((work, index) => (
                        <div key={index} className="array-item-display">
                          <p><strong>Organization Name:</strong> {work.organizationName || 'Not specified'}</p>
                          <p><strong>Month and Year Started:</strong> {work.monthYearStarted || 'Not specified'}</p>
                          <p><strong>Position/Nature of Involvement:</strong> {work.positionNatureOfInvolvement || 'Not specified'}</p>
                          <p><strong>Projects Actively Joined:</strong> {work.projectsActivelyJoined || 'Not specified'}</p>
                        </div>
                      ))
                    ) : (
                      <p>No voluntary work recorded</p>
                    )}
                  </div>
                )}
              </div>

              {/* Law Degree Card - Priority 8 */}
              <div className="tracer-card">
                <h3>Law Degree</h3>
                {isEditing ? (
                  <div className="edit-form">
                    <div className="form-group">
                      <label>Course/Program</label>
                      <select
                        name="lawDegree.courseProgram"
                        value={formData.lawDegree.courseProgram}
                        onChange={handleInputChange}
                        className="form-input"
                      >
                        <option value="">Select</option>
                        <option value="BACHELOR OF LAWS">BACHELOR OF LAWS</option>
                        <option value="JURIS DOCTOR">JURIS DOCTOR</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Year Completed</label>
                      <input
                        type="text"
                        name="lawDegree.yearCompleted"
                        placeholder="Year Completed"
                        value={formData.lawDegree.yearCompleted}
                        onChange={handleInputChange}
                        className="form-input"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="info-list">
                    <p><strong>Course/Program:</strong> {formData.lawDegree.courseProgram || 'Not specified'}</p>
                    <p><strong>Year Completed:</strong> {formData.lawDegree.yearCompleted || 'Not specified'}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default Tracer

