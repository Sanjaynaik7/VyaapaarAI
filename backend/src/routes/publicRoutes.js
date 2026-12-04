import crypto from 'crypto';
import express from 'express';
import { z } from 'zod';
import { Category } from '../models/Category.js';
import { Business } from '../models/Business.js';
import { Product } from '../models/Product.js';
import { Customer } from '../models/Customer.js';
import { Enquiry } from '../models/Enquiry.js';
import { Quotation } from '../models/Quotation.js';
import { Order } from '../models/Order.js';
import { Notification } from '../models/Notification.js';
import {
  startEnquiryWorkflow,
  resumeWithCustomerClarification,
  handleCustomerQuotationDecision,
} from '../agents/orchestrator.js';
import { OrderGuardError } from '../agents/orderManagementAgent.js';
import { optionalCustomerAuth } from '../middleware/auth.js';

const router = express.Router();

const enquirySubmitSchema = z.object({
  customerName: z.string().min(2).max(100),
  customerPhone: z.string().max(30).optional().default(''),
  customerEmail: z.string().email().or(z.literal('')).optional().default(''),
  message: z.string().min(3).max(2000),
});

router.get('/categories', async (req, res, next) => {
  try {
    const [categories, businesses] = await Promise.all([
      Category.find().sort({ displayOrder: 1 }).lean(),
      Business.find().select('categories').lean(),
    ]);

    const enriched = categories.map((cat) => {
      const storeCount = businesses.filter((b) => b.categories.includes(cat.slug)).length;
      return { ...cat, storeCount };
    });

    res.json({ categories: enriched });
  } catch (err) {
    next(err);
  }
});

router.get('/discovery', async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    const [categories, allBusinesses] = await Promise.all([
      Category.find().sort({ displayOrder: 1 }).lean(),
      Business.find().sort({ popularityScore: -1, createdAt: -1 }).lean(),
    ]);

    const categoriesWithCounts = categories.map((cat) => ({
      ...cat,
      storeCount: allBusinesses.filter((b) => b.categories.includes(cat.slug)).length,
    }));

    let searchResults = null;
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const [matchingStores, matchingProducts, matchingCategories] = await Promise.all([
        Business.find({
          $or: [{ name: regex }, { description: regex }, { location: regex }, { tagline: regex }],
        }).lean(),
        Product.find({ isActive: true, $or: [{ name: regex }, { category: regex }, { description: regex }] })
          .limit(12)
          .lean(),
        Category.find({ $or: [{ name: regex }, { description: regex }] }).lean(),
      ]);

      // Attach business name to matching products
      const bizMap = new Map(allBusinesses.map((b) => [b.businessId, b.name]));
      searchResults = {
        stores: matchingStores,
        products: matchingProducts.map((p) => ({
          ...p,
          businessName: bizMap.get(p.businessId) || p.businessId,
        })),
        categories: matchingCategories,
      };
    }

    const featuredStores = allBusinesses.filter((b) => b.isFeatured).slice(0, 6);
    const popularStores = [...allBusinesses].sort((a, b) => b.popularityScore - a.popularityScore).slice(0, 6);
    const recentStores = [...allBusinesses]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 6);

    res.json({
      categories: categoriesWithCounts,
      featuredStores,
      popularStores,
      recentStores,
      allStores: allBusinesses,
      searchResults,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/stores', async (req, res, next) => {
  try {
    const { category, q, status } = req.query;
    const filter = {};
    if (category && category !== 'all') {
      filter.categories = category.toLowerCase();
    }
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (q && q.trim()) {
      const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { description: regex }, { location: regex }, { tagline: regex }];
    }

    const stores = await Business.find(filter).sort({ popularityScore: -1, createdAt: -1 }).lean();
    res.json({ stores });
  } catch (err) {
    next(err);
  }
});

