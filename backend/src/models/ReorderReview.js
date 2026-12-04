import mongoose from 'mongoose';

const reorderReviewSchema = new mongoose.Schema(
  {
    businessId: { type: String, required: true, index: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    suggestedQty: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['pending_review', 'approved_for_manual_po', 'dismissed'],
      default: 'pending_review',
    },
    note: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
  },
  { timestamps: true }
);

reorderReviewSchema.index({ businessId: 1, productId: 1 }, { unique: true });

export const ReorderReview = mongoose.model('ReorderReview', reorderReviewSchema);
