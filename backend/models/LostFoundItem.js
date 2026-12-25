import mongoose from 'mongoose';

const lostFoundItemSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['Lost', 'Found'],
    required: true,
    index: true
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
  },
  category: {
    type: String,
    enum: ['Electronics', 'Clothing', 'Documents', 'Keys', 'Books', 'Accessories', 'Other'],
    default: 'Other'
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1200
  },
  location: {
    type: String,
    required: true,
    trim: true,
    maxlength: 160
  },
  dateOccurred: {
    type: Date,
    required: true
  },
  status: {
    type: String,
    enum: ['Open', 'Returned', 'Closed'],
    default: 'Open',
    index: true
  },
  posterId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  posterName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
  },
  returnedAt: {
    type: Date,
    default: null
  },
  returnResponseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'LostFoundResponse',
    default: null
  },
  returnConfirmedById: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, {
  timestamps: true
});

lostFoundItemSchema.index({ status: 1, createdAt: -1 });
lostFoundItemSchema.index({ type: 1, status: 1, createdAt: -1 });
lostFoundItemSchema.index({ posterId: 1, createdAt: -1 });

export default mongoose.model('LostFoundItem', lostFoundItemSchema);
