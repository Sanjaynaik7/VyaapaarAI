import mongoose from 'mongoose';

const workflowSchema = new mongoose.Schema(
  {
    businessId: { type: String, required: true, index: true },
    enquiryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Enquiry', required: true, index: true },
    currentStep: {
      type: String,
      enum: [
        'enquiry_received',
        'enquiry_parsing',
        'awaiting_customer_info',
        'inventory_check',
        'awaiting_shortage_resolution',
        'quotation_generation',
        'awaiting_owner_approval',
        'awaiting_customer_acceptance',
        'order_creation',
        'stock_update',
        'customer_notification',
        'completed',
        'cancelled',
        'failed',
      ],
      default: 'enquiry_received',
    },
    status: {
      type: String,
      enum: ['running', 'paused', 'completed', 'cancelled', 'failed'],
      default: 'running',
    },
    stateSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date },
    automatedDurationMs: { type: Number, default: 0 },
    estimatedManualDurationMs: { type: Number, default: 25 * 60 * 1000 },
    timeSavedMs: { type: Number, default: 0 },
    errorDetails: { type: String, default: '' },
    retryCount: { type: Number, default: 0 },
    isDemoMode: { type: Boolean, default: false },
  },
  { timestamps: true }
);

workflowSchema.index({ businessId: 1, status: 1, createdAt: -1 });

export const Workflow = mongoose.model('Workflow', workflowSchema);
