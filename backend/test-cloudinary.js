// Test Cloudinary configuration
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const cloudinary = require('./config/cloudinary');

console.log('\n=== Cloudinary Configuration Test ===\n');

// Check environment variables (trim whitespace)
const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

console.log('Environment Variables:');
console.log(`  CLOUDINARY_CLOUD_NAME: ${cloudName || 'NOT SET'}`);
console.log(`  CLOUDINARY_API_KEY: ${apiKey ? `${apiKey.substring(0, 6)}...` : 'NOT SET'}`);
console.log(`  CLOUDINARY_API_SECRET: ${apiSecret ? `${apiSecret.substring(0, 6)}...` : 'NOT SET'}\n`);

if (!cloudName || !apiKey || !apiSecret) {
  console.error('❌ ERROR: Missing Cloudinary credentials in .env file!');
  process.exit(1);
}

// Test Cloudinary connection
console.log('Testing Cloudinary connection...');
cloudinary.api.ping((error, result) => {
  if (error) {
    console.error('❌ Cloudinary connection test FAILED:');
    console.error(`   Error: ${error.message}`);
    console.error(`   HTTP Status: ${error.http_code || 'N/A'}`);
    if (error.http_code === 401) {
      if (error.message.includes('cloud_name mismatch')) {
        console.error('\n   💡 TIP: The cloud name does not match the API key/secret.');
        console.error('   Common mistake: Using the "Key Name" (like "AMS") instead of the actual cloud name.');
        console.error('   - The cloud name is shown in the dashboard URL or at the top');
        console.error('   - It looks like: dnzxb3w4n (alphanumeric, lowercase)');
        console.error('   - "AMS" is just a key name/label, NOT the cloud name');
        console.error('   - Update CLOUDINARY_CLOUD_NAME in your .env file to the actual cloud name');
      } else if (error.message.includes('Invalid API Key')) {
        console.error('\n   💡 TIP: Your API Key or API Secret may be incorrect.');
        console.error('   Please verify your credentials in the Cloudinary Dashboard.');
      } else if (error.message.includes('Invalid cloud_name')) {
        console.error('\n   💡 TIP: Your Cloud Name may be incorrect.');
        console.error('   Please verify your cloud name in the Cloudinary Dashboard.');
        console.error('   It should be in the format: dnzxb3w4n (not "AMS")');
      }
    }
    process.exit(1);
  } else {
    console.log('✅ Cloudinary connection test PASSED!');
    console.log(`   Status: ${result.status}`);
    console.log(`   Connected to cloud: ${cloudName}`);
    console.log('\n✅ Cloudinary is properly configured and ready to use!');
    console.log('   You can now upload profile images!');
    process.exit(0);
  }
});

