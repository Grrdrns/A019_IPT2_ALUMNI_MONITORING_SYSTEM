const axios = require('axios');

// test data for registration
const testUser = {
  email: 'test@example.com',
  password: 'testpassword123',
  firstName: 'John',
  lastName: 'Doe',
  phone: '1234567890',
  dateOfBirth: '1995-01-01',
  gender: 'male',
  studentId: 'STU001',
  graduationYear: 2020,
  degree: 'Bachelor of Science',
  major: 'Computer Science'
};

async function testRegistration() {
  try {
    console.log('testing registration endpoint...');
    console.log('sending data:', testUser);
    
    const response = await axios.post('http://localhost:5000/api/auth/register', testUser);
    
    console.log('✅ registration successful!');
    console.log('response:', response.data);
    
  } catch (error) {
    console.error('❌ registration failed:');
    if (error.response) {
      console.error('status:', error.response.status);
      console.error('data:', error.response.data);
    } else {
      console.error('error:', error.message);
    }
  }
}

// run test
testRegistration();