router.get('/stores/:businessId', async (req, res, next) => {
  try {
    const { businessId } = req.params;
    const { q, category } = req.query;

    const business = await Business.findOne({ businessId }).lean();
    if (!business) {
      return res.status(404).json({ error: 'Store not found.' });
    }

    const prodFilter = { businessId, isActive: true };
    if (category && category !== 'all') {
      prodFilter.category = category;
    }
    if (q && q.trim()) {
      const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      prodFilter.$or = [{ name: regex }, { description: regex }, { category: regex }];
    }

    const [products, allStoreProducts] = await Promise.all([
      Product.find(prodFilter).sort({ createdAt: 1 }).lean(),
      Product.find({ businessId, isActive: true }).select('category').lean(),
    ]);

    const productCategories = [...new Set(allStoreProducts.map((p) => p.category))];

    res.json({
      business,
      products,
      productCategories,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/stores/:businessId/enquiries', optionalCustomerAuth, async (req, res, next) => {
  try {
    const { businessId } = req.params;
    const business = await Business.findOne({ businessId }).lean();
    if (!business) {
      return res.status(404).json({ error: 'Store not found.' });
    }

    const parsed = enquirySubmitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter your name and enquiry message.', details: parsed.error.flatten() });
    }

    const { customerName, customerPhone, customerEmail, message } = parsed.data;
    const effectiveEmail = (customerEmail || req.customerUser?.email || '').toLowerCase();
    const effectiveName = customerName || req.customerUser?.name;
    const effectivePhone = customerPhone || req.customerUser?.phone || '';

    // Upsert customer strictly within this businessId
    let customer = null;
    if (effectivePhone || effectiveEmail) {
      const query = { businessId };
      if (effectivePhone) query.phone = effectivePhone;
      else query.email = effectiveEmail;
      customer = await Customer.findOne(query);
    }
    if (!customer) {
      customer = await Customer.create({
        businessId,
        name: effectiveName,
        phone: effectivePhone,
        email: effectiveEmail,
        totalEnquiries: 1,
      });
    } else {
      customer.name = effectiveName;
      customer.totalEnquiries += 1;
      customer.lastInteractionAt = new Date();
      await customer.save();
    }

    const trackingToken = crypto.randomBytes(16).toString('hex');
    const enquiry = await Enquiry.create({
      businessId,
      customerUserId: req.customerUser?._id || undefined,
      customerId: customer._id,
      customerName: effectiveName,
      customerPhone: effectivePhone,
      customerEmail: effectiveEmail,
      rawMessage: message,
      conversationHistory: [{ role: 'customer', text: message }],
      status: 'received',
      trackingToken,
    });

    const workflowRun = await startEnquiryWorkflow(enquiry._id);

    res.status(201).json({
      enquiry: workflowRun.enquiry,
      workflow: workflowRun.workflow,
      quotation: workflowRun.enquiry?.quotationId || null,
      result: workflowRun.result,
      error: workflowRun.error || null,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/enquiries/:enquiryId/reply', async (req, res, next) => {
  try {
    const { enquiryId } = req.params;
    const { message, trackingToken } = req.body || {};

    const enquiry = await Enquiry.findById(enquiryId);
    if (!enquiry || (trackingToken && enquiry.trackingToken !== trackingToken)) {
      return res.status(404).json({ error: 'Enquiry not found or invalid token.' });
    }
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Reply message cannot be empty.' });
    }

    const workflowRun = await resumeWithCustomerClarification(enquiry._id, message.trim());
    res.json({
      enquiry: workflowRun.enquiry,
      workflow: workflowRun.workflow,
      quotation: workflowRun.enquiry?.quotationId || null,
      result: workflowRun.result,
      error: workflowRun.error || null,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/enquiries/:enquiryId/status', async (req, res, next) => {
  try {
    const { enquiryId } = req.params;
    const { token } = req.query;
    const enquiry = await Enquiry.findById(enquiryId)
      .populate('workflowId')
      .populate('quotationId')
      .populate('orderId')
      .lean();

    if (!enquiry || !token || enquiry.trackingToken !== token) {
      return res.status(404).json({ error: 'Enquiry not found or invalid tracking token.' });
    }

    res.json({ enquiry });
  } catch (err) {
    next(err);
  }
});

router.get('/quotations/:accessToken', async (req, res, next) => {
  try {
    const { accessToken } = req.params;
    const quotation = await Quotation.findOne({ accessToken }).lean();
    if (!quotation) {
      return res.status(404).json({ error: 'Invalid or expired quotation link.' });
    }

    const [business, enquiry, order] = await Promise.all([
      Business.findOne({ businessId: quotation.businessId })
        .select('businessId name tagline location phone email brandColor status')
        .lean(),
      Enquiry.findById(quotation.enquiryId).populate('workflowId').lean(),
      Order.findOne({ quotationId: quotation._id }).lean(),
    ]);

    res.json({
      quotation,
      business,
      workflow: enquiry?.workflowId || null,
      order: order || null,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/quotations/:accessToken/respond', async (req, res, next) => {
  try {
    const { accessToken } = req.params;
    const { decision } = req.body || {};
    if (!['accept', 'decline'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be "accept" or "decline".' });
    }

    const result = await handleCustomerQuotationDecision({ accessToken, decision });
    res.json(result);
  } catch (err) {
    if (err instanceof OrderGuardError) {
      return res.status(409).json({
        error: err.message,
        code: err.code,
        details: err.details,
      });
    }
    if (
      err.message?.includes('awaiting business owner approval') ||
      err.message?.includes('rejected by the business owner') ||
      err.message?.includes('already declined') ||
      err.message?.includes('Invalid or expired')
    ) {
      return res.status(400).json({ error: err.message, code: 'QUOTATION_STATE_INVALID' });
    }
    return next(err);
  }
});

router.get('/orders/track/:trackingToken', async (req, res, next) => {
  try {
    const { trackingToken } = req.params;
    const order = await Order.findOne({ trackingToken }).lean();
    if (!order) {
      return res.status(404).json({ error: 'Order not found for this tracking link.' });
    }

    const [business, notifications, enquiry] = await Promise.all([
      Business.findOne({ businessId: order.businessId })
        .select('businessId name tagline location phone email brandColor')
        .lean(),
      Notification.find({ orderId: order._id, businessId: order.businessId }).sort({ createdAt: -1 }).lean(),
      Enquiry.findById(order.enquiryId).populate('workflowId').lean(),
    ]);

    res.json({
      order,
      business,
      notifications,
      workflow: enquiry?.workflowId || null,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
