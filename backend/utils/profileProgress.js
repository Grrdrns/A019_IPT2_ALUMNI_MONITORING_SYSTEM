const Alumni = require('../models/Alumni');

// Helper function to get nested object values
const getNestedValue = (obj, path) => {
  return path.split('.').reduce((current, key) => {
    return current && current[key] !== undefined ? current[key] : null;
  }, obj);
};

// Helper function to calculate profile progress for alumni archiving system
const calculateProfileProgress = (alumni) => {
  if (!alumni) {
    return {
      progress: {
        overall: 0,
        generalInfo: 0,
        educationalInfo: 0,
        professionalInfo: 0,
        contactPreferences: 0,
        tracerInfo: 0
      },
      missingFields: {
        generalInfo: [],
        educationalInfo: [],
        professionalInfo: [],
        contactPreferences: [],
        tracerInfo: []
      }
    };
  }

  const getFieldLabel = (field, labels) => labels[field] || field;
  const isFieldFilled = (field) => {
    const value = getNestedValue(alumni, field);
    if (Array.isArray(value)) {
      return value.length > 0;
    }
    if (typeof value === 'boolean') {
      return value !== undefined && value !== null;
    }
    return value && value !== null && value.toString().trim() !== '';
  };

  // Calculate General Information progress (Personal Details)
  const generalFields = [
    'personalInfo.lastName',
    'personalInfo.firstName',
    'personalInfo.middleName',
    'personalInfo.age',
    'personalInfo.phone',
    'personalInfo.dateOfBirth',
    'personalInfo.gender',
    'personalInfo.civilStatus',
    'personalInfo.ethnicity',
    'personalInfo.pwdType'
  ];
  const generalFieldLabels = {
    'personalInfo.lastName': 'Last Name',
    'personalInfo.firstName': 'First Name',
    'personalInfo.middleName': 'Middle Name',
    'personalInfo.age': 'Age',
    'personalInfo.phone': 'Contact Number',
    'personalInfo.dateOfBirth': 'Date of Birth',
    'personalInfo.gender': 'Gender',
    'personalInfo.civilStatus': 'Civil Status',
    'personalInfo.ethnicity': 'Ethnicity',
    'personalInfo.pwdType': 'Disability Type'
  };
  const generalCompleted = generalFields.filter(field => {
    const value = getNestedValue(alumni, field);
    return value && value !== null && value.toString().trim() !== '';
  }).length;

  // Add bonus for address information (optional)
  const addressCity = getNestedValue(alumni, 'personalInfo.address.city');
  const addressCountry = getNestedValue(alumni, 'personalInfo.address.country');
  const hasAddress = (addressCity && addressCity !== null && addressCity.toString().trim() !== '') ||
    (addressCountry && addressCountry !== null && addressCountry.toString().trim() !== '');

  // Calculate progress: base fields (80%) + address bonus (20%)
  const generalProgress = Math.round(((generalCompleted / generalFields.length) * 0.8 + (hasAddress ? 0.2 : 0)) * 100);
  const missingGeneral = generalFields
    .filter(field => !isFieldFilled(field))
    .map(field => getFieldLabel(field, generalFieldLabels));
  if (!hasAddress) {
    missingGeneral.push('Address (City or Country)');
  }

  // Calculate Educational Information progress (Academic History)
  const educationalFields = [
    'academicInfo.studentId',
    'academicInfo.graduationYear',
    'academicInfo.degree',
    'academicInfo.major'
  ];
  const educationalFieldLabels = {
    'academicInfo.studentId': 'Student ID',
    'academicInfo.graduationYear': 'Graduation Year',
    'academicInfo.degree': 'Degree',
    'academicInfo.major': 'Major'
  };
  const educationalCompleted = educationalFields.filter(field => {
    const value = getNestedValue(alumni, field);
    return value && value !== null && value.toString().trim() !== '';
  }).length;

  // Add bonus points for honors and GPA (optional but valuable)
  const honors = getNestedValue(alumni, 'academicInfo.honors');
  const gpa = getNestedValue(alumni, 'academicInfo.gpa');
  const hasHonors = honors && honors !== null && Array.isArray(honors) && honors.length > 0;
  const hasGpa = gpa && gpa !== null && gpa > 0;

  // Calculate progress: base fields (70%) + GPA bonus (15%) + honors bonus (15%)
  const educationalProgress = Math.round(((educationalCompleted / educationalFields.length) * 0.7 + (hasGpa ? 0.15 : 0) + (hasHonors ? 0.15 : 0)) * 100);
  const missingEducational = educationalFields
    .filter(field => !isFieldFilled(field))
    .map(field => getFieldLabel(field, educationalFieldLabels));
  if (!hasGpa) {
    missingEducational.push('GPA');
  }
  if (!hasHonors) {
    missingEducational.push('Achievements / Honors');
  }

  // Calculate Professional Information progress (Career Data)
  const professionalFields = [
    'professionalInfo.currentJob.title',
    'professionalInfo.currentJob.company',
    'professionalInfo.currentJob.industry',
    'professionalInfo.currentJob.location',
    'professionalInfo.currentJob.startDate',
    'professionalInfo.skills'
  ];
  const professionalFieldLabels = {
    'professionalInfo.currentJob.title': 'Job Title',
    'professionalInfo.currentJob.company': 'Company',
    'professionalInfo.currentJob.industry': 'Industry',
    'professionalInfo.currentJob.location': 'Work Location',
    'professionalInfo.currentJob.startDate': 'Start Date',
    'professionalInfo.skills': 'Skills'
  };
  const professionalCompleted = professionalFields.filter(field => {
    const value = getNestedValue(alumni, field);
    if (field === 'professionalInfo.skills') {
      return value && value !== null && Array.isArray(value) && value.length > 0;
    }
    return value && value !== null && value.toString().trim() !== '';
  }).length;

  // Add bonus points for additional professional info
  const certifications = getNestedValue(alumni, 'professionalInfo.certifications');
  const hasCertifications = certifications && certifications !== null && Array.isArray(certifications) && certifications.length > 0;

  // Calculate progress: base fields (85%) + certifications bonus (15%)
  const professionalProgress = Math.round(((professionalCompleted / professionalFields.length) * 0.85 + (hasCertifications ? 0.15 : 0)) * 100);
  const missingProfessional = professionalFields
    .filter(field => !isFieldFilled(field))
    .map(field => getFieldLabel(field, professionalFieldLabels));
  if (!hasCertifications) {
    missingProfessional.push('Certifications');
  }

  // Calculate Contact Preferences progress (Communication Settings)
  const contactFields = [
    'contactPreferences.emailNotifications'
  ];
  const contactFieldLabels = {
    'contactPreferences.emailNotifications': 'Email Notifications Preference'
  };
  const contactCompleted = contactFields.filter(field => {
    const value = getNestedValue(alumni, field);
    return value !== undefined && value !== null;
  }).length;
  const contactProgress = Math.round((contactCompleted / contactFields.length) * 100);
  const missingContact = contactFields
    .filter(field => !isFieldFilled(field))
    .map(field => getFieldLabel(field, contactFieldLabels));

  // Calculate Tracer Information progress
  // Note: lawDegree is excluded from progress calculation as it's optional and doesn't affect completion percentage
  const tracer = alumni.tracer || {};
  const tracerSections = [
    { key: 'firstJobInfo', name: 'First Job Information' },
    { key: 'curriculumImprovement', name: 'Curriculum Improvement' },
    { key: 'currentEmployment', name: 'Current Employment' },
    { key: 'voluntaryWork', name: 'Voluntary Work' },
    { key: 'trainings', name: 'Relevant Trainings' },
    { key: 'licensure', name: 'Licensure/Eligibility' },
    { key: 'educationalBackground', name: 'Educational Background' }
  ];

  const hasTracerData = (section) => {
    const sectionData = tracer[section.key];
    if (!sectionData) return false;
    
    // Check if section has any meaningful data
    if (Array.isArray(sectionData)) {
      return sectionData.length > 0 && sectionData.some(item => {
        return item && typeof item === 'object' && Object.values(item).some(val => 
          val !== null && val !== undefined && val !== ''
        );
      });
    }
    
    if (typeof sectionData === 'object') {
      return Object.values(sectionData).some(val => {
        if (Array.isArray(val)) return val.length > 0;
        if (typeof val === 'object' && val !== null) {
          return Object.values(val).some(v => v !== null && v !== undefined && v !== '');
        }
        return val !== null && val !== undefined && val !== '';
      });
    }
    
    return sectionData !== null && sectionData !== undefined && sectionData !== '';
  };

  const tracerCompleted = tracerSections.filter(section => hasTracerData(section)).length;
  const tracerProgress = Math.round((tracerCompleted / tracerSections.length) * 100);
  const missingTracer = tracerSections
    .filter(section => !hasTracerData(section))
    .map(section => section.name);

  // Calculate overall progress with weighted importance for alumni archiving
  // General Info: 30%, Educational: 30%, Professional: 20%, Contact: 5%, Tracer: 15%
  const overallProgress = Math.round(
    (generalProgress * 0.30) +
    (educationalProgress * 0.30) +
    (professionalProgress * 0.20) +
    (contactProgress * 0.05) +
    (tracerProgress * 0.15)
  );

  const result = {
    overall: Math.min(overallProgress, 100), // Cap at 100%
    generalInfo: generalProgress,
    educationalInfo: educationalProgress,
    professionalInfo: professionalProgress,
    contactPreferences: contactProgress,
    tracerInfo: tracerProgress
  };

  return {
    progress: result,
    missingFields: {
      generalInfo: missingGeneral,
      educationalInfo: missingEducational,
      professionalInfo: missingProfessional,
      contactPreferences: missingContact,
      tracerInfo: missingTracer
    }
  };
};

module.exports = { calculateProfileProgress };

