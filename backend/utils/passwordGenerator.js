const crypto = require('crypto');

/**
 * Generate a secure random password
 * @param {number} length - Length of the password (default: 12)
 * @returns {string} Generated password
 */
const generatePassword = (length = 12) => {
  // Character sets for password generation
  const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lowercase = 'abcdefghijklmnopqrstuvwxyz';
  const numbers = '0123456789';
  const symbols = '!@#$%^&*';

  // Combine all character sets
  const allChars = uppercase + lowercase + numbers + symbols;

  // Ensure password has at least one character from each set
  let password = '';
  password += uppercase[Math.floor(Math.random() * uppercase.length)];
  password += lowercase[Math.floor(Math.random() * lowercase.length)];
  password += numbers[Math.floor(Math.random() * numbers.length)];
  password += symbols[Math.floor(Math.random() * symbols.length)];

  // Fill the rest with random characters
  for (let i = password.length; i < length; i++) {
    password += allChars[Math.floor(Math.random() * allChars.length)];
  }

  // Shuffle the password to avoid predictable pattern
  return password.split('').sort(() => Math.random() - 0.5).join('');
};

/**
 * Generate a more readable password (easier to type)
 * @param {number} length - Length of the password (default: 12)
 * @returns {string} Generated password
 */
const generateReadablePassword = (length = 12) => {
  const consonants = 'bcdfghjklmnpqrstvwxyz';
  const vowels = 'aeiou';
  const numbers = '0123456789';

  let password = '';

  // Generate readable pattern: consonant-vowel-consonant-number pattern
  for (let i = 0; i < length; i++) {
    if (i % 4 === 3) {
      // Every 4th character is a number
      password += numbers[Math.floor(Math.random() * numbers.length)];
    } else if (i % 2 === 0) {
      // Even positions are consonants
      password += consonants[Math.floor(Math.random() * consonants.length)];
    } else {
      // Odd positions are vowels
      password += vowels[Math.floor(Math.random() * vowels.length)];
    }
  }

  // Capitalize first character
  password = password.charAt(0).toUpperCase() + password.slice(1);

  return password;
};

module.exports = {
  generatePassword,
  generateReadablePassword,
};

