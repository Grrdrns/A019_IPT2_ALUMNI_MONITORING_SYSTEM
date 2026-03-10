const mongoose = require('mongoose');
const path = require('path');
// Load environment variables from backend/.env
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const User = require('../models/User');
const connectDB = require('../config/db');
const { sendARUInvitation } = require('../utils/emailService');
const { generatePassword } = require('../utils/passwordGenerator');

// ARU Configuration
const ARU_EMAIL = '2301101144@student.BUKSU.edu.ph';
// Generate temporary password automatically
const ARU_PASSWORD = generatePassword(12);

const seedARU = async () => {
  try {
    console.log('🔧 Connecting to database...');
    await connectDB();
    console.log('✓ Database connected successfully\n');

    // Check if ARU user already exists
    let aruUser = await User.findOne({ email: ARU_EMAIL });
    let isNewUser = false;

    if (aruUser) {
      console.log('⚠️  ARU user already exists. Updating...');

      // Update existing user
      aruUser.password = ARU_PASSWORD; // Will be hashed automatically
      aruUser.role = 'aru';
      aruUser.roles = ['aru'];
      aruUser.isActive = true;
      aruUser.requirePasswordChange = true; // Force password change on next login
      aruUser.firstLoginCompleted = false; // Reset first login flag

      await aruUser.save();
      console.log('✓ ARU user updated successfully\n');
    } else {
      console.log('📝 Creating new ARU user...');
      isNewUser = true;

      // Create new ARU user
      aruUser = new User({
        email: ARU_EMAIL,
        password: ARU_PASSWORD, // Will be hashed automatically
        role: 'aru',
        roles: ['aru'],
        isActive: true,
        requirePasswordChange: true, // Force password change on first login
        firstLoginCompleted: false,
      });

      await aruUser.save();
      console.log('✓ ARU user created successfully\n');
    }

    // Display credentials
    console.log('\n');
    console.log('╔═══════════════════════════════════════════════════════════╗');
    console.log('║          ✅ ARU ACCOUNT CREATED SUCCESSFULLY              ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');
    console.log('\n📋 ARU Account Credentials:');
    console.log('─────────────────────────────────────────────────────────────');
    console.log(`   Email:    ${ARU_EMAIL}`);
    console.log(`   Password: ${ARU_PASSWORD}`);
    console.log(`   Role:     ARU (Alumni Relation Unit)`);
    console.log(`   Status:   ${aruUser.isActive ? '✓ Active' : '✗ Inactive'}`);
    console.log('─────────────────────────────────────────────────────────────');
    console.log('\n✅ Confirmation: ARU account has been created in the database.');
    console.log('✅ Password has been automatically hashed for security.\n');

    // Send invitation email
    console.log('📧 Sending invitation email...');
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const emailResult = await sendARUInvitation(ARU_EMAIL, ARU_PASSWORD, frontendUrl);

    if (emailResult.success) {
      console.log('╔═══════════════════════════════════════════════════════════╗');
      console.log('║        ✅ INVITATION EMAIL SENT SUCCESSFULLY             ║');
      console.log('╚═══════════════════════════════════════════════════════════╝');
      console.log('\n📧 Email Confirmation:');
      console.log('─────────────────────────────────────────────────────────────');
      console.log(`   ✓ Email sent successfully to: ${ARU_EMAIL}`);
      console.log(`   ✓ Email Message ID: ${emailResult.messageId}`);
      console.log(`   ✓ Login URL: ${frontendUrl}/login`);
      console.log('─────────────────────────────────────────────────────────────');
      console.log('\n✅ Confirmation: ARU credentials have been sent via email.');
      console.log('   The ARU administrator can now log in with the provided credentials.\n');
    } else {
      console.error('\n╔═══════════════════════════════════════════════════════════╗');
      console.error('║           ⚠️  EMAIL SENDING FAILED                        ║');
      console.error('╚═══════════════════════════════════════════════════════════╝');
      console.error(`\n✗ Error: ${emailResult.error}`);
      console.log('\n⚠️  User created but email failed. Credentials are shown above.');
      console.log('   You can manually send the credentials to the ARU.\n');
    }

    await mongoose.connection.close();
    console.log('✓ Database connection closed');
    console.log('\n✨ ARU setup completed!\n');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error seeding ARU user:', error);

    if (error.code === 11000) {
      console.error('   Duplicate email address detected.');
    }

    await mongoose.connection.close();
    process.exit(1);
  }
};

// Run the seed function
seedARU();

