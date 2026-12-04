import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['owner', 'staff', 'customer'], default: 'owner', index: true },
    businessId: {
      type: String,
      index: true,
      required: function () {
        return this.role !== 'customer';
      },
    },
    phone: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
