import { useEffect, useRef, useState, useCallback } from 'react';
import { parseNominatimAddress } from '../utils/nominatimParser';
import './AddressAutocomplete.css';

/**
 * AddressAutocomplete Component
 * Provides address autocomplete using OpenStreetMap Nominatim API (FREE, no API key required)
 */
const AddressAutocomplete = ({ value, onChange, placeholder = 'Enter address', className = '', disabled = false }) => {
  const inputRef = useRef(null);
  const [inputValue, setInputValue] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const debounceTimerRef = useRef(null);
  const wrapperRef = useRef(null);

  // Update input value when value prop changes
  useEffect(() => {
    if (value !== undefined) {
      // If value is an object (address object), format it
      if (typeof value === 'object' && value !== null) {
        const formatted = [value.street, value.city, value.state, value.zipCode, value.country]
          .filter(Boolean)
          .join(', ');
        setInputValue(formatted || '');
      } else if (typeof value === 'string') {
        setInputValue(value);
      }
    }
  }, [value]);

  // Debounced search function
  const searchAddresses = useCallback(async (query) => {
    if (!query || query.length < 3) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    setIsLoading(true);

    try {
      // Use Nominatim API (FREE, no API key required)
      // Include Philippines and US in country codes for better results
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&addressdetails=1&countrycodes=ph,us&accept-language=en`,
        {
          headers: {
            'User-Agent': 'BUKSU-Alumni-Monitoring-System/1.0' // Required by Nominatim usage policy
          }
        }
      );

      if (!response.ok) {
        throw new Error('Failed to fetch addresses');
      }

      const data = await response.json();
      setSuggestions(data);
      setShowSuggestions(data.length > 0);
      setSelectedIndex(-1);
    } catch (error) {
      console.error('Error searching addresses:', error);
      setSuggestions([]);
      setShowSuggestions(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Handle input changes with debouncing
  const handleInputChange = (e) => {
    const newValue = e.target.value;
    setInputValue(newValue);
    setShowSuggestions(false);
    setSelectedIndex(-1);

    // Clear previous timer
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // If input is cleared, clear address
    if (newValue === '') {
      setSuggestions([]);
      if (onChange) {
        onChange({
          street: '',
          city: '',
          state: '',
          country: '',
          zipCode: ''
        });
      }
      return;
    }

    // Debounce API call (wait 300ms after user stops typing)
    debounceTimerRef.current = setTimeout(() => {
      searchAddresses(newValue);
    }, 300);
  };

  // Handle address selection
  const handleSelectAddress = (result) => {
    const addressData = parseNominatimAddress(result);
    setInputValue(result.display_name || '');
    setSuggestions([]);
    setShowSuggestions(false);
    setSelectedIndex(-1);

    if (onChange) {
      onChange(addressData);
    }
  };

  // Handle keyboard navigation
  const handleKeyDown = (e) => {
    if (!showSuggestions || suggestions.length === 0) {
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : prev));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
          handleSelectAddress(suggestions[selectedIndex]);
        }
        break;
      case 'Escape':
        setShowSuggestions(false);
        setSelectedIndex(-1);
        break;
      default:
        break;
    }
  };

  // Handle input blur (close suggestions after a delay to allow clicking)
  const handleBlur = () => {
    setTimeout(() => {
      setShowSuggestions(false);
    }, 200);
  };

  // Handle input focus (show suggestions if there are any)
  const handleFocus = () => {
    if (suggestions.length > 0 && inputValue.length >= 3) {
      setShowSuggestions(true);
    }
  };

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  return (
    <div ref={wrapperRef} className={`address-autocomplete-wrapper ${className}`}>
      <input
        ref={inputRef}
        type="text"
        value={inputValue}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        onFocus={handleFocus}
        placeholder={placeholder}
        className="address-autocomplete-input"
        disabled={disabled}
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={showSuggestions}
        aria-haspopup="listbox"
      />
      {isLoading && (
        <div className="address-autocomplete-loading">
          <small>Searching addresses...</small>
        </div>
      )}
      {showSuggestions && suggestions.length > 0 && (
        <ul className="address-autocomplete-suggestions" role="listbox">
          {suggestions.map((result, index) => (
            <li
              key={result.place_id}
              className={`address-suggestion-item ${index === selectedIndex ? 'selected' : ''}`}
              onClick={() => handleSelectAddress(result)}
              onMouseEnter={() => setSelectedIndex(index)}
              role="option"
              aria-selected={index === selectedIndex}
            >
              <div className="address-suggestion-text">{result.display_name}</div>
              {result.address && (
                <div className="address-suggestion-details">
                  {result.address.city && <span>{result.address.city}</span>}
                  {result.address.state && <span>{result.address.state}</span>}
                  {result.address.country && <span>{result.address.country}</span>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="address-autocomplete-attribution">
        <small>
          Address data from <a href="https://www.openstreetmap.org/" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>
        </small>
      </div>
    </div>
  );
};

export default AddressAutocomplete;
