import crypto from 'crypto';
import { Product } from '../models/Product.js';
import { Quotation } from '../models/Quotation.js';

export function calculateQuotationTotals(items, discountType = 'none', discountValue = 0) {
  const normalizedItems = items.map((item) => {
    const qty = Number(item.quantity);
    const unitPrice = Number(item.unitPrice);
    const lineTotal = Math.round(qty * unitPrice * 100) / 100;
    return {
      ...item,
      quantity: qty,
      unitPrice,
      lineTotal,
    };
  });

  const subtotal = Math.round(normalizedItems.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100;

  let discountAmount = 0;
  const val = Math.max(0, Number(discountValue) || 0);
  if (discountType === 'flat') {
    discountAmount = Math.min(subtotal, val);
  } else if (discountType === 'percent') {
    const pct = Math.min(100, val);
    discountAmount = Math.round(((subtotal * pct) / 100) * 100) / 100;
  }

  const totalAmount = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);

  return {
    items: normalizedItems,
    subtotal,
    discountType,
    discountValue: val,
    discountAmount,
    totalAmount,
  };
}

/**
 * Agent 3: Pricing and Quotation Agent
 * Always reads real unit prices from MongoDB and uses deterministic backend math.
 */
export async function runPricingQuotationAgent({
  businessId,
  enquiry,
  checkedItems,
  deliveryDetails = '',
  discountType = 'none',
  discountValue = 0,
}) {
  // Re-fetch real prices from DB to guarantee accuracy
  const productIds = checkedItems.map((i) => i.productId);
  const dbProducts = await Product.find({ _id: { $in: productIds }, businessId }).lean();
  const dbMap = new Map(dbProducts.map((p) => [p._id.toString(), p]));

  const pricedItems = checkedItems.map((item) => {
    const dbProd = dbMap.get(String(item.productId));
    if (!dbProd) {
      throw new Error(`Product ${item.productName} not found under business ${businessId}`);
    }
    return {
      productId: dbProd._id,
      productName: dbProd.name,
      sku: dbProd.sku || '',
      quantity: item.requestedQty,
      unitPrice: dbProd.price,
      availableStockAtQuote: dbProd.stock,
    };
  });

  const totals = calculateQuotationTotals(pricedItems, discountType, discountValue);

  const prefix = businessId
    .split('-')
    .map((w) => w[0]?.toUpperCase() || '')
    .join('')
    .slice(0, 4);
  const suffix = `${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
  const quotationNumber = `QT-${prefix}-${suffix}`;
  const accessToken = crypto.randomBytes(24).toString('hex');

  const quotation = await Quotation.create({
    businessId,
    quotationNumber,
    enquiryId: enquiry._id,
    customerUserId: enquiry.customerUserId || undefined,
    customerId: enquiry.customerId,
    customerName: enquiry.customerName,
    customerPhone: enquiry.customerPhone || '',
    customerEmail: enquiry.customerEmail || '',
    items: totals.items,
    subtotal: totals.subtotal,
    discountType: totals.discountType,
    discountValue: totals.discountValue,
    discountAmount: totals.discountAmount,
    totalAmount: totals.totalAmount,
    deliveryDetails: deliveryDetails || enquiry.extractedData?.deliveryPreference || 'Standard delivery',
    status: 'pending_approval',
    accessToken,
    expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
  });

  return quotation;
}
