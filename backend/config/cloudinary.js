const cloudinary = require('cloudinary').v2;
const path = require('path');

// Load environment variables - ensure we're loading from backend/.env
// Try multiple paths to ensure we find the .env file
const envPath = path.join(__dirname, '..', '.env');
require('dotenv').config({ path: envPath });

// Also try loading from process.cwd() if the above doesn't work
if (!process.env.CLOUDINARY_CLOUD_NAME) {
  require('dotenv').config({ path: path.join(process.cwd(), 'backend', '.env') });
}

/**
 * Cloudinary Configuration
 * 
 * Required environment variables in backend/.env:
 * - CLOUDINARY_CLOUD_NAME: Your Cloudinary cloud name (from Cloudinary Dashboard)
 * - CLOUDINARY_API_KEY: Your Cloudinary API key (from Cloudinary Dashboard)
 * - CLOUDINARY_API_SECRET: Your Cloudinary API secret (from Cloudinary Dashboard)
 * 
 * To get these credentials:
 * 1. Sign up for a free account at https://cloudinary.com
 * 2. Go to Dashboard
 * 3. Copy the Cloud Name, API Key, and API Secret
 * 4. Add them to your backend/.env file
 */

// Validate Cloudinary configuration
const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;

if (!cloudName || !apiKey || !apiSecret) {
  console.warn('⚠️  WARNING: Cloudinary credentials are missing!');
  console.warn('   Profile image uploads will fail.');
  console.warn('   Please add the following to your backend/.env file:');
  console.warn('   CLOUDINARY_CLOUD_NAME=your_cloud_name');
  console.warn('   CLOUDINARY_API_KEY=your_api_key');
  console.warn('   CLOUDINARY_API_SECRET=your_api_secret');
  console.warn('   Get these from: https://cloudinary.com/users/register/free');
  console.warn(`   Current env path: ${envPath}`);
  console.warn(`   Current working directory: ${process.cwd()}`);
} else {
  console.log('✅ Cloudinary credentials found:');
  console.log(`   Cloud Name: ${cloudName}`);
  console.log(`   API Key: ${apiKey ? `${apiKey.substring(0, 6)}...` : 'NOT SET'}`);
  console.log(`   API Secret: ${apiSecret ? `${apiSecret.substring(0, 6)}...` : 'NOT SET'}`);
}

// Configure Cloudinary with credentials from environment variables
cloudinary.config({
  cloud_name: cloudName,
  api_key: apiKey,
  api_secret: apiSecret,
});

// Test configuration (only in development)
if (process.env.NODE_ENV === 'development' && cloudName && apiKey && apiSecret) {
  cloudinary.api.ping((error, result) => {
    if (error) {
      console.error('❌ Cloudinary configuration test failed:', error.message);
      console.error('   Please check your Cloudinary credentials in backend/.env');
    } else {
      console.log('✅ Cloudinary configured successfully');
    }
  });
}

module.exports = cloudinary;

