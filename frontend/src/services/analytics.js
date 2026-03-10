// Google Analytics 4 Service
class AnalyticsService {
  constructor() {
    this.measurementId = import.meta.env.VITE_GOOGLE_ANALYTICS_ID;
    this.isInitialized = false;
  }

  // Initialize Google Analytics
  init() {
    // Skip initialization if no Measurement ID
    if (!this.measurementId) {
      console.warn('Google Analytics ID is not set. Please add VITE_GOOGLE_ANALYTICS_ID to your .env file');
      return;
    }

    // Skip if already initialized
    if (this.isInitialized) {
      return;
    }

    // Load gtag script dynamically
    const script1 = document.createElement('script');
    script1.async = true;
    script1.src = `https://www.googletagmanager.com/gtag/js?id=${this.measurementId}`;
    document.head.appendChild(script1);

    // Initialize gtag
    window.dataLayer = window.dataLayer || [];
    function gtag() {
      window.dataLayer.push(arguments);
    }
    window.gtag = gtag;
    gtag('js', new Date());
    gtag('config', this.measurementId, {
      send_page_view: false // We'll handle page views manually for better control
    });

    this.isInitialized = true;
    console.log('Google Analytics initialized with ID:', this.measurementId);
  }

  // Track page view
  trackPageView(path, title) {
    if (!this.isInitialized || !window.gtag) {
      return;
    }

    window.gtag('config', this.measurementId, {
      page_path: path,
      page_title: title
    });

    // Also send as event for better tracking
    window.gtag('event', 'page_view', {
      page_path: path,
      page_title: title
    });
  }

  // Track custom events
  trackEvent(eventName, eventParams = {}) {
    if (!this.isInitialized || !window.gtag) {
      return;
    }

    window.gtag('event', eventName, eventParams);
  }

  // Track user login
  trackLogin(method = 'email') {
    this.trackEvent('login', {
      method: method
    });
  }

  // Track user signup
  trackSignup(method = 'email') {
    this.trackEvent('sign_up', {
      method: method
    });
  }

  // Track document request
  trackDocumentRequest(documentType, documentName) {
    this.trackEvent('request_document', {
      document_type: documentType,
      document_name: documentName
    });
  }

  // Track profile update
  trackProfileUpdate(section) {
    this.trackEvent('update_profile', {
      section: section
    });
  }

  // Track profile completion
  trackProfileCompletion(completionPercentage) {
    this.trackEvent('complete_profile', {
      completion_percentage: completionPercentage
    });
  }

  // Set user role
  setUserRole(role) {
    if (!this.isInitialized || !window.gtag) return;
    
    window.gtag('set', 'user_properties', {
      user_role: role
    });
  }

  // Set user ID
  setUserId(userId) {
    if (!this.isInitialized || !window.gtag) return;
    
    window.gtag('set', { user_id: userId });
  }

  // Track error
  trackError(errorMessage, errorLocation) {
    this.trackEvent('exception', {
      description: errorMessage,
      fatal: false,
      error_location: errorLocation
    });
  }
}

// Create singleton instance
const analytics = new AnalyticsService();

export default analytics;

