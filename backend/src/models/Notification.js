import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    businessId: { type: String, required: true, index: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
    quotationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quotation' },
    enquiryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Enquiry' },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
    channel: { type: String, enum: ['in_app', 'sms_sim', 'email_sim', 'whatsapp_sim'], default: 'in_app' },
    recipient: { type: String, required: true },
    subject: { type: String, required: true },
    message: { type: String, required: true },
    status: { type: String, enum: ['pending', 'sent', 'failed'], default: 'pending' },
    attempts: { type: Number, default: 0 },
    lastError: { type: String, default: '' },
    sentAt: { type: Date },
  },
  { timestamps: true }
);

notificationSchema.index({ businessId: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
