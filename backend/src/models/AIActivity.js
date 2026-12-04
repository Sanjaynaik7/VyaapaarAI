import mongoose from 'mongoose';

const aiActivitySchema = new mongoose.Schema(
  {
    businessId: { type: String, required: true, index: true },
    workflowId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workflow', index: true },
    enquiryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Enquiry' },
    agentName: { type: String, required: true },
    eventType: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    severity: { type: String, enum: ['info', 'success', 'warning', 'error'], default: 'info' },
    isDemoMode: { type: Boolean, default: false },
  },
  { timestamps: true }
);

aiActivitySchema.index({ businessId: 1, createdAt: -1 });

export const AIActivity = mongoose.model('AIActivity', aiActivitySchema);
