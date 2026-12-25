import mongoose from 'mongoose';

const lostFoundResponseSchema = new mongoose.Schema({
  itemId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'LostFoundItem',
    required: true
  },
  responderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  message: {
    type: String,
    required: true,
    trim: true,
    maxlength: 600
  },
  status: {
    type: String,
    enum: ['Pending', 'Contacted', 'Declined', 'Withdrawn'],
    default: 'Pending'
  },
  shareContact: {
    type: Boolean,
    default: false
  },
  contactEmail: {
    type: String,
    trim: true,
    default: ''
  },
  contactPhone: {
    type: String,
    trim: true,
    default: ''
  }
}, {
  timestamps: true
});

lostFoundResponseSchema.index({ itemId: 1, responderId: 1 }, { unique: true });
lostFoundResponseSchema.index({ itemId: 1, status: 1, createdAt: -1 });
lostFoundResponseSchema.index({ responderId: 1, createdAt: -1 });

export default mongoose.model('LostFoundResponse', lostFoundResponseSchema);
