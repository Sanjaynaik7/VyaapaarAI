import mongoose from 'mongoose';

const salesRecordSchema = new mongoose.Schema(
    {
        businessId: {
            type: String,
            required: true,
            index: true,
        },
        productName: {
            type: String,
            required: true,
            trim: true,
        },
        quantity: {
            type: Number,
            required: true,
            min: 0,
        },
        unitPrice: {
            type: Number,
            required: true,
            min: 0,
        },
        totalAmount: {
            type: Number,
            required: true,
            min: 0,
        },
        saleDate: {
            type: Date,
            required: true,
        },
    },
    { timestamps: true }
);

salesRecordSchema.index({ businessId: 1, saleDate: -1 });

export const SalesRecord = mongoose.model('SalesRecord', salesRecordSchema);