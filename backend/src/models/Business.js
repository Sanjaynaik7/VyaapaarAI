import mongoose from 'mongoose';

const businessSchema = new mongoose.Schema(
  {
    businessId: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    tagline: { type: String, default: '' },
    description: { type: String, default: '' },
    categories: [{ type: String, required: true, lowercase: true, trim: true }],
    location: { type: String, required: true, trim: true },
    address: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    logoUrl: { type: String, default: '' },
    brandColor: { type: String, default: '#6366f1' },
    status: { type: String, enum: ['open', 'busy', 'closed'], default: 'open' },
    isFeatured: { type: Boolean, default: false },
    isPopular: { type: Boolean, default: false },
    popularityScore: { type: Number, default: 50 },
    manualBenchmarkMinutes: { type: Number, default: 25, min: 1 },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

businessSchema.index({ categories: 1 });
businessSchema.index({ name: 'text', description: 'text', location: 'text' });

export const Business = mongoose.model('Business', businessSchema);
