import mongoose from 'mongoose';

const historicalSaleSchema = new mongoose.Schema(
  {
    businessId: {
      type: String,
      required: true,
      index: true,
    },
    storeId: {
      type: String,
      required: true,
      index: true,
      default: 'main',
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    sku: {
      type: String,
      trim: true,
      index: true,
    },
    productCategory: {
      type: String,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    purchaseCost: {
      type: Number,
      min: 0,
      default: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    totalCost: {
      type: Number,
      min: 0,
      default: 0,
    },
    saleDate: {
      type: Date,
      required: true,
      index: true,
    },
    customerName: {
      type: String,
      trim: true,
      default: '',
    },
    customerPhone: {
      type: String,
      trim: true,
      default: '',
    },
    customerCategory: {
      type: String,
      trim: true,
      default: '',
    },
    source: {
      type: String,
      enum: ['manual', 'csv', 'pos'],
      default: 'manual',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

// Compound indexes for tenant isolation and common queries
historicalSaleSchema.index({ businessId: 1, saleDate: -1 });
historicalSaleSchema.index({ businessId: 1, productId: 1, saleDate: -1 });
historicalSaleSchema.index({ businessId: 1, storeId: 1, saleDate: -1 });
historicalSaleSchema.index({ businessId: 1, sku: 1 });
historicalSaleSchema.index({ businessId: 1, productCategory: 1, saleDate: -1 });

// Pre-save validation for totalAmount = quantity * unitPrice (within 0.01 rounding)
historicalSaleSchema.pre('validate', function (next) {
  const calculatedTotal = Math.round(this.quantity * this.unitPrice * 100) / 100;
  const providedTotal = Math.round(this.totalAmount * 100) / 100;
  if (Math.abs(calculatedTotal - providedTotal) > 0.01) {
    this.invalidate('totalAmount', `totalAmount (${this.totalAmount}) must equal quantity (${this.quantity}) * unitPrice (${this.unitPrice}) = ${calculatedTotal}`);
  }
  // Also compute totalCost from purchaseCost * quantity if purchaseCost is set
  if (this.purchaseCost && this.purchaseCost > 0) {
    this.totalCost = Math.round(this.purchaseCost * this.quantity * 100) / 100;
  }
  next();
});

// Prevent future sale dates
historicalSaleSchema.pre('validate', function (next) {
  if (this.saleDate && this.saleDate > new Date()) {
    this.invalidate('saleDate', 'saleDate cannot be in the future');
  }
  next();
});

export const HistoricalSale = mongoose.model('HistoricalSale', historicalSaleSchema);