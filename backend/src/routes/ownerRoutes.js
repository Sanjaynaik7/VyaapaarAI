import express from 'express';
import multer from 'multer';
import XLSX from 'xlsx';
import { SalesRecord } from '../models/SalesRecord.js';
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
import { OwnerQueryMessage } from '../models/OwnerQueryMessage.js';
import { ReorderReview } from '../models/ReorderReview.js';
import {
  handleOwnerQuotationDecision,
  resolveShortageAndContinue,
  retryWorkflow,
  retryNotificationOnly,
  runOwnerQueryDesk,
} from '../agents/orchestrator.js';
import { runCustomerFollowUpAgent } from '../agents/followUpAgent.js';
import { logAIActivity } from '../agents/activityLogger.js';
import { getAIConfigStatus } from '../agents/aiClient.js';
import { emitBusinessEvent, emitTrackingEvent } from '../services/socketService.js';
import {
  computeInventoryIntelligence,
  explainInventoryInsights,
  getBusinessAnalytics,
} from '../services/inventoryIntelligenceService.js';
import { getExperienceBasedBusinessAdvice } from '../services/businessAdvisorService.js';
import { getRAGSystemStatus, syncBusinessRAGIndex } from '../services/ragService.js';

const router = express.Router();
// Sales file upload configuration
const salesUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    if (/\.(csv|xlsx|xls)$/i.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV and Excel files are allowed.'));
    }
  },
});

