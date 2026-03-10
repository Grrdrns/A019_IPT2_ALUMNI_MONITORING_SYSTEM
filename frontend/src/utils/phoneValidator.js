import { parsePhoneNumber, isValidPhoneNumber, AsYouType } from 'libphonenumber-js'

/**
 * Validates a phone number and returns validation result
 * @param {string} phoneNumber - The phone number to validate
 * @param {string} defaultCountry - Default country code (e.g., 'PH' for Philippines)
 * @returns {object} - Validation result with isValid, formattedNumber, and error message
 */
export const validatePhoneNumber = (phoneNumber, defaultCountry = 'PH') => {
  if (!phoneNumber || !phoneNumber.trim()) {
    return {
      isValid: false,
      formattedNumber: '',
      error: 'Phone number is required'
    }
  }

  try {
    // Check if the phone number is valid
    const isValid = isValidPhoneNumber(phoneNumber, defaultCountry)
    
    if (!isValid) {
      return {
        isValid: false,
        formattedNumber: phoneNumber,
        error: 'Invalid phone number format. Please include country code (e.g., +63 or 09XX)'
      }
    }

    // Parse and format the phone number
    const phoneNumberObj = parsePhoneNumber(phoneNumber, defaultCountry)
    const formattedNumber = phoneNumberObj.formatInternational()

    return {
      isValid: true,
      formattedNumber: formattedNumber,
      nationalNumber: phoneNumberObj.nationalNumber,
      countryCode: phoneNumberObj.country,
      error: null
    }
  } catch (error) {
    return {
      isValid: false,
      formattedNumber: phoneNumber,
      error: 'Invalid phone number format. Please include country code (e.g., +63 or 09XX)'
    }
  }
}

/**
 * Formats phone number as user types (for input field)
 * @param {string} phoneNumber - The phone number being typed
 * @param {string} defaultCountry - Default country code (e.g., 'PH' for Philippines)
 * @returns {string} - Formatted phone number
 */
export const formatPhoneNumberAsYouType = (phoneNumber, defaultCountry = 'PH') => {
  if (!phoneNumber) return ''
  
  try {
    const formatter = new AsYouType(defaultCountry)
    return formatter.input(phoneNumber)
  } catch (error) {
    return phoneNumber
  }
}

/**
 * Simple validation check (returns boolean)
 * @param {string} phoneNumber - The phone number to validate
 * @param {string} defaultCountry - Default country code
 * @returns {boolean} - True if valid, false otherwise
 */
export const isPhoneNumberValid = (phoneNumber, defaultCountry = 'PH') => {
  if (!phoneNumber || !phoneNumber.trim()) return false
  return isValidPhoneNumber(phoneNumber, defaultCountry)
}

