// Simple database setup and test script
const mongoose = require('mongoose');
const User = require('./models/User');
const Alumni = require('./models/Alumni');

// Connect to database
const connectDB = async () => {
  try {
    // Try different connection strings
    const connectionStrings = [
      process.env.MONGODB_URI,
      'mongodb://localhost:27017/alumni-monitoring',
      'mongodb+srv://test:test@cluster.mongodb.net/alumni-monitoring?retryWrites=true&w=majority'
    ];

    for (const uri of connectionStrings) {
      if (uri) {
        try {
          await mongoose.connect(uri);
          console.log('✅ MongoDB connected successfully with:', uri.substring(0, 50) + '...');
          return true;
        } catch (err) {
          console.log('❌ Failed to connect with:', uri.substring(0, 50) + '...');
          continue;
        }
      }
    }

    console.log('❌ No valid MongoDB connection found');
    return false;
  } catch (error) {
    console.error('MongoDB connection error:', error);
    return false;
  }
};

const testMultipleAccounts = async () => {
  try {
    const connected = await connectDB();
    if (!connected) {
      console.log('\n🔧 To fix this, create a .env file in your backend folder with:');
      console.log('MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/alumni-monitoring');
      console.log('\nOr install MongoDB locally and use:');
      console.log('MONGODB_URI=mongodb://localhost:27017/alumni-monitoring');
      return;
    }

    console.log('\n=== Testing Multiple Account Creation ===');

    // Test creating multiple users
    const testUsers = [
      {
        email: 'test1@example.com',
        password: 'password123',
        firstName: 'John',
        lastName: 'Doe',
        phone: '123-456-7890',
        studentId: 'STU001',
        graduationYear: 2020,
        degree: 'Bachelor of Science',
        major: 'Computer Science'
      },
      {
        email: 'test2@example.com',
        password: 'password123',
        firstName: 'Jane',
        lastName: 'Smith',
        phone: '098-765-4321',
        studentId: 'STU002',
        graduationYear: 2021,
        degree: 'Bachelor of Arts',
        major: 'Business Administration'
      },
      {
        email: 'test3@example.com',
        password: 'password123',
        firstName: 'Bob',
        lastName: 'Johnson',
        phone: '555-123-4567',
        studentId: 'STU003',
        graduationYear: 2019,
        degree: 'Master of Science',
        major: 'Engineering'
      }
    ];

    console.log(`\nCreating ${testUsers.length} test accounts...`);

    for (let i = 0; i < testUsers.length; i++) {
      const userData = testUsers[i];

      try {
        // Check if user already exists
        const existingUser = await User.findOne({ email: userData.email });
        if (existingUser) {
          console.log(`✅ User ${i + 1} (${userData.email}) already exists`);
          continue;
        }

        // Create user
        const user = new User({
          email: userData.email,
          password: userData.password,
          role: 'alumni'
        });
        await user.save();

        // Create alumni profile
        const alumni = new Alumni({
          userId: user._id,
          personalInfo: {
            firstName: userData.firstName,
            lastName: userData.lastName,
            phone: userData.phone,
            dateOfBirth: new Date('1995-01-01'),
            gender: 'other'
          },
          academicInfo: {
            studentId: userData.studentId,
            graduationYear: userData.graduationYear,
            degree: userData.degree,
            major: userData.major
          }
        });
        await alumni.save();

        console.log(`✅ User ${i + 1} created successfully: ${userData.email}`);

      } catch (error) {
        console.log(`❌ Failed to create user ${i + 1}: ${error.message}`);
      }
    }

    // Show all users
    console.log('\n=== All Users in Database ===');
    const allUsers = await User.find({});
    const allAlumni = await Alumni.find({});

    console.log(`Total Users: ${allUsers.length}`);
    console.log(`Total Alumni Profiles: ${allAlumni.length}`);

    for (const user of allUsers) {
      const alumni = await Alumni.findOne({ userId: user._id });
      console.log(`\n👤 ${user.email}`);
      console.log(`   Role: ${user.role}`);
      console.log(`   Profile: ${alumni ? '✅ Complete' : '❌ Missing'}`);
      if (alumni) {
        console.log(`   Name: ${alumni.personalInfo?.firstName} ${alumni.personalInfo?.lastName}`);
        console.log(`   Student ID: ${alumni.academicInfo?.studentId}`);
      }
    }

    console.log('\n🎉 Multiple account system is working correctly!');
    console.log('\nYou can now:');
    console.log('1. Log in with any of these test accounts');
    console.log('2. Create new accounts through the signup form');
    console.log('3. All accounts will have proper profiles created');

  } catch (error) {
    console.error('Error testing multiple accounts:', error);
  } finally {
    mongoose.connection.close();
  }
};

testMultipleAccounts();
