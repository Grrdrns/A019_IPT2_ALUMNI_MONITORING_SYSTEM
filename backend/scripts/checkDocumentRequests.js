/**
 * Script to check document requests in the database
 * Usage: node backend/scripts/checkDocumentRequests.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const DocumentRequest = require('../models/DocumentRequest');
const Alumni = require('../models/Alumni');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/alumni-ms');
    console.log('MongoDB Connected');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

const checkDocumentRequests = async () => {
  try {
    await connectDB();

    // Get all document requests, sorted by most recent
    const requests = await DocumentRequest.find({})
      .populate('alumniId', 'personalInfo.firstName personalInfo.lastName academicInfo.studentId')
      .sort({ createdAt: -1 })
      .limit(20);

    console.log('\n=== Recent Document Requests ===');
    console.log(`Total requests found: ${requests.length}\n`);

    if (requests.length === 0) {
      console.log('No document requests found in database.');
    } else {
      requests.forEach((request, index) => {
        const alumni = request.alumniId;
        const alumniName = alumni?.personalInfo 
          ? `${alumni.personalInfo.firstName || ''} ${alumni.personalInfo.lastName || ''}`.trim()
          : 'Unknown';
        
        console.log(`${index + 1}. Request ID: ${request._id}`);
        console.log(`   Document: ${request.documentName}`);
        console.log(`   Type: ${request.documentType}`);
        console.log(`   Status: ${request.status}`);
        console.log(`   Alumni: ${alumniName} (${alumni?.academicInfo?.studentId || 'N/A'})`);
        console.log(`   Created: ${request.createdAt}`);
        console.log(`   Description: ${request.description || 'None'}`);
        console.log('');
      });
    }

    // Get statistics
    const stats = {
      total: await DocumentRequest.countDocuments({}),
      pending: await DocumentRequest.countDocuments({ status: 'pending' }),
      acc_approved: await DocumentRequest.countDocuments({ status: 'acc_approved' }),
      aru_sent: await DocumentRequest.countDocuments({ status: 'aru_sent' }),
      approved: await DocumentRequest.countDocuments({ status: 'approved' }),
      blocked: await DocumentRequest.countDocuments({ status: 'blocked' }),
    };

    console.log('=== Statistics ===');
    console.log(`Total Requests: ${stats.total}`);
    console.log(`Pending: ${stats.pending}`);
    console.log(`Approved by ACC: ${stats.acc_approved}`);
    console.log(`Sent to ACC (by ARU): ${stats.aru_sent}`);
    console.log(`Completed: ${stats.approved}`);
    console.log(`Blocked: ${stats.blocked}`);
    console.log('==================\n');

    await mongoose.connection.close();
    console.log('Database connection closed.');
  } catch (error) {
    console.error('Error checking document requests:', error);
    await mongoose.connection.close();
    process.exit(1);
  }
};

checkDocumentRequests();