router.use(requireOwnerAuth);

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
      Quotation.countDocuments({
        businessId,
        status: {
          $in: ['pending_approval', 'approved', 'modified_and_approved'],
        },
      }),
      Order.find({ businessId })
        .select('totalAmount status createdAt')
        .lean(),
      Product.find({ businessId, isActive: true }).lean(),
      Workflow.find({ businessId, status: 'completed' })
        .select('automatedDurationMs estimatedManualDurationMs timeSavedMs')
        .lean(),
      AIActivity.find({ businessId })
        .sort({ createdAt: -1 })
        .limit(12)
        .lean(),
      Quotation.countDocuments({
        businessId,
        status: 'pending_approval',
      }),
      Workflow.countDocuments({
        businessId,
        currentStep: 'awaiting_shortage_resolution',
        status: 'paused',
      }),
    ]);

    const confirmedOrders = orders.filter(
      (o) => o.status !== 'cancelled'
    ).length;

    const totalRevenue = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + (o.totalAmount || 0), 0);

    const lowStockProducts = products.filter(
      (p) => p.stock <= p.lowStockThreshold
    );

    const completedCount = completedWorkflows.length;

    const totalAutomatedMs = completedWorkflows.reduce(
      (sum, w) => sum + (w.automatedDurationMs || 0),
      0
    );

    const totalManualMs = completedWorkflows.reduce(
      (sum, w) =>
        sum + (w.estimatedManualDurationMs || 25 * 60 * 1000),
      0
    );

    const totalTimeSavedMs = completedWorkflows.reduce(
      (sum, w) =>
        sum +
        Math.max(
          0,
          w.timeSavedMs ??
          (w.estimatedManualDurationMs || 25 * 60 * 1000) -
          (w.automatedDurationMs || 0)
        ),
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
        avgWorkflowCompletionMs:
          completedCount > 0
            ? Math.round(totalAutomatedMs / completedCount)
            : 0,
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
// Enforce JWT authentication and tenant isolation
router.use(requireOwnerAuth);

// Product validation schema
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

// Dashboard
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
      Quotation.countDocuments({
        businessId,
        status: {
          $in: ['pending_approval', 'approved', 'modified_and_approved'],
        },
      }),
      Order.find({ businessId })
        .select('totalAmount status createdAt')
        .lean(),
      Product.find({ businessId, isActive: true }).lean(),
      Workflow.find({ businessId, status: 'completed' })
        .select('automatedDurationMs estimatedManualDurationMs timeSavedMs')
        .lean(),
      AIActivity.find({ businessId })
        .sort({ createdAt: -1 })
        .limit(12)
        .lean(),
      Quotation.countDocuments({
        businessId,
        status: 'pending_approval',
      }),
      Workflow.countDocuments({
        businessId,
        currentStep: 'awaiting_shortage_resolution',
        status: 'paused',
      }),
    ]);

    // Keep the remaining existing dashboard code here.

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
    const [activities, workflows, notifications, pendingQuotations, shortageWorkflows, failedWorkflows, failedNotifications] =
      await Promise.all([
        AIActivity.find({ businessId }).sort({ createdAt: -1 }).limit(80).lean(),
        Workflow.find({ businessId })
          .populate('enquiryId', 'customerName rawMessage status')
          .sort({ createdAt: -1 })
          .limit(25)
          .lean(),
        Notification.find({ businessId }).sort({ createdAt: -1 }).limit(30).lean(),
        Quotation.find({ businessId, status: 'pending_approval' })
          .select('quotationNumber customerName totalAmount createdAt')
          .sort({ createdAt: -1 })
          .lean(),
        Workflow.find({ businessId, currentStep: 'awaiting_shortage_resolution', status: 'paused' })
          .populate('enquiryId', 'customerName rawMessage')
          .lean(),
        Workflow.find({ businessId, status: 'failed' })
          .populate('enquiryId', 'customerName rawMessage')
          .lean(),
        Notification.find({ businessId, status: 'failed' }).lean(),
      ]);

    const runningWorkflow = workflows.find((w) => w.status === 'running') || null;
    const latestStarted = activities.find((a) => a.eventType === 'agent_started');

    res.json({
      activities,
      workflows,
      notifications,
      pendingApprovals: {
        pendingQuotations,
        shortageWorkflows,
        totalPendingCount: pendingQuotations.length + shortageWorkflows.length,
      },
      recoveryQueue: {
        failedWorkflows,
        failedNotifications,
        totalErrorsCount: failedWorkflows.length + failedNotifications.length,
      },
      activeAgentState: {
        isWorking: Boolean(runningWorkflow),
        currentAgent: runningWorkflow ? latestStarted?.agentName || 'Main Orchestrator' : 'Idle (Standby)',
        currentTask: runningWorkflow
          ? `${runningWorkflow.currentStep.replace(/_/g, ' ')} for ${runningWorkflow.enquiryId?.customerName || 'customer'}`
          : 'Waiting for new customer enquiries, approvals, or owner queries',
        workflowId: runningWorkflow?._id || null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// AI Inventory Intelligence
router.get('/inventory-insights', async (req, res, next) => {
  try {
    const intel = await computeInventoryIntelligence(req.businessId);
    let aiExplanation = null;
    if (req.query.explain !== 'false') {
      aiExplanation = await explainInventoryInsights(req.businessId);
    }
    res.json({ insights: intel, aiExplanation });
  } catch (err) {
    next(err);
  }
});

router.post('/inventory-insights/explain', async (req, res, next) => {
  try {
    const aiExplanation = await explainInventoryInsights(req.businessId);
    res.json({ aiExplanation });
  } catch (err) {
    next(err);
  }
});

router.post('/inventory-insights/reorder-review', async (req, res, next) => {
  try {
    const { productId, status, suggestedQty, note } = req.body || {};
    if (!['pending_review', 'approved_for_manual_po', 'dismissed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid review status.' });
    }
    const product = await Product.findOne({ _id: productId, businessId: req.businessId }).lean();
    if (!product) {
      return res.status(404).json({ error: 'Product not found for your business.' });
    }

    const review = await ReorderReview.findOneAndUpdate(
      { businessId: req.businessId, productId: product._id },
      {
        $set: {
          productName: product.name,
          suggestedQty: Number(suggestedQty) || 0,
          status,
          note: note || '',
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    await logAIActivity({
      businessId: req.businessId,
      agentName: 'Business Owner',
      eventType: 'reorder_reviewed',
      title: `Reorder suggestion for ${product.name} marked "${status.replace(/_/g, ' ')}"`,
      description: `Suggested qty: ${review.suggestedQty}. Inventory stock remains untouched until owner manually updates stock.`,
      severity: 'info',
      isDemoMode: getAIConfigStatus().isDemoMode,
    });

    res.json({ review });
  } catch (err) {
    next(err);
  }
});

// Experience-Based AI Business Advisor
router.get('/advisor', async (req, res, next) => {
  try {
    const advice = await getExperienceBasedBusinessAdvice(req.businessId);
    res.json(advice);
  } catch (err) {
    next(err);
  }
});

router.post('/advisor', async (req, res, next) => {
  try {
    const { focus } = req.body || {};
    const advice = await getExperienceBasedBusinessAdvice(req.businessId, focus || '');
    res.json(advice);
  } catch (err) {
    next(err);
  }
});
// Historical Sales Data Upload (CSV / Excel)
router.post(
  '/sales/upload',
  salesUpload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: 'Please select a CSV or Excel file.',
        });
      }

      const businessId = req.businessId;

      // Read CSV or Excel file from memory
      const workbook = XLSX.read(req.file.buffer, {
        type: 'buffer',
        cellDates: true,
      });

      const firstSheetName = workbook.SheetNames[0];

      if (!firstSheetName) {
        return res.status(400).json({
          error: 'The uploaded file does not contain a worksheet.',
        });
      }

      const worksheet = workbook.Sheets[firstSheetName];

      const rows = XLSX.utils.sheet_to_json(worksheet, {
        defval: '',
        raw: false,
      });

      if (!rows.length) {
        return res.status(400).json({
          error: 'The uploaded file contains no sales records.',
        });
      }

      // Normalize column names so headers can use spaces or underscores.
      const normalizeKey = (key) =>
        String(key)
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');

      const importedRecords = [];
      const rejectedRows = [];

      rows.forEach((row, index) => {
        const normalizedRow = {};

        for (const [key, value] of Object.entries(row)) {
          normalizedRow[normalizeKey(key)] = value;
        }

        const productName =
          normalizedRow.productname ||
          normalizedRow.product ||
          normalizedRow.itemname ||
          normalizedRow.item;

        const quantity = Number(
          normalizedRow.quantity ??
          normalizedRow.qty ??
          ''
        );

        const unitPrice = Number(
          normalizedRow.unitprice ??
          normalizedRow.price ??
          normalizedRow.sellingprice ??
          ''
        );

        const rawDate =
          normalizedRow.saledate ||
          normalizedRow.date ||
          normalizedRow.transactiondate;

        const saleDate = rawDate ? new Date(rawDate) : null;

        if (
          !productName ||
          !Number.isFinite(quantity) ||
          quantity <= 0 ||
          !Number.isFinite(unitPrice) ||
          unitPrice < 0 ||
          !saleDate ||
          Number.isNaN(saleDate.getTime())
        ) {
          rejectedRows.push({
            row: index + 2,
            reason:
              'Missing or invalid product name, quantity, unit price, or sale date.',
          });

          return;
        }

        importedRecords.push({
          businessId,
          productName: String(productName).trim(),
          quantity,
          unitPrice,
          totalAmount: Math.round(quantity * unitPrice * 100) / 100,
          saleDate,
        });
      });

      if (!importedRecords.length) {
        return res.status(400).json({
          error: 'No valid sales records were found.',
          importedCount: 0,
          rejectedCount: rejectedRows.length,
          rejectedRows: rejectedRows.slice(0, 50),
        });
      }

      // Insert records only for the authenticated owner's business.
      const insertedRecords = await SalesRecord.insertMany(
        importedRecords,
        { ordered: false }
      );

      let ragSync;

      try {
        ragSync = await syncBusinessRAGIndex(businessId);
      } catch (ragError) {
        console.error(
          '[Sales Upload] RAG sync failed:',
          ragError.message
        );

        ragSync = {
          synced: false,
          message:
            'Sales data was saved, but RAG indexing failed. Retry RAG sync later.',
        };
      }

      res.status(201).json({
        message: 'Sales data imported successfully.',
        importedCount: insertedRecords.length,
        rejectedCount: rejectedRows.length,
        rejectedRows: rejectedRows.slice(0, 50),
        ragSync,
      });
    } catch (err) {
      next(err);
    }
  }
);
// Owner Query Desk & Genuine RAG
router.get('/query-desk/history', async (req, res, next) => {
  try {
    const [messages, ragStatus] = await Promise.all([
      OwnerQueryMessage.find({ businessId: req.businessId }).sort({ createdAt: 1 }).limit(100).lean(),
      getRAGSystemStatus(req.businessId),
    ]);
    res.json({ messages, ragStatus });
  } catch (err) {
    next(err);
  }
});

