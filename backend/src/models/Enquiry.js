import mongoose from 'mongoose';

const enquirySchema = new mongoose.Schema(
  {
    businessId: { type: String, required: true, index: true },
    customerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, trim: true, default: '' },
    customerEmail: { type: String, trim: true, lowercase: true, default: '' },
    rawMessage: { type: String, required: true, trim: true },
    conversationHistory: [
      {
        role: { type: String, enum: ['customer', 'ai', 'owner'] },
        text: String,
        timestamp: { type: Date, default: Date.now },
      },
    ],
    extractedData: {
      items: [
        {
          productQuery: String,
          matchedProductId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
          matchedProductName: String,
          quantity: Number,
        },
      ],
      deliveryPreference: { type: String, default: '' },
      deliveryDate: { type: String, default: '' },
      notes: { type: String, default: '' },
    },
    missingFields: [{ type: String }],
    clarificationPrompt: { type: String, default: '' },
    status: {
      type: String,
      enum: [
        'received',
        'needs_info',
        'processing',
        'shortage_pending',
        'quoted',
        'approved',
        'accepted',
        'ordered',
        'rejected',
        'declined',
        'duplicate',
        'failed',
      ],
      default: 'received',
    },
    duplicateOfEnquiryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Enquiry' },
    messageHash: { type: String, index: true },
    workflowId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workflow' },
    quotationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quotation' },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
    trackingToken: { type: String, unique: true, sparse: true },
  },
  { timestamps: true }
);

enquirySchema.index({ businessId: 1, createdAt: -1 });
enquirySchema.index({ businessId: 1, messageHash: 1, createdAt: -1 });

export const Enquiry = mongoose.model('Enquiry', enquirySchema);
