const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();

// middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// in-memory storage for testing
let users = [];
let alumni = [];

// generate jwt token
const generateToken = (id) => {
  return jwt.sign({ id }, 'test_secret', {
    expiresIn: '7d',
  });
};

// register new alumni
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, firstName, lastName, phone, dateOfBirth, gender, studentId, graduationYear, degree, major } = req.body;

    // check if user already exists
    const existingUser = users.find(u => u.email === email);
    if (existingUser) {
      return res.status(400).json({ message: 'user already exists' });
    }

    // hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // create user
    const user = {
      id: Date.now().toString(),
      email,
      password: hashedPassword,
      role: 'alumni',
      createdAt: new Date(),
    };
    users.push(user);

    // create alumni profile
    const alumniProfile = {
      id: Date.now().toString() + '_alumni',
      userId: user.id,
      personalInfo: {
        firstName,
        lastName,
        phone,
        dateOfBirth,
        gender,
      },
      academicInfo: {
        studentId,
        graduationYear,
        degree,
        major,
      },
      createdAt: new Date(),
    };
    alumni.push(alumniProfile);

    // generate token
    const token = generateToken(user.id);

    console.log('✅ user registered successfully:', {
      email: user.email,
      firstName,
      lastName,
      studentId
    });

    res.status(201).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      alumni: {
        id: alumniProfile.id,
        personalInfo: alumniProfile.personalInfo,
      },
    });
  } catch (error) {
    console.error('registration error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // find user
    const user = users.find(u => u.email === email);
    if (!user) {
      return res.status(400).json({ message: 'invalid credentials' });
    }

    // check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'invalid credentials' });
    }

    // generate token
    const token = generateToken(user.id);

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('login error:', error);
    res.status(500).json({ message: 'server error' });
  }
});

// get all users (for testing)
app.get('/api/test/users', (req, res) => {
  res.json({ users, alumni });
});

const PORT = 5000;

app.listen(PORT, () => {
  console.log(`✅ test server running on port ${PORT}`);
  console.log('📝 this is a test server with in-memory storage');
  console.log('🔗 you can now test your signup form!');
});
