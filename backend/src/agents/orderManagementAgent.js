import crypto from 'crypto';
import { Product } from '../models/Product.js';
import { Order } from '../models/Order.js';
import { Quotation } from '../models/Quotation.js';
import { Customer } from '../models/Customer.js';

export class OrderGuardError extends Error {
  constructor(message, code, details = {}) {
    super(message);
    this.name = 'OrderGuardError';
    this.code = code;
    this.details = details;
  }
}

/**
 * Agent 4: Order Management Agent
 * - Requires BOTH owner approval and customer acceptance.
 * - Prevents duplicate orders for the same quotation.
 * - Rechecks inventory right before creation.
 * - Deducts stock atomically and rolls back if any line fails.
 */
export async function runOrderManagementAgent({ businessId, quotationId, enquiry }) {
  const quotation = await Quotation.findOne({ _id: quotationId, businessId });
  if (!quotation) {
    throw new OrderGuardError('Quotation not found for this business.', 'QUOTATION_NOT_FOUND');
  }

  // 1. Check for duplicate order attempt FIRST
  const existingOrder = await Order.findOne({ quotationId: quotation._id, businessId }).lean();
  if (existingOrder) {
    throw new OrderGuardError(
      `Duplicate order blocked: Order ${existingOrder.orderNumber} already exists for quotation ${quotation.quotationNumber}.`,
      'DUPLICATE_ORDER_ATTEMPT',
      { existingOrderNumber: existingOrder.orderNumber, orderId: existingOrder._id }
    );
  }

  // 2. Enforce BOTH owner approval AND customer acceptance
  if (!quotation.approvedAt) {
    throw new OrderGuardError(
      'Owner approval is required before an order can be created.',
      'OWNER_APPROVAL_REQUIRED'
    );
  }
  if (quotation.status === 'rejected') {
    throw new OrderGuardError('Cannot create order: Quotation was rejected by the owner.', 'OWNER_REJECTED');
  }
  if (quotation.status === 'declined') {
    throw new OrderGuardError('Cannot create order: Quotation was declined by the customer.', 'CUSTOMER_DECLINED');
  }
  if (quotation.status !== 'accepted' || !quotation.acceptedAt) {
    throw new OrderGuardError(
      'Customer acceptance is required before creating an order (owner approval alone is not sufficient).',
      'CUSTOMER_ACCEPTANCE_REQUIRED'
    );
  }

  // 3. Recheck inventory before order creation
  const productIds = quotation.items.map((i) => i.productId);
  const dbProducts = await Product.find({ _id: { $in: productIds }, businessId }).lean();
  const dbMap = new Map(dbProducts.map((p) => [p._id.toString(), p]));

  const shortfalls = [];
  for (const item of quotation.items) {
    const prod = dbMap.get(item.productId.toString());
    if (!prod || !prod.isActive) {
      shortfalls.push({ productName: item.productName, requested: item.quantity, available: 0 });
    } else if (prod.stock < item.quantity) {
      shortfalls.push({
        productId: prod._id.toString(),
        productName: prod.name,
        requested: item.quantity,
        available: prod.stock,
      });
    }
  }

  if (shortfalls.length > 0) {
    throw new OrderGuardError(
      `Insufficient stock during pre-order recheck for ${shortfalls.map((s) => `${s.productName} (need ${s.requested}, have ${s.available})`).join(', ')}.`,
      'INSUFFICIENT_STOCK_ON_RECHECK',
      { shortfalls }
    );
  }

  // 4. Create Order first (with stockDeducted: false), then deduct stock atomically; rollback if anything fails
  const prefix = businessId
    .split('-')
    .map((w) => w[0]?.toUpperCase() || '')
    .join('')
    .slice(0, 4);
  const orderNumber = `ORD-${prefix}-${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
  const trackingToken = enquiry?.trackingToken || crypto.randomBytes(16).toString('hex');

  let createdOrder = null;
  const deductedLines = [];

  try {
    createdOrder = await Order.create({
      businessId,
      orderNumber,
      quotationId: quotation._id,
      enquiryId: quotation.enquiryId,
      customerUserId: quotation.customerUserId || enquiry?.customerUserId || undefined,
      customerId: quotation.customerId,
      customerName: quotation.customerName,
      customerPhone: quotation.customerPhone,
      customerEmail: quotation.customerEmail,
      items: quotation.items.map((i) => ({
        productId: i.productId,
        productName: i.productName,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        lineTotal: i.lineTotal,
      })),
      subtotal: quotation.subtotal,
      discountAmount: quotation.discountAmount,
      totalAmount: quotation.totalAmount,
      deliveryDetails: quotation.deliveryDetails,
      status: 'confirmed',
      stockDeducted: false,
      trackingToken,
      statusHistory: [
        {
          status: 'confirmed',
          note: 'Order created after owner approval and customer acceptance.',
        },
      ],
    });

    // Atomic conditional stock deduction for each line
    for (const item of quotation.items) {
      const updatedProd = await Product.findOneAndUpdate(
        { _id: item.productId, businessId, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } },
        { new: true }
      );

      if (!updatedProd) {
        throw new OrderGuardError(
          `Concurrent stock shortage for ${item.productName}. Rolling back order safely.`,
          'CONCURRENT_STOCK_SHORTAGE'
        );
      }

      deductedLines.push({
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
        previousStock: updatedProd.stock + item.quantity,
        newStock: updatedProd.stock,
      });
    }

    createdOrder.stockDeducted = true;
    await createdOrder.save();

    if (quotation.customerId) {
      await Customer.findByIdAndUpdate(quotation.customerId, {
        $inc: { totalOrders: 1 },
        lastInteractionAt: new Date(),
      });
    }

    return { order: createdOrder, stockUpdates: deductedLines };
  } catch (err) {
    // Roll back any deducted stock and delete incomplete order
    for (const line of deductedLines) {
      await Product.findOneAndUpdate(
        { _id: line.productId, businessId },
        { $inc: { stock: line.quantity } }
      );
    }
    if (createdOrder?._id) {
      await Order.deleteOne({ _id: createdOrder._id });
    }
    // Handle MongoDB unique index duplicate race condition cleanly
    if (err.code === 11000) {
      throw new OrderGuardError(
        'Duplicate order attempt blocked by database uniqueness constraint.',
        'DUPLICATE_ORDER_ATTEMPT'
      );
    }
    throw err;
  }
}
