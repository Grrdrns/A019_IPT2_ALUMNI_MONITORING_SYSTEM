const mongoose = require('mongoose');

const alumniSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  personalInfo: {
    firstName: {
      type: String,
      required: true,
    },
    middleName: {
      type: String,
    },
    lastName: {
      type: String,
      required: true,
    },
    age: {
      type: Number,
    },
    phone: {
      type: String,
      required: true,
    },
    dateOfBirth: {
      type: Date,
      required: true,
    },
    gender: {
      type: String,
      enum: ['Male', 'Female', 'I belong to the LGBTQ+', 'I would rather not say'],
      required: true,
    },
    address: {
      street: String,
      city: String,
      state: String,
      zipCode: String,
      country: String,
    },
    civilStatus: {
      type: String,
      enum: ['Single', 'Married', 'Widow', 'Legally Separated'],
    },
    ethnicity: {
      type: String,
    },
    pwdType: {
      type: String,
    },
    profileImage: String,
    bio: String,
  },
  academicInfo: {
    studentId: {
      type: String,
      required: true,
      unique: true,
    },
    graduationYear: {
      type: Number,
      required: true,
    },
    degree: {
      type: String,
      required: true,
    },
    major: {
      type: String,
      required: true,
    },
    gpa: Number,
    honors: [String],
  },
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    default: null,
  },
  professionalInfo: {
    currentJob: {
      title: String,
      company: String,
      industry: String,
      location: String,
      startDate: Date,
      salary: Number,
      description: String,
    },
    employmentHistory: [{
      title: String,
      company: String,
      startDate: Date,
      endDate: Date,
      description: String,
    }],
    skills: [String],
    certifications: [String],
    linkedinProfile: String,
    portfolio: String,
  },
  contactPreferences: {
    emailNotifications: {
      type: Boolean,
      default: true,
    },
    jobOpportunities: {
      type: Boolean,
      default: true,
    },
    eventInvitations: {
      type: Boolean,
      default: true,
    },
    newsletter: {
      type: Boolean,
      default: true,
    },
    notificationsMuted: {
      type: Boolean,
      default: false,
    },
  },
  tracer: {
    firstJobInfo: {
      jobRelatedToCourse: {
        type: String,
        enum: ['yes', 'no'],
      },
      reasonsForAccepting: [{
        type: String,
        enum: ['Salaries and benefits', 'Career challenges', 'Related to specific skills', 'Proximity to residence', 'other'],
      }],
      reasonsForAcceptingOther: String,
      howFoundJob: {
        type: String,
        enum: ['Response to an advertisement', 'As walk-in applicant', 'Recommend by someone', 'Information from friends', 'Arrange by school\'s job placement officer', 'Family business', 'Job fair or public employment service officer (PESO)'],
      },
      timeToLandJob: {
        type: String,
        enum: ['Less than a month', '1 to 6 months', '7 to 11 months', '1 year to less than 2 years', '2 years to less than 3 years', '3 years to less than 4 years'],
      },
      positionLevel: String,
      curriculumRelevant: {
        type: String,
        enum: ['yes', 'no'],
      },
      competenciesUseful: [{
        type: String,
        enum: ['Communication skills', 'Human Relations Skills', 'Entrepreneurial Skills', 'Problem-solving skills', 'critical thinking skills', 'ICT skills', 'others'],
      }],
      competenciesUsefulOther: String,
      employmentHistory: {
        type: String,
        enum: ['My first company/agency has been my only employer', 'I have been self-employed after graduation', 'I have worked in other company(ies) before landing my current job'],
      },
    },
    curriculumImprovement: {
      programStrength: [{
        type: String,
        enum: ['Curriculum and Instructional Quality', 'Faculty and Staff Expertise', 'Student Achievement and Outcomes', 'Innovation and Flexibility', 'Research and Development', 'Industry Partnerships and Collaboration', 'Resources and Infrastructure', 'Community Engagement and Outreach', 'Accreditation and Recognition', 'Diversity and Inclusion', 'Sustainability and Growth', 'Student Support Services', 'Student Services', 'Other'],
      }],
      programStrengthOther: String,
      overallExperienceRating: {
        type: Number,
        min: 1,
        max: 5,
      },
      suggestionsForImprovement: String,
      competenciesUsefulInEmployment: [{
        type: String,
        enum: ['Communication skills', 'Human Relations skills', 'Entrepreneurial skills', 'Problem-solving skills', 'Critical Thinking skills', 'ICT skills', 'Other'],
      }],
      competenciesUsefulInEmploymentOther: String,
      waysToGiveBack: [{
        type: String,
        enum: ['Through Donations', 'Help boost the positive image of the university through social media posts', 'Through mentoring students or faculty', 'Through active participation in Alumni Related activities and events', 'Through volunteer works like leading or taking part in an event committee, and other service projects', 'By hiring BukSU graduates for Internships or Jobs', 'By sharing my expertise', 'By participating in outreach programs and activities', 'By sponsoring for selected BukSU students in their academic endeavor', 'Other'],
      }],
      waysToGiveBackOther: String,
    },
    currentEmployment: {
      businessAgencyName: String,
      withinBukidnonProvince: {
        type: String,
        enum: ['Yes', 'No'],
      },
      provinceOrCountry: String,
      rankPosition: String,
      employmentStatus: {
        type: String,
        enum: ['Regular/Permanent/Tenured', 'Temporary', 'Casual', 'Contractual', 'Self-employed'],
      },
      monthlyGrossIncomeRange: {
        type: String,
        enum: ['Below 10,000 pesos', '10,000 to 20,000 pesos', '21,000 to 30,000 pesos', '31,000 to 40,000 pesos', '41,000 to 50,000 pesos', '51,000 to 70,000 pesos', '71,000 to 100,000 pesos', 'Above 100,000 pesos', 'I would rather not tell'],
      },
      companyId: String,
      jobConnectionToEnvironment: {
        type: String,
        enum: ['Yes', 'No'],
      },
    },
    voluntaryWork: [{
      organizationName: String,
      monthYearStarted: String,
      positionNatureOfInvolvement: String,
      projectsActivelyJoined: String,
    }],
    trainings: [{
      name: String,
      provider: String,
      dateEarned: String,
    }],
    licensure: {
      eligibilityType: [{
        type: String,
        enum: ['Bar/Board Eligibility (RA 1080)', 'Barangay Health Worker Eligibility (RA 7883)', 'Barangay Nutrition Scholar Eligibility (PD 1569)', 'Barangay Official Eligibility (RA 7160)', 'Electronic Data Processing Specialist Eligibility (CSC Res. 90-083)', 'Foreign School Honor Graduate Eligibility (CSC Res. 1302714)', 'Honor Graduate Eligibility (PD 907)', 'Sanggunian Member Eligibility (RA 10156)', 'Scientific and Technological Specialist Eligibility (PD 997)', 'Skills Eligibility - Category II (CSC MC11, s. 1996, as Amended)', 'Veteran Preference Rating (EO 132/790)', 'Career Service Eligibility - Preference Rating (CSE-PR)', 'Other'],
      }],
      eligibilityTypeOther: String,
      certificationName: String,
      monthYearPassed: String,
      passingRate: String,
      otherEligibility: String,
    },
    lawDegree: {
      courseProgram: {
        type: String,
        enum: ['BACHELOR OF LAWS', 'JURIS DOCTOR'],
      },
      yearCompleted: String,
    },
    educationalBackground: {
      highestEducationAttained: {
        type: String,
        enum: ['PhD/MD Degree', 'Master\'s Degree', 'Law Degree', 'Undergraduate/College Degree'],
      },
      courseDegree: String,
      highestEducationInBukSU: {
        type: String,
        enum: ['PhD', 'Master\'s Degree', 'Law Degree', 'Undergraduate/College', 'Short Course/Diploma Course'],
      },
      campus: {
        type: String,
        enum: ['Main Campus (Malaybalay City)', 'Satellite/ External Studies Center'],
      },
    },
  },
  lastLogin: Date,
  isProfileComplete: {
    type: Boolean,
    default: false,
  },
  isDominary: {
    type: Boolean,
    default: false,
  },
  isArchived: {
    type: Boolean,
    default: false,
  },
  archivedAt: {
    type: Date,
    default: null,
  },
  archivedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// update timestamp on save
alumniSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Alumni', alumniSchema);
