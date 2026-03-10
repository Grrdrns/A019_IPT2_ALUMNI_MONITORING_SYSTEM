/**
 * Nominatim Address Parser Utility
 * Parses OpenStreetMap Nominatim API results into structured address components
 */

//forOpenStreetMap 
/**
 * Parse Nominatim API result into structured address object
 * @param {Object} result - Nominatim API result object
 * @returns {Object} - Parsed address object with street, city, state, country, zipCode
 */
export const parseNominatimAddress = (result) => {
  if (!result || !result.address) {
    return {
      street: '',
      city: '',
      state: '',
      country: '',
      zipCode: ''
    };
  }

  const addr = result.address;

  // Extract street address
  // Nominatim provides: house_number, road, house, building, etc.
  const streetParts = [
    addr.house_number,
    addr.road || addr.street || addr.pedestrian || addr.path
  ].filter(Boolean);
  const street = streetParts.join(' ').trim() || addr.house || addr.building || '';

  // Extract city
  // For Philippines: use city, town, municipality, or village
  // For other countries: use city, town, or village
  const city =
    addr.city ||
    addr.town ||
    addr.municipality ||
    addr.village ||
    addr.suburb ||
    addr.county ||
    '';

  // Extract state/province
  // For Philippines: use state (province)
  // For other countries: use state or region
  const state = addr.state || addr.region || addr.province || '';

  // Extract country
  const country = addr.country || '';

  // Extract postal code
  const zipCode = addr.postcode || addr.postal_code || '';

  return {
    street: street || result.display_name?.split(',')[0] || '',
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
 * @param {Object} result - Nominatim API result object
 * @returns {boolean} - True if address is in Philippines
 */
export const isPhilippinesAddress = (result) => {
  const country = result.address?.country;
  return country === 'Philippines' || country === 'PH';
};

