const mongoose = require('mongoose');

const documentRequestSchema = new mongoose.Schema({
  alumniId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Alumni',
    required: true,
  },
  documentType: {
    type: String,
    enum: ['diploma', 'transcript', 'certificate', 'verification_letter', 'other'],
    required: true,
  },
  documentName: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    default: '',
  },
  documentFile: {
    type: String, // URL or path to uploaded file
    default: null,
  },
  status: {
    type: String,
    enum: ['pending', 'acc_approved', 'aru_sent', 'approved', 'blocked', 'deleted'],
    default: 'pending',
  },
  accApprovedAt: {
    type: Date,
    default: null,
  },
  aruSentAt: {
    type: Date,
    default: null,
  },
  aruSentBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  accForwardedAt: {
    type: Date,
    default: null,
  },
  requestedAt: {
    type: Date,
    default: Date.now,
  },
  reviewedAt: {
    type: Date,
    default: null,
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  reviewNotes: {
    type: String,
    default: '',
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
documentRequestSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

// Index for efficient queries
documentRequestSchema.index({ alumniId: 1, status: 1, createdAt: -1 });
documentRequestSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('DocumentRequest', documentRequestSchema);

