const mongoose = require('mongoose');
const path = require('path');
const Course = require('../models/Course');
const connectDB = require('../config/db');
// Load environment variables from backend/.env
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const courses = [
  // College of Arts and Sciences - Undergraduate
  {
    courseName: 'Bachelor of Arts in Economics',
    collegeName: 'College of Arts and Sciences',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Arts in English Language',
    collegeName: 'College of Arts and Sciences',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Arts in Philosophy Pre-Law',
    collegeName: 'College of Arts and Sciences',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Arts in Philosophy Teaching Track',
    collegeName: 'College of Arts and Sciences',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Arts in Sociology',
    collegeName: 'College of Arts and Sciences',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Science in Biology Major in Biotechnology',
    collegeName: 'College of Arts and Sciences',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Science in Community Development',
    collegeName: 'College of Arts and Sciences',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Science in Development Communication',
    collegeName: 'College of Arts and Sciences',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Science in Environmental Science major in Environmental Heritage Studies',
    collegeName: 'College of Arts and Sciences',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Science in Mathematics',
    collegeName: 'College of Arts and Sciences',
    level: 'Undergraduate'
  },
  // College of Arts and Sciences - Postgraduate
  {
    courseName: 'Doctor of Philosophy in English Language',
    collegeName: 'College of Arts and Sciences',
    level: 'Postgraduate'
  },
  {
    courseName: 'Master of Arts in English Language',
    collegeName: 'College of Arts and Sciences',
    level: 'Postgraduate'
  },
  {
    courseName: 'Master of Arts in Guidance and Counseling',
    collegeName: 'College of Arts and Sciences',
    level: 'Postgraduate'
  },
  {
    courseName: 'Master of Arts in Sociology',
    collegeName: 'College of Arts and Sciences',
    level: 'Postgraduate'
  },
  // College of Business - Undergraduate
  {
    courseName: 'Bachelor of Science in Accountancy',
    collegeName: 'College of Business',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Science in Business Administration major in Financial Management',
    collegeName: 'College of Business',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Science in Hospitality Management',
    collegeName: 'College of Business',
    level: 'Undergraduate'
  },
  // College of Business - Postgraduate
  {
    courseName: 'Master of Business Administration',
    collegeName: 'College of Business',
    level: 'Postgraduate'
  },
  // College of Education - Undergraduate
  {
    courseName: 'Bachelor of Early Childhood Education',
    collegeName: 'College of Education',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Elementary Education',
    collegeName: 'College of Education',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Physical Education',
    collegeName: 'College of Education',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Secondary Education Major in English',
    collegeName: 'College of Education',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Secondary Education Major in Filipino',
    collegeName: 'College of Education',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Secondary Education Major in Mathematics',
    collegeName: 'College of Education',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Secondary Education Major in Science',
    collegeName: 'College of Education',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Secondary Education Major in Social Studies',
    collegeName: 'College of Education',
    level: 'Undergraduate'
  },
  // College of Education - Postgraduate
  {
    courseName: 'Doctor of Philosophy in Education Major in Instructional Systems Design',
    collegeName: 'College of Education',
    level: 'Postgraduate'
  },
  {
    courseName: 'Doctor of Philosophy in Educational Administration',
    collegeName: 'College of Education',
    level: 'Postgraduate'
  },
  {
    courseName: 'Doctor of Philosophy in Science Education Major in Biology',
    collegeName: 'College of Education',
    level: 'Postgraduate'
  },
  {
    courseName: 'Doctor of Philosophy in Science Education Major in Mathematics',
    collegeName: 'College of Education',
    level: 'Postgraduate'
  },
  {
    courseName: 'Master of Arts in Education Major in Educational Administration',
    collegeName: 'College of Education',
    level: 'Postgraduate'
  },
  {
    courseName: 'Master of Arts in Education Major in English Language Teaching',
    collegeName: 'College of Education',
    level: 'Postgraduate'
  },
  {
    courseName: 'Master of Arts in Education Major in General Science',
    collegeName: 'College of Education',
    level: 'Postgraduate'
  },
  {
    courseName: 'Master of Arts in Education Major in Mathematics Education',
    collegeName: 'College of Education',
    level: 'Postgraduate'
  },
  // College of Nursing - Undergraduate
  {
    courseName: 'Bachelor of Science in Nursing',
    collegeName: 'College of Nursing',
    level: 'Undergraduate'
  },
  // College of Law - Undergraduate
  {
    courseName: 'Juris Doctor',
    collegeName: 'College of Law',
    level: 'Undergraduate'
  },
  // College of Technologies - Undergraduate
  {
    courseName: 'Bachelor of Science in Automotive Technology',
    collegeName: 'College of Technologies',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Science in Electronics Technology',
    collegeName: 'College of Technologies',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Science in Entertainment and Multimedia Computing Major in Digital Animation Technology',
    collegeName: 'College of Technologies',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Science in Food Technology',
    collegeName: 'College of Technologies',
    level: 'Undergraduate'
  },
  {
    courseName: 'Bachelor of Science in Information Technology',
    collegeName: 'College of Technologies',
    level: 'Undergraduate'
  },
  // College of Public Administration and Governance - Undergraduate
  {
    courseName: 'Bachelor of Public Administration',
    collegeName: 'College of Public Administration and Governance',
    level: 'Undergraduate'
  },
  // College of Public Administration and Governance - Postgraduate
  {
    courseName: 'Doctor of Public Administration',
    collegeName: 'College of Public Administration and Governance',
    level: 'Postgraduate'
  },
  {
    courseName: 'Master of Public Administration',
    collegeName: 'College of Public Administration and Governance',
    level: 'Postgraduate'
  },
];

const seedCourses = async () => {
  try {
    console.log('🔧 Connecting to database...');
    await connectDB();
    console.log('✓ Database connected successfully\n');

    // Insert courses
    let created = 0;
    let skipped = 0;

    console.log('📝 Seeding courses...\n');

    for (const courseData of courses) {
      try {
        const existingCourse = await Course.findOne({
          courseName: courseData.courseName,
          collegeName: courseData.collegeName
        });

        if (existingCourse) {
          console.log(`✓ Course already exists: ${courseData.courseName} - ${courseData.collegeName}`);
          skipped++;
        } else {
          const course = new Course(courseData);
          await course.save();
          console.log(`✓ Created course: ${course.courseName} - ${course.collegeName}`);
          created++;
        }
      } catch (error) {
        if (error.code === 11000) {
          console.log(`✗ Duplicate course skipped: ${courseData.courseName} - ${courseData.collegeName}`);
          skipped++;
        } else {
          console.error(`✗ Error creating course ${courseData.courseName}:`, error.message);
        }
      }
    }

    console.log('\n╔═══════════════════════════════════════════════════════════╗');
    console.log('║          ✅ COURSES SEEDING COMPLETED                     ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');
    console.log('\n📊 Seeding Summary:');
    console.log('─────────────────────────────────────────────────────────────');
    console.log(`   Created:  ${created} courses`);
    console.log(`   Skipped:  ${skipped} courses (already exist)`);
    console.log(`   Total:    ${courses.length} courses`);
    console.log('─────────────────────────────────────────────────────────────\n');

    await mongoose.connection.close();
    console.log('✓ Database connection closed');
    console.log('\n✨ Course seeding completed!\n');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error seeding courses:', error);
    await mongoose.connection.close();
    process.exit(1);
  }
};

seedCourses();

