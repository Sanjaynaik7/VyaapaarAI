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
import { HistoricalSale } from '../models/HistoricalSale.js';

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

// ============================================================
// Historical Sales Data API (Owner-only, Business-scoped)
// ============================================================

// Validation schema for single historical sale
const historicalSaleSchema = z.object({
  productId: z.string().min(1, 'productId is required'),
  quantity: z.coerce.number().int().min(1, 'quantity must be at least 1'),
  unitPrice: z.coerce.number().min(0, 'unitPrice must be >= 0'),
  purchaseCost: z.coerce.number().min(0, 'purchaseCost must be >= 0').optional().default(0),
  saleDate: z.coerce.date().refine((d) => !isNaN(d.getTime()) && d <= new Date(), {
    message: 'saleDate must be a valid date not in the future',
  }),
  customerName: z.string().trim().max(100).optional().default(''),
  customerPhone: z.string().trim().max(30).optional().default(''),
  customerCategory: z.string().trim().max(50).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  source: z.enum(['manual', 'csv', 'pos']).optional().default('manual'),
  storeId: z.string().trim().max(50).optional().default('main'),
});

// POST /api/owner/historical-sales - Create single historical sale record
router.post('/historical-sales', async (req, res, next) => {
  try {
    const parsed = historicalSaleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid historical sale data.', details: parsed.error.flatten() });
    }

    const { productId, quantity, unitPrice, purchaseCost, saleDate, customerName, customerPhone, customerCategory, notes, source, storeId } = parsed.data;

    // Verify product belongs to this business
    const product = await Product.findOne({ _id: productId, businessId: req.businessId });
    if (!product) {
      return res.status(404).json({ error: 'Product not found for your business.' });
    }

    const totalAmount = Math.round(quantity * unitPrice * 100) / 100;
    const totalCost = purchaseCost ? Math.round(purchaseCost * quantity * 100) / 100 : 0;

    const sale = await HistoricalSale.create({
      businessId: req.businessId,
      storeId: storeId || 'main',
      productId,
      productName: product.name,
      sku: product.sku,
      productCategory: product.category,
      quantity,
      unitPrice,
      purchaseCost: purchaseCost || 0,
      totalAmount,
      totalCost,
      saleDate,
      customerName,
      customerPhone,
      customerCategory,
      source,
      notes,
      createdBy: req.user._id,
    });

    // Trigger RAG sync in background (non-blocking)
    syncBusinessRAGIndex(req.businessId).catch((err) =>
      console.error('[HistoricalSale] RAG sync failed:', err.message)
    );

    await logAIActivity({
      businessId: req.businessId,
      agentName: 'Business Owner',
      eventType: 'historical_sale_created',
      title: `Historical sale added: ${product.name} (${quantity} x ₹${unitPrice})`,
      description: `Manual entry for ${formatDate(saleDate)}. Total: ₹${totalAmount}.`,
      severity: 'info',
      isDemoMode: getAIConfigStatus().isDemoMode,
    });

    res.status(201).json({ sale });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Duplicate historical sale record detected.' });
    }
    next(err);
  }
});

