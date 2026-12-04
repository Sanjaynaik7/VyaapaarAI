import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema(
  {
    businessId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    totalEnquiries: { type: Number, default: 0 },
    totalOrders: { type: Number, default: 0 },
    lastInteractionAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

customerSchema.index({ businessId: 1, phone: 1 });
customerSchema.index({ businessId: 1, email: 1 });

export const Customer = mongoose.model('Customer', customerSchema);
