const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema({
  courseName: {
    type: String,
    required: true,
    trim: true,
  },
  collegeName: {
    type: String,
    required: true,
    trim: true,
  },
  level: {
    type: String,
    enum: ['Undergraduate', 'Postgraduate'],
    default: 'Undergraduate',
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

// Update timestamp on save
courseSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

// Composite unique index on courseName and collegeName
courseSchema.index({ courseName: 1, collegeName: 1 }, { unique: true });

module.exports = mongoose.model('Course', courseSchema);

