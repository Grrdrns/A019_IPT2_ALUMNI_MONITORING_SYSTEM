/**
 * Address Parser Utility
 * Parses Google Places API results into structured address components
 */

/**
 * Get address component from Google Places API result
 * @param {google.maps.places.PlaceResult} place - Google Places API result
 * @param {string} componentType - Address component type (e.g., 'street_number', 'route', 'locality')
 * @returns {string} - The address component value
 */
const getAddressComponent = (place, componentType) => {
  if (!place.address_components) {
    return '';
  }

  const component = place.address_components.find(
    (comp) => comp.types.includes(componentType)
  );

  return component ? component.long_name : '';
};

/**
 * Parse Google Places API result into structured address object
 * @param {google.maps.places.PlaceResult} place - Google Places API result
 * @returns {Object} - Parsed address object with street, city, state, country, zipCode
 */
export const parseAddress = (place) => {
  if (!place || !place.address_components) {
    return {
      street: '',
      city: '',
      state: '',
      country: '',
      zipCode: ''
    };
  }

  // Extract address components
  const streetNumber = getAddressComponent(place, 'street_number');
  const route = getAddressComponent(place, 'route');
  const street = [streetNumber, route].filter(Boolean).join(' ').trim();

  // For Philippines: use locality or administrative_area_level_2 for city
  // For other countries: use locality or administrative_area_level_2
  const city =
    getAddressComponent(place, 'locality') ||
    getAddressComponent(place, 'administrative_area_level_2') ||
    getAddressComponent(place, 'sublocality') ||
    getAddressComponent(place, 'sublocality_level_1') ||
    '';

  // For Philippines: administrative_area_level_1 is the province
  // For other countries: it's the state/province
  const state = getAddressComponent(place, 'administrative_area_level_1') || '';

  // Country
  const country = getAddressComponent(place, 'country') || '';

  // Postal code
  const zipCode = getAddressComponent(place, 'postal_code') || '';

  return {
    street: street || place.formatted_address?.split(',')[0] || '',
    city,
    state,
    country,
    zipCode
  };
};

/**
 * Format full address string from address object
 * @param {Object} address - Address object with street, city, state, country, zipCode
 * @returns {string} - Formatted address string
 */
export const formatAddressString = (address) => {
  if (!address) {
    return '';
  }

  const parts = [
    address.street,
    address.city,
    address.state,
    address.zipCode,
    address.country
  ].filter(Boolean);

  return parts.join(', ');
};

/**
 * Check if address is in Philippines
 * @param {google.maps.places.PlaceResult} place - Google Places API result
 * @returns {boolean} - True if address is in Philippines
 */
export const isPhilippinesAddress = (place) => {
  const country = getAddressComponent(place, 'country');
  return country === 'Philippines' || country === 'PH';
};

/**
 * Get formatted address from place result
 * @param {google.maps.places.PlaceResult} place - Google Places API result
 * @returns {string} - Formatted address string
 */
export const getFormattedAddress = (place) => {
  return place?.formatted_address || '';
};

