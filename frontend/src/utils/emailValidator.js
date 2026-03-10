import validator from 'validator'

/**
 * Validates an email address and returns validation result
 * @param {string} email - The email address to validate
 * @param {object} options - Validation options
 * @returns {object} - Validation result with isValid, error message, and suggestions
 */
export const validateEmail = (email, options = {}) => {
  const defaultOptions = {
    allow_display_name: false,
    require_display_name: false,
    allow_utf8_local_part: true,
    require_tld: true,
    allow_ip_domain: false,
    domain_specific_validation: true,
    ...options
  }

  if (!email || !email.trim()) {
    return {
      isValid: false,
      error: 'Email is required',
      suggestions: []
    }
  }

  const trimmedEmail = email.trim()

  // Check if email format is valid
  const isValid = validator.isEmail(trimmedEmail, defaultOptions)

  if (!isValid) {
    return {
      isValid: false,
      error: 'Invalid email format. Please enter a valid email address (e.g., example@domain.com)',
      suggestions: []
    }
  }

  // Additional checks
  const isLowercase = trimmedEmail === trimmedEmail.toLowerCase()
  const hasValidLength = trimmedEmail.length <= 254 // RFC 5321 limit

  if (!hasValidLength) {
    return {
      isValid: false,
      error: 'Email address is too long. Maximum length is 254 characters.',
      suggestions: []
    }
  }

  // Normalize email to lowercase (recommended best practice)
  const normalizedEmail = trimmedEmail.toLowerCase()

  return {
    isValid: true,
    normalizedEmail: normalizedEmail,
    error: null,
    suggestions: []
  }
}

/**
 * Simple validation check (returns boolean)
 * @param {string} email - The email address to validate
 * @param {object} options - Validation options
 * @returns {boolean} - True if valid, false otherwise
 */
export const isEmailValid = (email, options = {}) => {
  if (!email || !email.trim()) return false
  return validator.isEmail(email.trim(), {
    allow_display_name: false,
    require_display_name: false,
    allow_utf8_local_part: true,
    require_tld: true,
    allow_ip_domain: false,
    domain_specific_validation: true,
    ...options
  })
}

/**
 * Normalizes email address to lowercase
 * @param {string} email - The email address to normalize
 * @returns {string} - Normalized email address
 */
export const normalizeEmail = (email) => {
  if (!email) return ''
  return email.trim().toLowerCase()
}

/**
 * Validates email domain format
 * @param {string} email - The email address to check
 * @returns {boolean} - True if domain format is valid
 */
export const isValidEmailDomain = (email) => {
  if (!email) return false
  const parts = email.split('@')
  if (parts.length !== 2) return false
  return validator.isFQDN(parts[1], { require_tld: true })
}

