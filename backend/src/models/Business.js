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
    businessExperience: {
      type: String,
      enum: [
        'planning',
        'less_than_6_months',
        '6_months_to_1_year',
        '1_to_3_years',
        '3_to_5_years',
        'more_than_5_years',
      ],
      default: '1_to_3_years',
    },
    country: { type: String, trim: true, default: 'India' },
    state: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    pinCode: { type: String, trim: true, default: '' },
    mainGoal: {
      type: String,
      enum: [
        'increase_sales',
        'improve_inventory',
        'reduce_expenses',
        'find_profitable_products',
        'expand',
      ],
      default: 'increase_sales',
    },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

businessSchema.index({ categories: 1 });
businessSchema.index({ name: 'text', description: 'text', location: 'text' });

export const Business = mongoose.model('Business', businessSchema);
