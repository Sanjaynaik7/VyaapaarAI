import mongoose from 'mongoose';

const businessDocumentSchema = new mongoose.Schema(
  {
    businessId: { type: String, required: true, index: true },
    sourceType: {
      type: String,
      enum: ['product', 'order', 'quotation', 'enquiry', 'inventory_summary', 'activity', 'sales_record', 'historical_sale'],
      required: true,
    },
    sourceId: { type: String, required: true },
    title: { type: String, required: true },
    content: { type: String, required: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    embedding: {
      type: [Number],
      default: undefined,
    },
    embeddingModel: { type: String, default: '' },
    embeddingDimensions: { type: Number, default: 0 },
    contentHash: { type: String, required: true },
    indexedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

businessDocumentSchema.index({ businessId: 1, sourceType: 1, sourceId: 1 }, { unique: true });
businessDocumentSchema.index({ businessId: 1, sourceType: 1 });

export const BusinessDocument = mongoose.model('BusinessDocument', businessDocumentSchema);
