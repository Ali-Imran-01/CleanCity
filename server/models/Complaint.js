'use strict';

const mongoose = require('mongoose');
const { CATEGORIES, STATUSES } = require('../config/constants');

const feedbackSchema = new mongoose.Schema({
  rating: { type: Number, min: 1, max: 5, required: true },
  comment: { type: String, trim: true, maxlength: 500, default: '' },
  at: { type: Date, default: Date.now }
}, { _id: false });

const historySchema = new mongoose.Schema({
  status: { type: String, enum: STATUSES, required: true },
  note: { type: String, trim: true, maxlength: 500, default: '' },
  by: { type: String, default: '' },
  at: { type: Date, default: Date.now }
}, { _id: false });

const complaintSchema = new mongoose.Schema({
  trackingId: { type: String, required: true, unique: true },
  title: { type: String, required: true, trim: true, minlength: 5, maxlength: 100 },
  description: { type: String, required: true, trim: true, minlength: 15, maxlength: 2000 },
  category: { type: String, required: true, enum: CATEGORIES },
  province: { type: String, required: true, trim: true },
  city: { type: String, required: true, trim: true },
  area: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  address: { type: String, trim: true, maxlength: 250, default: '' },
  lat: { type: Number, min: -90, max: 90 },
  lng: { type: Number, min: -180, max: 180 },
  // Public path of the uploaded photo, e.g. "/uploads/3f9a....jpg" ('' when no photo was attached).
  imageUrl: { type: String, trim: true, default: '' },
  status: { type: String, enum: STATUSES, default: 'Submitted' },
  staffNote: { type: String, trim: true, maxlength: 500, default: '' },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  resolvedAt: { type: Date },
  feedback: { type: feedbackSchema, default: undefined },
  history: { type: [historySchema], default: [] }
}, {
  timestamps: true,
  toJSON: {
    versionKey: false,
    transform(doc, ret) {
      ret.id = String(ret._id);
      delete ret._id;
      return ret;
    }
  }
});

// A map location needs both coordinates (or neither).
complaintSchema.pre('validate', function checkCoordinates() {
  const hasLat = this.lat !== undefined && this.lat !== null;
  const hasLng = this.lng !== undefined && this.lng !== null;
  if (hasLat !== hasLng) this.invalidate('lat', 'Both latitude and longitude are required for a map location.');
});

complaintSchema.index({ submittedBy: 1, createdAt: -1 });
complaintSchema.index({ assignedTo: 1, createdAt: -1 });
complaintSchema.index({ status: 1, createdAt: -1 });
complaintSchema.index({ lat: 1, lng: 1 });

module.exports = mongoose.models.Complaint || mongoose.model('Complaint', complaintSchema);
