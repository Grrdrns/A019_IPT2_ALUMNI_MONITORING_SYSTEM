import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import analytics from '../services/analytics'

const PageViewTracker = () => {
  const location = useLocation()

  useEffect(() => {
    // Track page view on route change
    const path = location.pathname + location.search
    const title = document.title || 'BUKSU Alumni Monitoring System'

    analytics.trackPageView(path, title)
  }, [location])

  return null
}

export default PageViewTracker

