import express from 'express';
import { requireCustomerAuth } from '../middleware/auth.js';
import { Enquiry } from '../models/Enquiry.js';
import { Quotation } from '../models/Quotation.js';
import { Order } from '../models/Order.js';
import { Business } from '../models/Business.js';
import { handleCustomerQuotationDecision } from '../agents/orchestrator.js';
import { OrderGuardError } from '../agents/orderManagementAgent.js';

const router = express.Router();

router.use(requireCustomerAuth);

function buildCustomerFilter(user) {
  const conditions = [{ customerUserId: user._id }];
  if (user.email) {
    conditions.push({ customerEmail: user.email.toLowerCase() });
  }
  return { $or: conditions };
}

router.get('/portal', async (req, res, next) => {
  try {
    const filter = buildCustomerFilter(req.user);

    const [enquiries, quotations, orders] = await Promise.all([
      Enquiry.find(filter)
        .populate('quotationId')
        .populate('orderId')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Quotation.find(filter).sort({ createdAt: -1 }).limit(50).lean(),
      Order.find(filter).sort({ createdAt: -1 }).limit(50).lean(),
    ]);

    const businessIds = [
      ...new Set([
        ...enquiries.map((e) => e.businessId),
        ...quotations.map((q) => q.businessId),
        ...orders.map((o) => o.businessId),
      ]),
    ];
    const businesses = await Business.find({ businessId: { $in: businessIds } })
      .select('businessId name location brandColor')
      .lean();
    const bizMap = Object.fromEntries(businesses.map((b) => [b.businessId, b]));

    res.json({
      customer: req.user,
      enquiries: enquiries.map((e) => ({ ...e, business: bizMap[e.businessId] || null })),
      quotations: quotations.map((q) => ({ ...q, business: bizMap[q.businessId] || null })),
      orders: orders.map((o) => ({ ...o, business: bizMap[o.businessId] || null })),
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

    const quotation = await Quotation.findOne({ accessToken }).lean();
    if (!quotation) {
      return res.status(404).json({ error: 'Quotation not found.' });
    }

    const belongsToCustomer =
      (quotation.customerUserId && String(quotation.customerUserId) === String(req.user._id)) ||
      (quotation.customerEmail && quotation.customerEmail.toLowerCase() === req.user.email.toLowerCase());

    if (quotation.customerUserId && !belongsToCustomer) {
      return res.status(403).json({ error: 'This quotation belongs to a different customer account.' });
    }

    const result = await handleCustomerQuotationDecision({ accessToken, decision });
    return res.json(result);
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

export default router;
