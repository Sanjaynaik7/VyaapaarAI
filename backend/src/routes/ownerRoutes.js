import express from 'express';
import { z } from 'zod';
import { requireOwnerAuth } from '../middleware/auth.js';
import { Business } from '../models/Business.js';
import { Product } from '../models/Product.js';
import { Enquiry } from '../models/Enquiry.js';
import { Quotation } from '../models/Quotation.js';
import { Order } from '../models/Order.js';
import { Workflow } from '../models/Workflow.js';
import { AIActivity } from '../models/AIActivity.js';
import { Notification } from '../models/Notification.js';
import {
  handleOwnerQuotationDecision,
  resolveShortageAndContinue,
  retryWorkflow,
  retryNotificationOnly,
} from '../agents/orchestrator.js';
import { runCustomerFollowUpAgent } from '../agents/followUpAgent.js';
import { logAIActivity } from '../agents/activityLogger.js';
import { getAIConfigStatus } from '../agents/aiClient.js';
import { emitBusinessEvent, emitTrackingEvent } from '../services/socketService.js';

const router = express.Router();

// Enforce JWT authentication and tenant isolation for every owner route
router.use(requireOwnerAuth);

const productSchema = z.object({
  name: z.string().min(1).max(120),
  sku: z.string().max(40).optional().default(''),
  category: z.string().min(1).max(80),
  description: z.string().max(500).optional().default(''),
  price: z.coerce.number().min(0),
  stock: z.coerce.number().int().min(0),
  lowStockThreshold: z.coerce.number().int().min(0).default(5),
  unit: z.string().max(30).optional().default('piece'),
  imageUrl: z.string().max(500).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

router.get('/dashboard', async (req, res, next) => {
  try {
    const businessId = req.businessId;

    const [
      business,
      totalEnquiries,
      pendingQuotations,
      orders,
      products,
      completedWorkflows,
      recentActivities,
      pendingApprovalsCount,
      shortagePendingCount,
    ] = await Promise.all([
      Business.findOne({ businessId }).lean(),
      Enquiry.countDocuments({ businessId }),
      Quotation.countDocuments({ businessId, status: { $in: ['pending_approval', 'approved', 'modified_and_approved'] } }),
      Order.find({ businessId }).select('totalAmount status createdAt').lean(),
      Product.find({ businessId, isActive: true }).lean(),
      Workflow.find({ businessId, status: 'completed' }).select('automatedDurationMs estimatedManualDurationMs timeSavedMs').lean(),
      AIActivity.find({ businessId }).sort({ createdAt: -1 }).limit(12).lean(),
      Quotation.countDocuments({ businessId, status: 'pending_approval' }),
      Workflow.countDocuments({ businessId, currentStep: 'awaiting_shortage_resolution', status: 'paused' }),
    ]);

    const confirmedOrders = orders.filter((o) => o.status !== 'cancelled').length;
    const totalRevenue = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + (o.totalAmount || 0), 0);

    const lowStockProducts = products.filter((p) => p.stock <= p.lowStockThreshold);

    const completedCount = completedWorkflows.length;
    const totalAutomatedMs = completedWorkflows.reduce((sum, w) => sum + (w.automatedDurationMs || 0), 0);
    const totalManualMs = completedWorkflows.reduce(
      (sum, w) => sum + (w.estimatedManualDurationMs || 25 * 60 * 1000),
      0
    );
    const totalTimeSavedMs = completedWorkflows.reduce(
      (sum, w) => sum + Math.max(0, w.timeSavedMs ?? (w.estimatedManualDurationMs || 25 * 60 * 1000) - (w.automatedDurationMs || 0)),
      0
    );

    res.json({
      business,
      metrics: {
        totalEnquiries,
        pendingQuotations,
        confirmedOrders,
        totalRevenue,
        lowStockCount: lowStockProducts.length,
        totalProducts: products.length,
        pendingApprovalsCount,
        shortagePendingCount,
        completedWorkflowsCount: completedCount,
        avgWorkflowCompletionMs: completedCount > 0 ? Math.round(totalAutomatedMs / completedCount) : 0,
        totalManualBenchmarkMs: totalManualMs,
        totalTimeSavedMs,
      },
      lowStockProducts,
      recentActivities,
    });
  } catch (err) {
    next(err);
  }
});

// Inventory CRUD (tenant isolated)
router.get('/products', async (req, res, next) => {
  try {
    const businessId = req.businessId;
    const { q, filter, category } = req.query;
    const query = { businessId };

    if (category && category !== 'all') {
      query.category = category;
    }
    if (q && q.trim()) {
      const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ name: regex }, { sku: regex }, { category: regex }];
    }

    let products = await Product.find(query).sort({ createdAt: -1 }).lean();

    if (filter === 'low_stock') {
      products = products.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold);
    } else if (filter === 'out_of_stock') {
      products = products.filter((p) => p.stock === 0);
    } else if (filter === 'available') {
      products = products.filter((p) => p.stock > p.lowStockThreshold);
    }

    res.json({ products });
  } catch (err) {
    next(err);
  }
});

router.post('/products', async (req, res, next) => {
  try {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid product data.', details: parsed.error.flatten() });
    }
    const product = await Product.create({
      ...parsed.data,
      businessId: req.businessId,
    });
    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
});