router.post('/query-desk/ask', async (req, res, next) => {
  try {
    const { question } = req.body || {};
    if (!question || !String(question).trim()) {
      return res.status(400).json({ error: 'Please enter a question for the Owner Query Desk.' });
    }
    const result = await runOwnerQueryDesk({
      businessId: req.businessId,
      userId: req.user._id,
      question: String(question).trim(),
    });
    const ragStatus = await getRAGSystemStatus(req.businessId);
    res.json({ ...result, ragStatus });
  } catch (err) {
    next(err);
  }
});

router.delete('/query-desk/history', async (req, res, next) => {
  try {
    await OwnerQueryMessage.deleteMany({ businessId: req.businessId });
    res.json({ cleared: true });
  } catch (err) {
    next(err);
  }
});

router.get('/rag/status', async (req, res, next) => {
  try {
    const status = await getRAGSystemStatus(req.businessId);
    res.json({ status });
  } catch (err) {
    next(err);
  }
});

router.post('/rag/sync', async (req, res, next) => {
  try {
    const { forceReembed } = req.body || {};
    const result = await syncBusinessRAGIndex(req.businessId, { forceReembed: Boolean(forceReembed) });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Business Analytics
router.get('/analytics', async (req, res, next) => {
  try {
    const analytics = await getBusinessAnalytics(req.businessId);
    res.json({ analytics });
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
      'businessExperience',
      'country',
      'state',
      'city',
      'pinCode',
      'mainGoal',
    ];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    if (!updates.location && (updates.city || updates.state || updates.country)) {
      const current = await Business.findOne({ businessId: req.businessId }).lean();
      const city = updates.city ?? current?.city;
      const state = updates.state ?? current?.state;
      const country = updates.country ?? current?.country;
      const derived = [city, state, country].filter((x) => x && x.trim()).join(', ');
      if (derived) updates.location = derived;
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
