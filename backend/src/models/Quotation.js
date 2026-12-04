import mongoose from 'mongoose';

const quotationItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    sku: { type: String, default: '' },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
    availableStockAtQuote: { type: Number, default: 0 },
  },
  { _id: false }
);

const quotationSchema = new mongoose.Schema(
  {
    businessId: { type: String, required: true, index: true },
    quotationNumber: { type: String, required: true, unique: true },
    enquiryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Enquiry', required: true },
    customerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
    customerName: { type: String, required: true },
    customerPhone: { type: String, default: '' },
    customerEmail: { type: String, default: '' },
    items: [quotationItemSchema],
    subtotal: { type: Number, required: true, min: 0 },
    discountType: { type: String, enum: ['none', 'flat', 'percent'], default: 'none' },
    discountValue: { type: Number, default: 0, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    deliveryDetails: { type: String, default: '' },
    notes: { type: String, default: '' },
    ownerNotes: { type: String, default: '' },
    status: {
      type: String,
      enum: [
        'pending_approval',
        'approved',
        'modified_and_approved',
        'rejected',
        'accepted',
        'declined',
        'expired',
      ],
      default: 'pending_approval',
    },
    rejectionReason: { type: String, default: '' },
    accessToken: { type: String, required: true, unique: true, index: true },
    approvedAt: { type: Date },
    acceptedAt: { type: Date },
    declinedAt: { type: Date },
    expiresAt: { type: Date },
  },
  { timestamps: true }
);

quotationSchema.index({ businessId: 1, status: 1, createdAt: -1 });

export const Quotation = mongoose.model('Quotation', quotationSchema);