// POST /api/owner/historical-sales/bulk - Bulk import via CSV or Excel
router.post('/historical-sales/bulk', salesUpload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please select a CSV or Excel file.' });
    }

    const allowedExtensions = /\.(csv|xlsx|xls)$/i;
    if (!req.file.originalname.match(allowedExtensions)) {
      return res.status(400).json({ error: 'Only CSV and Excel (.xlsx, .xls) files are allowed for bulk import.' });
    }

    const businessId = req.businessId;

    // Parse file from memory (supports both CSV and Excel)
    const workbook = XLSX.read(req.file.buffer, {
      type: 'buffer',
      cellDates: true,
    });

    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return res.status(400).json({ error: 'The uploaded file does not contain a worksheet.' });
    }

    const worksheet = workbook.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json(worksheet, { defval: '', raw: false });

    if (!rows.length) {
      return res.status(400).json({ error: 'The uploaded file contains no sales records.' });
    }

    // Normalize column names
    const normalizeKey = (key) =>
      String(key).trim().toLowerCase().replace(/[^a-z0-9]/g, '');

    // Load products for this business for validation
    const products = await Product.find({ businessId, isActive: true }).lean();
    const productMap = new Map();
    for (const p of products) {
      productMap.set(p.name.toLowerCase().trim(), p);
      if (p.sku) productMap.set(p.sku.toLowerCase().trim(), p);
    }

    const validRecords = [];
    const errors = [];

    rows.forEach((row, index) => {
      const rowNum = index + 2; // 1-based, accounting for header
      const normalizedRow = {};
      for (const [key, value] of Object.entries(row)) {
        normalizedRow[normalizeKey(key)] = value;
      }

      // Required fields - support multiple column name variations
      const productName =
        normalizedRow.productname ||
        normalizedRow.product ||
        normalizedRow.itemname ||
        normalizedRow.item;

      const sku = normalizedRow.sku || normalizedRow.productid || normalizedRow.product_id || '';

      // Support various column name formats for quantity
      const quantity = Number(
        normalizedRow.quantity ??
        normalizedRow.qty ??
        normalizedRow.unitssold ??
        normalizedRow.units ??
        normalizedRow.sold ??
        ''
      );

      // Support various column name formats for unit price
      const unitPrice = Number(
        normalizedRow.unitprice ??
        normalizedRow.price ??
        normalizedRow.sellingprice ??
        normalizedRow.unitpriceinr ??
        normalizedRow.unitpriceinr ??
        ''
      );

      const purchaseCost = Number(normalizedRow.purchasecost ?? normalizedRow.cost ?? normalizedRow.purchase_cost ?? 0);

      // Support various date formats including Month column
      const rawDate =
        normalizedRow.saledate ||
        normalizedRow.date ||
        normalizedRow.transactiondate ||
        normalizedRow.month ||
        normalizedRow.salemonth;

      // Optional fields
      const customerName = normalizedRow.customername || normalizedRow.customern || normalizedRow.clientname || '';
      const customerPhone = normalizedRow.customerphone || normalizedRow.customerph || normalizedRow.phone || '';
      const customerCategory = normalizedRow.customercategory || normalizedRow.customertype || normalizedRow.clientcategory || '';
      const storeId = normalizedRow.storeid || normalizedRow.store || normalizedRow.store_id || 'main';
      const notes = normalizedRow.notes || normalizedRow.note || normalizedRow.remarks || '';

      // Validate required fields
      if (!productName && !sku) {
        errors.push({ row: rowNum, field: 'product_name', message: 'Missing required field: product_name or sku' });
        return;
      }
      if (!Number.isFinite(quantity) || quantity < 1) {
        errors.push({ row: rowNum, field: 'quantity', message: 'Invalid or missing quantity (must be >= 1)' });
        return;
      }
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        errors.push({ row: rowNum, field: 'unit_price', message: 'Invalid or missing unit_price (must be >= 0)' });
        return;
      }
      if (!Number.isFinite(purchaseCost) || purchaseCost < 0) {
        errors.push({ row: rowNum, field: 'purchase_cost', message: 'Invalid purchase_cost (must be >= 0)' });
        return;
      }
      if (!rawDate) {
        errors.push({ row: rowNum, field: 'sale_date', message: 'Missing required field: sale_date' });
        return;
      }

      // Parse date - accept YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, and Month formats like "January 2024"
      let saleDate;
      const dateStr = String(rawDate).trim();
      const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const dmyMatch = dateStr.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/);
      const monthYearMatch = dateStr.match(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})$/i);

      if (isoMatch) {
        saleDate = new Date(`${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`);
      } else if (dmyMatch) {
        saleDate = new Date(`${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`);
      } else if (monthYearMatch) {
        // Convert month name to number and use 1st day of month
        const monthNames = {
          jan: 1, february: 2, feb: 2, mar: 3, march: 3, apr: 4, april: 4,
          may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
          sep: 9, september: 9, sept: 9, oct: 10, october: 10,
          nov: 11, november: 11, dec: 12, december: 12
        };
        const monthStr = monthYearMatch[1].toLowerCase();
        const monthNum = monthNames[monthStr];
        if (monthNum) {
          saleDate = new Date(`${monthYearMatch[2]}-${String(monthNum).padStart(2, '0')}-01`);
        } else {
          saleDate = new Date(dateStr); // fallback
        }
      } else {
        saleDate = new Date(dateStr); // fallback
      }

      if (!saleDate || Number.isNaN(saleDate.getTime()) || saleDate > new Date()) {
        errors.push({ row: rowNum, field: 'sale_date', message: 'Invalid sale_date format or future date. Use YYYY-MM-DD, DD/MM/YYYY, or Month YYYY (e.g., January 2024).' });
        return;
      }

      // Find matching product - by SKU first, then by name
      let product = null;
      if (sku) {
        product = productMap.get(String(sku).toLowerCase().trim());
      }
      if (!product && productName) {
        product = productMap.get(String(productName).toLowerCase().trim());
      }
      if (!product) {
        errors.push({ row: rowNum, field: 'product_name', message: `Product not found in your business catalog: "${sku || productName}"` });
        return;
      }

      const totalAmount = Math.round(quantity * unitPrice * 100) / 100;
      const totalCost = purchaseCost > 0 ? Math.round(purchaseCost * quantity * 100) / 100 : 0;

      validRecords.push({
        businessId,
        storeId: String(storeId).trim() || 'main',
        productId: product._id,
        productName: product.name,
        sku: product.sku,
        productCategory: product.category,
        quantity,
        unitPrice,
        purchaseCost,
        totalAmount,
        totalCost,
        saleDate,
        customerName: String(customerName).trim(),
        customerPhone: String(customerPhone).trim(),
        customerCategory: String(customerCategory).trim(),
        notes: String(notes).trim(),
        source: 'csv',
        createdBy: req.user._id,
      });
    });

    if (!validRecords.length) {
      return res.status(400).json({
        error: 'No valid sales records found in the file.',
        importedCount: 0,
        failedCount: errors.length,
        errors: errors.slice(0, 100),
      });
    }

    // Transactional insert - all or nothing
    let insertedRecords = [];
    try {
      insertedRecords = await HistoricalSale.insertMany(validRecords, { ordered: true });
    } catch (insertErr) {
      // Check for duplicates
      if (insertErr.code === 11000) {
        errors.push({ row: 'batch', field: '_id', message: 'Duplicate records detected. Import aborted.' });
      } else {
        errors.push({ row: 'batch', field: '_id', message: insertErr.message });
      }
      return res.status(400).json({
        error: 'Bulk import failed.',
        importedCount: 0,
        failedCount: validRecords.length,
        errors: errors.slice(0, 100),
      });
    }

    // Trigger RAG sync in background
    syncBusinessRAGIndex(businessId).catch((err) =>
      console.error('[HistoricalSale Bulk] RAG sync failed:', err.message)
    );

    await logAIActivity({
      businessId,
      agentName: 'Business Owner',
      eventType: 'historical_sales_bulk_imported',
      title: `Bulk historical sales import: ${insertedRecords.length} records`,
      description: `${req.file.originalname} import completed. ${errors.length} rows had errors.`,
      severity: errors.length > 0 ? 'warning' : 'success',
      isDemoMode: getAIConfigStatus().isDemoMode,
    });

    res.status(201).json({
      message: 'Historical sales imported successfully.',
      importedCount: insertedRecords.length,
      failedCount: errors.length,
      errors: errors.slice(0, 100),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/owner/historical-sales - List historical sales (paginated, filterable)
router.get('/historical-sales', async (req, res, next) => {
  try {
    const businessId = req.businessId;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter = { businessId };

    // Date range filter
    if (req.query.startDate || req.query.endDate) {
      filter.saleDate = {};
      if (req.query.startDate) filter.saleDate.$gte = new Date(req.query.startDate);
      if (req.query.endDate) filter.saleDate.$lte = new Date(req.query.endDate);
    }

    // Product filter
    if (req.query.productId) {
      filter.productId = req.query.productId;
    }

    // Store filter
    if (req.query.storeId) {
      filter.storeId = req.query.storeId;
    }

    // Category filter
    if (req.query.category) {
      filter.productCategory = req.query.category;
    }

    // Source filter
    if (req.query.source && ['manual', 'csv', 'pos'].includes(req.query.source)) {
      filter.source = req.query.source;
    }

    const [sales, total] = await Promise.all([
      HistoricalSale.find(filter)
        .sort({ saleDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      HistoricalSale.countDocuments(filter),
    ]);

    res.json({
      sales,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/owner/historical-sales/stats - Summary statistics for the business
router.get('/historical-sales/stats', async (req, res, next) => {
  try {
    const businessId = req.businessId;

    const stats = await HistoricalSale.aggregate([
      { $match: { businessId } },
      {
        $group: {
          _id: null,
          totalRecords: { $sum: 1 },
          totalQuantity: { $sum: '$quantity' },
          totalRevenue: { $sum: '$totalAmount' },
          totalCost: { $sum: '$totalCost' },
          avgOrderValue: { $avg: '$totalAmount' },
          uniqueProducts: { $addToSet: '$productId' },
          uniqueStores: { $addToSet: '$storeId' },
          uniqueCategories: { $addToSet: '$productCategory' },
          dateRange: { $push: '$saleDate' },
          sources: { $push: '$source' },
        },
      },
    ]);

    let result = {
      totalRecords: 0,
      totalQuantity: 0,
      totalRevenue: 0,
      totalCost: 0,
      grossProfit: 0,
      profitMargin: 0,
      avgOrderValue: 0,
      uniqueProductsCount: 0,
      uniqueStoresCount: 0,
      uniqueCategoriesCount: 0,
      earliestDate: null,
      latestDate: null,
      sourceBreakdown: { manual: 0, csv: 0, pos: 0 },
    };

    if (stats.length > 0) {
      const s = stats[0];
      const dates = s.dateRange.filter((d) => d).sort((a, b) => a - b);
      const grossProfit = Math.round((s.totalRevenue - s.totalCost) * 100) / 100;
      const profitMargin = s.totalRevenue > 0 ? Math.round((grossProfit / s.totalRevenue) * 10000) / 100 : 0;
      result = {
        totalRecords: s.totalRecords,
        totalQuantity: s.totalQuantity,
        totalRevenue: Math.round(s.totalRevenue * 100) / 100,
        totalCost: Math.round(s.totalCost * 100) / 100,
        grossProfit,
        profitMargin,
        avgOrderValue: Math.round((s.avgOrderValue || 0) * 100) / 100,
        uniqueProductsCount: s.uniqueProducts.length,
        uniqueStoresCount: s.uniqueStores.length,
        uniqueCategoriesCount: s.uniqueCategories.length,
        earliestDate: dates.length > 0 ? dates[0] : null,
        latestDate: dates.length > 0 ? dates[dates.length - 1] : null,
        sourceBreakdown: s.sources.reduce((acc, src) => {
          acc[src] = (acc[src] || 0) + 1;
          return acc;
        }, { manual: 0, csv: 0, pos: 0 }),
      };
    }

    // Monthly breakdown
    const monthlyStats = await HistoricalSale.aggregate([
      { $match: { businessId } },
      {
        $group: {
          _id: { year: { $year: '$saleDate' }, month: { $month: '$saleDate' } },
          revenue: { $sum: '$totalAmount' },
          cost: { $sum: '$totalCost' },
          quantity: { $sum: '$quantity' },
          records: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': -1, '_id.month': -1 } },
      { $limit: 12 },
    ]);

    result.monthlyBreakdown = monthlyStats.map((m) => {
      const profit = Math.round((m.revenue - m.cost) * 100) / 100;
      const margin = m.revenue > 0 ? Math.round((profit / m.revenue) * 10000) / 100 : 0;
      return {
        year: m._id.year,
        month: m._id.month,
        revenue: Math.round(m.revenue * 100) / 100,
        cost: Math.round(m.cost * 100) / 100,
        profit,
        profitMargin: margin,
        quantity: m.quantity,
        records: m.records,
      };
    });

    // Store breakdown
    const storeStats = await HistoricalSale.aggregate([
      { $match: { businessId } },
      {
        $group: {
          _id: '$storeId',
          revenue: { $sum: '$totalAmount' },
          cost: { $sum: '$totalCost' },
          quantity: { $sum: '$quantity' },
          records: { $sum: 1 },
        },
      },
      { $sort: { revenue: -1 } },
    ]);

    result.storeBreakdown = storeStats.map((s) => {
      const profit = Math.round((s.revenue - s.cost) * 100) / 100;
      const margin = s.revenue > 0 ? Math.round((profit / s.revenue) * 10000) / 100 : 0;
      return {
        storeId: s._id,
        revenue: Math.round(s.revenue * 100) / 100,
        cost: Math.round(s.cost * 100) / 100,
        profit,
        profitMargin: margin,
        quantity: s.quantity,
        records: s.records,
      };
    });

    // Category breakdown
    const categoryStats = await HistoricalSale.aggregate([
      { $match: { businessId } },
      {
        $group: {
          _id: '$productCategory',
          revenue: { $sum: '$totalAmount' },
          quantity: { $sum: '$quantity' },
          records: { $sum: 1 },
        },
      },
      { $sort: { revenue: -1 } },
    ]);

    result.categoryBreakdown = categoryStats.map((c) => ({
      category: c._id || 'Uncategorized',
      revenue: Math.round(c.revenue * 100) / 100,
      quantity: c.quantity,
      records: c.records,
    }));

    // Top products
    const topProducts = await HistoricalSale.aggregate([
      { $match: { businessId } },
      {
        $group: {
          _id: { productId: '$productId', productName: '$productName', sku: '$sku' },
          revenue: { $sum: '$totalAmount' },
          quantity: { $sum: '$quantity' },
          records: { $sum: 1 },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: 10 },
    ]);

    result.topProducts = topProducts.map((p) => ({
      productId: p._id.productId,
      productName: p._id.productName,
      sku: p._id.sku,
      revenue: Math.round(p.revenue * 100) / 100,
      quantity: p.quantity,
      records: p.records,
    }));

    res.json({ stats: result });
  } catch (err) {
    next(err);
  }
});

// GET /api/owner/historical-sales/template - Download Excel template
router.get('/historical-sales/template', async (req, res, next) => {
  try {
    const templateHeaders = [
      'date',
      'product_name',
      'sku',
      'quantity',
      'unit_price',
      'purchase_cost',
      'customer_name',
      'customer_phone',
      'customer_category',
      'store_id',
      'notes',
    ];

    // Include example rows
    const exampleRows = [
      ['2024-01-15', 'Wireless Earphones', 'ABC-EAR-01', '10', '500', '300', 'Rahul Verma', '+91 98111 55443', 'Walk-in', 'main', 'Walk-in customer'],
      ['2024-01-16', 'USB-C 65W Fast Charger', 'ABC-CHG-02', '5', '799', '450', 'Priya Sharma', '+91 98222 66554', 'Online', 'main', ''],
      ['2024-01-17', 'Tempered Glass Screen Guard', 'ABC-GLS-04', '20', '199', '80', '', '', '', 'main', 'Bulk order'],
    ];

    const csvContent = [
      templateHeaders.join(','),
      ...exampleRows.map((row) => row.map((cell) => `"${cell}"`).join(',')),
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="historical_sales_template.csv"');
    res.send(csvContent);
  } catch (err) {
    next(err);
  }
});

// GET /api/owner/historical-sales/:id - Get single record
router.get('/historical-sales/:id', async (req, res, next) => {
  try {
    const sale = await HistoricalSale.findOne({
      _id: req.params.id,
      businessId: req.businessId,
    }).lean();

    if (!sale) {
      return res.status(404).json({ error: 'Historical sale record not found.' });
    }

    res.json({ sale });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/owner/historical-sales/:id - Update record
router.patch('/historical-sales/:id', async (req, res, next) => {
  try {
    const allowedFields = [
      'quantity', 'unitPrice', 'purchaseCost', 'saleDate',
      'customerName', 'customerPhone', 'customerCategory',
      'notes', 'source', 'storeId'
    ];
    const updates = {};

    for (const key of allowedFields) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    // Validate quantity
    if (updates.quantity !== undefined) {
      updates.quantity = Number(updates.quantity);
      if (!Number.isInteger(updates.quantity) || updates.quantity < 1) {
        return res.status(400).json({ error: 'quantity must be an integer >= 1' });
      }
    }

    // Validate unitPrice
    if (updates.unitPrice !== undefined) {
      updates.unitPrice = Number(updates.unitPrice);
      if (!Number.isFinite(updates.unitPrice) || updates.unitPrice < 0) {
        return res.status(400).json({ error: 'unitPrice must be a number >= 0' });
      }
    }

    // Validate purchaseCost
    if (updates.purchaseCost !== undefined) {
      updates.purchaseCost = Number(updates.purchaseCost);
      if (!Number.isFinite(updates.purchaseCost) || updates.purchaseCost < 0) {
        return res.status(400).json({ error: 'purchaseCost must be a number >= 0' });
      }
    }

    // Validate saleDate
    if (updates.saleDate !== undefined) {
      const saleDate = new Date(updates.saleDate);
      if (Number.isNaN(saleDate.getTime()) || saleDate > new Date()) {
        return res.status(400).json({ error: 'saleDate must be a valid date not in the future' });
      }
      updates.saleDate = saleDate;
    }

    // Validate source
    if (updates.source !== undefined && !['manual', 'csv', 'pos'].includes(updates.source)) {
      return res.status(400).json({ error: 'source must be one of: manual, csv, pos' });
    }

    // Recalculate totalAmount and totalCost if quantity, unitPrice, or purchaseCost changed
    const existing = await HistoricalSale.findOne({ _id: req.params.id, businessId: req.businessId }).lean();
    if (!existing) {
      return res.status(404).json({ error: 'Historical sale record not found.' });
    }

    const finalQuantity = updates.quantity ?? existing.quantity;
    const finalUnitPrice = updates.unitPrice ?? existing.unitPrice;
    const finalPurchaseCost = updates.purchaseCost !== undefined ? updates.purchaseCost : (existing.purchaseCost || 0);
    updates.totalAmount = Math.round(finalQuantity * finalUnitPrice * 100) / 100;
    updates.totalCost = finalPurchaseCost > 0 ? Math.round(finalQuantity * finalPurchaseCost * 100) / 100 : 0;

    const updated = await HistoricalSale.findOneAndUpdate(
      { _id: req.params.id, businessId: req.businessId },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Historical sale record not found.' });
    }

    // Trigger RAG sync in background
    syncBusinessRAGIndex(req.businessId).catch((err) =>
      console.error('[HistoricalSale Update] RAG sync failed:', err.message)
    );

    await logAIActivity({
      businessId: req.businessId,
      agentName: 'Business Owner',
      eventType: 'historical_sale_updated',
      title: `Historical sale updated: ${updated.productName}`,
      description: `Updated fields: ${Object.keys(updates).join(', ')}`,
      severity: 'info',
      isDemoMode: getAIConfigStatus().isDemoMode,
    });

    res.json({ sale: updated });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Duplicate historical sale record after update.' });
    }
    next(err);
  }
});

// DELETE /api/owner/historical-sales/:id - Delete record
router.delete('/historical-sales/:id', async (req, res, next) => {
  try {
    const deleted = await HistoricalSale.findOneAndDelete({
      _id: req.params.id,
      businessId: req.businessId,
    });

    if (!deleted) {
      return res.status(404).json({ error: 'Historical sale record not found.' });
    }

    // Trigger RAG sync in background
    syncBusinessRAGIndex(req.businessId).catch((err) =>
      console.error('[HistoricalSale Delete] RAG sync failed:', err.message)
    );

    await logAIActivity({
      businessId: req.businessId,
      agentName: 'Business Owner',
      eventType: 'historical_sale_deleted',
      title: `Historical sale deleted: ${deleted.productName}`,
      description: `Record from ${formatDate(deleted.saleDate)} removed (${deleted.quantity} x ₹${deleted.unitPrice}).`,
      severity: 'warning',
      isDemoMode: getAIConfigStatus().isDemoMode,
    });

    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Helper function
function formatDate(d) {
  if (!d) return 'Unknown date';
  return new Date(d).toISOString().split('T')[0];
}

export default router;
