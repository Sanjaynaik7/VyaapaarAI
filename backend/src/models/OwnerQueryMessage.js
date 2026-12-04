import mongoose from 'mongoose';

const ownerQueryMessageSchema = new mongoose.Schema(
  {
    businessId: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    role: { type: String, enum: ['owner', 'assistant'], required: true },
    content: { type: String, required: true },
    intent: { type: String, default: 'general' },
    sources: { type: mongoose.Schema.Types.Mixed, default: [] },
    dataSourcesUsed: [{ type: String }],
    ragStatus: { type: mongoose.Schema.Types.Mixed, default: {} },
    isDemoMode: { type: Boolean, default: false },
  },
  { timestamps: true }
);

ownerQueryMessageSchema.index({ businessId: 1, createdAt: 1 });

export const OwnerQueryMessage = mongoose.model('OwnerQueryMessage', ownerQueryMessageSchema);