router.put('/products/:id', async (req, res, next) => {
  try {
    const parsed = productSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid product update.', details: parsed.error.flatten() });
    }
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, businessId: req.businessId },
      { $set: parsed.data },
      { new: true }
    );
    if (!product) {
      return res.status(404).json({ error: 'Product not found for your business.' });
    }
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    const deleted = await Product.findOneAndDelete({ _id: req.params.id, businessId: req.businessId });
    if (!deleted) {
      return res.status(404).json({ error: 'Product not found for your business.' });
    }
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Enquiries
router.get('/enquiries', async (req, res, next) => {
  try {
    const enquiries = await Enquiry.find({ businessId: req.businessId })
      .populate('workflowId')
      .populate('quotationId')
      .populate('orderId')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ enquiries });
  } catch (err) {
    next(err);
  }
});

// Quotations
router.get('/quotations', async (req, res, next) => {
  try {
    const quotations = await Quotation.find({ businessId: req.businessId })
      .populate('enquiryId', 'rawMessage status')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ quotations });
  } catch (err) {
    next(err);
  }
});

// Approval Centre aggregate
router.get('/approvals', async (req, res, next) => {
  try {
    const businessId = req.businessId;
    const [pendingQuotations, shortageWorkflows, failedWorkflows, failedNotifications, products] = await Promise.all([
      Quotation.find({ businessId, status: 'pending_approval' }).populate('enquiryId').sort({ createdAt: -1 }).lean(),
      Workflow.find({ businessId, currentStep: 'awaiting_shortage_resolution', status: 'paused' })
        .populate('enquiryId')
        .sort({ createdAt: -1 })
        .lean(),
      Workflow.find({ businessId, status: 'failed' }).populate('enquiryId').sort({ createdAt: -1 }).lean(),
      Notification.find({ businessId, status: 'failed' }).populate('orderId').sort({ createdAt: -1 }).lean(),
      Product.find({ businessId, isActive: true }).select('name price stock unit category').lean(),
    ]);

    res.json({
      pendingQuotations,
      shortageWorkflows,
      failedWorkflows,
      failedNotifications,
      catalogProducts: products,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/quotations/:id/decision', async (req, res, next) => {
  try {
    const { decision, discountType, discountValue, itemsOverride, ownerNotes, rejectionReason } = req.body || {};
    if (!['approve', 'modify', 'reject'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be "approve", "modify", or "reject".' });
    }

    const result = await handleOwnerQuotationDecision({
      businessId: req.businessId,
      quotationId: req.params.id,
      decision,
      discountType,
      discountValue,
      itemsOverride,
      ownerNotes,
      rejectionReason,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/workflows/:id/resolve-shortage', async (req, res, next) => {
  try {
    const { resolutionType, adjustedItems } = req.body || {};
    const result = await resolveShortageAndContinue({
      businessId: req.businessId,
      workflowId: req.params.id,
      resolutionType: resolutionType || 'restock_and_retry',
      adjustedItems: adjustedItems || [],
    });
    res.json(result);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

router.post('/workflows/:id/retry', async (req, res, next) => {
  try {
    const result = await retryWorkflow(req.params.id, req.businessId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Orders
router.get('/orders', async (req, res, next) => {
  try {
    const orders = await Order.find({ businessId: req.businessId }).sort({ createdAt: -1 }).lean();
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

router.patch('/orders/:id/status', async (req, res, next) => {
  try {
    const { status, note } = req.body || {};
    if (!['confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }

    const order = await Order.findOne({ _id: req.params.id, businessId: req.businessId });
    if (!order) {
      return res.status(404).json({ error: 'Order not found for your business.' });
    }

    order.status = status;
    order.statusHistory.push({
      status,
      note: note || `Order marked as ${status} by business owner.`,
    });
    await order.save();

    const notifRes = await runCustomerFollowUpAgent({
      businessId: req.businessId,
      order,
      eventKind: 'order_status_updated',
    });

    await logAIActivity({
      businessId: req.businessId,
      enquiryId: order.enquiryId,
      agentName: 'Customer Follow-up Agent',
      eventType: notifRes.success ? 'notification_sent' : 'notification_failed',
      title: `Order ${order.orderNumber} updated to "${status}"`,
      description: notifRes.success ? notifRes.notification.message : notifRes.error,
      severity: notifRes.success ? 'info' : 'error',
      isDemoMode: getAIConfigStatus().isDemoMode,
    });

    emitBusinessEvent(req.businessId, 'order_updated', order);
    if (order.trackingToken) {
      emitTrackingEvent(order.trackingToken, 'order_updated', order);
    }

    res.json({ order, notificationResult: notifRes });
  } catch (err) {
    next(err);
  }
});

// AI Activity Centre & Notifications
router.get('/activities', async (req, res, next) => {
  try {
    const businessId = req.businessId;
    const [activities, workflows, notifications] = await Promise.all([
      AIActivity.find({ businessId }).sort({ createdAt: -1 }).limit(80).lean(),
      Workflow.find({ businessId }).populate('enquiryId', 'customerName rawMessage status').sort({ createdAt: -1 }).limit(20).lean(),
      Notification.find({ businessId }).sort({ createdAt: -1 }).limit(30).lean(),
    ]);
    res.json({ activities, workflows, notifications });
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/:id/retry', async (req, res, next) => {
  try {
    const result = await retryNotificationOnly({
      businessId: req.businessId,
      notificationId: req.params.id,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Business Settings
router.get('/settings', async (req, res, next) => {
  try {
    const business = await Business.findOne({ businessId: req.businessId }).lean();
    res.json({ business });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', async (req, res, next) => {
  try {
    const allowed = [
      'name',
      'tagline',
      'description',
      'categories',
      'location',
      'address',
      'phone',
      'email',
      'brandColor',
      'status',
      'manualBenchmarkMinutes',
    ];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    const business = await Business.findOneAndUpdate(
      { businessId: req.businessId },
      { $set: updates },
      { new: true, runValidators: true }
    );
    res.json({ business });
  } catch (err) {
    next(err);
  }
});

export default router;
