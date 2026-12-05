import { Product } from '../models/Product.js';
import { Order } from '../models/Order.js';
import { Quotation } from '../models/Quotation.js';
import { Enquiry } from '../models/Enquiry.js';
import { Workflow } from '../models/Workflow.js';
import { Business } from '../models/Business.js';
import { ReorderReview } from '../models/ReorderReview.js';
import { HistoricalSale } from '../models/HistoricalSale.js';
import { generateWithGemini, getAIConfigStatus } from '../agents/aiClient.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Computes genuine deterministic inventory intelligence & Moving Average demand forecasts
 * strictly from MongoDB records for `businessId`.
 */
export async function computeInventoryIntelligence(businessId) {
  const [business, products, orders, historicalSales, reviews] = await Promise.all([
    Business.findOne({ businessId }).lean(),
    Product.find({ businessId }).sort({ name: 1 }).lean(),
    Order.find({ businessId, status: { $ne: 'cancelled' } }).sort({ createdAt: 1 }).lean(),
    HistoricalSale.find({ businessId }).sort({ saleDate: 1 }).lean(),
    ReorderReview.find({ businessId }).lean(),
  ]);

  const reviewMap = new Map(reviews.map((r) => [r.productId.toString(), r]));
  const now = Date.now();
  const window30Start = now - 30 * DAY_MS;
  const window14Start = now - 14 * DAY_MS;
  const window7Start = now - 7 * DAY_MS;

  // Weekly buckets for 4-week Moving Average (Week 1 oldest -> Week 4 most recent)
  const weeklyBuckets = [0, 1, 2, 3].map((idx) => {
    const start = now - (4 - idx) * 7 * DAY_MS;
    const end = now - (3 - idx) * 7 * DAY_MS;
    return {
      label: `Week ${idx + 1}`,
      startDate: new Date(start).toISOString().split('T')[0],
      endDate: new Date(end).toISOString().split('T')[0],
      start,
      end,
      revenue: 0,
      units: 0,
      orders: 0,
    };
  });

  // Track per-product sales stats
  const productStats = new Map();
  for (const p of products) {
    productStats.set(p._id.toString(), {
      unitsAllTime: 0,
      revenueAllTime: 0,
      units30d: 0,
      revenue30d: 0,
      units14d: 0,
      units7d: 0,
      weeklyUnits: [0, 0, 0, 0],
      orderCount: 0,
      lastSoldAt: null,
    });
  }

  for (const ord of orders) {
    const t = new Date(ord.createdAt).getTime();
    const bucketIdx = weeklyBuckets.findIndex((b) => t >= b.start && t <= b.end);
    if (bucketIdx !== -1) {
      weeklyBuckets[bucketIdx].revenue += ord.totalAmount || 0;
      weeklyBuckets[bucketIdx].orders += 1;
    }

    for (const item of ord.items || []) {
      const pid = item.productId?.toString();
      const qty = Number(item.quantity) || 0;
      const lineTotal = Number(item.lineTotal) || 0;
      if (bucketIdx !== -1) {
        weeklyBuckets[bucketIdx].units += qty;
      }

      if (!pid || !productStats.has(pid)) continue;
      const st = productStats.get(pid);
      st.unitsAllTime += qty;
      st.revenueAllTime += lineTotal;
      st.orderCount += 1;
      if (!st.lastSoldAt || t > st.lastSoldAt) st.lastSoldAt = t;

      if (t >= window30Start) {
        st.units30d += qty;
        st.revenue30d += lineTotal;
      }
      if (t >= window14Start) st.units14d += qty;
      if (t >= window7Start) st.units7d += qty;
      if (bucketIdx !== -1) {
        st.weeklyUnits[bucketIdx] += qty;
      }
    }
  }

  for (const sale of historicalSales) {
    const t = new Date(sale.saleDate).getTime();
    const bucketIdx = weeklyBuckets.findIndex((b) => t >= b.start && t <= b.end);
    if (bucketIdx !== -1) {
      weeklyBuckets[bucketIdx].revenue += sale.totalAmount || 0;
      weeklyBuckets[bucketIdx].orders += 1;
    }

    const pid = sale.productId?.toString();
    const qty = Number(sale.quantity) || 0;
    const lineTotal = Number(sale.totalAmount) || 0;
    if (bucketIdx !== -1) {
      weeklyBuckets[bucketIdx].units += qty;
    }

    if (!pid || !productStats.has(pid)) continue;
    const st = productStats.get(pid);
    st.unitsAllTime += qty;
    st.revenueAllTime += lineTotal;
    st.orderCount += 1;
    if (!st.lastSoldAt || t > st.lastSoldAt) st.lastSoldAt = t;

    if (t >= window30Start) {
      st.units30d += qty;
      st.revenue30d += lineTotal;
    }
    if (t >= window14Start) st.units14d += qty;
    if (t >= window7Start) st.units7d += qty;
    if (bucketIdx !== -1) {
      st.weeklyUnits[bucketIdx] += qty;
    }
  }

  // Compute product-level intelligence
  const productInsights = products.map((p) => {
    const st = productStats.get(p._id.toString());
    // 4-week Moving Average (units per week over last 28 days)
    const movingAvgWeekly =
      Math.round(((st.weeklyUnits[0] + st.weeklyUnits[1] + st.weeklyUnits[2] + st.weeklyUnits[3]) / 4) * 100) / 100;
    const movingAvgDaily = Math.round((movingAvgWeekly / 7) * 100) / 100;
    const projected7DayDemand = Math.round(movingAvgDaily * 7 * 10) / 10;
    const projected14DayDemand = Math.round(movingAvgDaily * 14 * 10) / 10;
    const estimatedDaysOfStockLeft =
      movingAvgDaily > 0 ? Math.round((p.stock / movingAvgDaily) * 10) / 10 : null;

    const isOutOfStock = p.stock === 0;
    const isBelowThreshold = p.stock > 0 && p.stock <= p.lowStockThreshold;
    const isProjectedShortage =
      estimatedDaysOfStockLeft !== null && estimatedDaysOfStockLeft <= 10 && p.stock > 0;
    const isExcessStock =
      p.stock > Math.max(p.lowStockThreshold * 3, 15) &&
      (st.units30d === 0 || (estimatedDaysOfStockLeft !== null && estimatedDaysOfStockLeft > 60));

    // Target 21-day safety stock cover (minimum 2x lowStockThreshold)
    const desiredStock = Math.max(p.lowStockThreshold * 2, Math.ceil(movingAvgDaily * 21));
    const needsReorder = isOutOfStock || isBelowThreshold || isProjectedShortage;
    const suggestedReorderQty = needsReorder ? Math.max(1, desiredStock - p.stock) : 0;

    const review = reviewMap.get(p._id.toString());

    return {
      productId: p._id.toString(),
      name: p.name,
      sku: p.sku || '',
      category: p.category,
      price: p.price,
      unit: p.unit || 'piece',
      currentStock: p.stock,
      lowStockThreshold: p.lowStockThreshold,
      stockValue: p.stock * p.price,
      isActive: p.isActive,
      unitsSold7d: st.units7d,
      unitsSold14d: st.units14d,
      unitsSold30d: st.units30d,
      unitsSoldAllTime: st.unitsAllTime,
      revenue30d: st.revenue30d,
      revenueAllTime: st.revenueAllTime,
      orderCount: st.orderCount,
      weeklyUnits: st.weeklyUnits,
      movingAvgWeekly,
      movingAvgDaily,
      projected7DayDemand,
      projected14DayDemand,
      estimatedDaysOfStockLeft,
      isOutOfStock,
      isBelowThreshold,
      isProjectedShortage,
      isExcessStock,
      suggestedReorderQty,
      reviewStatus: review?.status || 'pending_review',
      reviewNote: review?.note || '',
      reviewedAt: review?.reviewedAt || null,
      velocityTag: 'slow_moving', // refined below
    };
  });

  // Classify Fast-Moving, Steady, Slow-Moving
  const sortedBySales = [...productInsights].sort((a, b) => b.unitsSold30d - a.unitsSold30d);
  const activeSellers = sortedBySales.filter((p) => p.unitsSold30d > 0);
  const fastThresholdCount = Math.max(1, Math.ceil(activeSellers.length * 0.4));
  const fastIds = new Set(activeSellers.slice(0, fastThresholdCount).map((p) => p.productId));

  for (const item of productInsights) {
    if (fastIds.has(item.productId) && item.unitsSold30d >= 2) {
      item.velocityTag = 'fast_moving';
    } else if (item.unitsSold30d > 0) {
      item.velocityTag = 'steady';
    } else {
      item.velocityTag = 'slow_moving';
    }
  }

  const fastMovingProducts = productInsights
    .filter((p) => p.velocityTag === 'fast_moving')
    .sort((a, b) => b.unitsSold30d - a.unitsSold30d);
  const slowMovingProducts = productInsights
    .filter((p) => p.velocityTag === 'slow_moving' || p.unitsSold30d <= 1)
    .sort((a, b) => a.unitsSold30d - b.unitsSold30d);

  const lowStockAlerts = productInsights.filter(
    (p) => p.isOutOfStock || p.isBelowThreshold || p.isProjectedShortage
  );
  const excessStockAlerts = productInsights.filter((p) => p.isExcessStock);
  const reorderSuggestions = productInsights.filter((p) => p.suggestedReorderQty > 0);

  const totalInventoryValue = productInsights.reduce((sum, p) => sum + p.stockValue, 0);
  const totalUnitsOnHand = productInsights.reduce((sum, p) => sum + p.currentStock, 0);

  // Weekly trend comparison (Week 4 vs Week 3)
  const w3Rev = weeklyBuckets[2].revenue;
  const w4Rev = weeklyBuckets[3].revenue;
  let revenueTrendDirection = 'stable';
  let revenueChangePct = null;
  if (w3Rev > 0) {
    revenueChangePct = Math.round(((w4Rev - w3Rev) / w3Rev) * 1000) / 10;
    revenueTrendDirection = revenueChangePct > 5 ? 'up' : revenueChangePct < -5 ? 'down' : 'stable';
  } else if (w4Rev > 0) {
    revenueTrendDirection = 'up';
  }

  const totalOrders = orders.length + historicalSales.length;
  const hasSufficientHistory = totalOrders >= 3;
  const dataCoverageNote =
    totalOrders === 0
      ? 'No completed or confirmed orders recorded yet. Demand forecasting will become accurate as orders are placed.'
      : totalOrders < 3
        ? `Limited historical data (${totalOrders} order(s) recorded). Forecasts use early averages and will stabilize after 3+ orders.`
        : `Forecasting computed using a 4-week Moving Average across ${totalOrders} confirmed/delivered order(s).`;

  return {
    businessName: business?.name || businessId,
    generatedAt: new Date().toISOString(),
    forecastingMethod: '4-Week Simple Moving Average (28-day rolling window)',
    hasSufficientHistory,
    dataCoverageNote,
    summary: {
      totalSKUs: products.length,
      totalUnitsOnHand,
      totalInventoryValue,
      outOfStockCount: productInsights.filter((p) => p.isOutOfStock).length,
      lowStockCount: lowStockAlerts.length,
      excessStockCount: excessStockAlerts.length,
      fastMovingCount: fastMovingProducts.length,
      slowMovingCount: slowMovingProducts.length,
      totalOrdersAnalyzed: totalOrders,
      revenue30d: productInsights.reduce((s, p) => s + p.revenue30d, 0),
      unitsSold30d: productInsights.reduce((s, p) => s + p.unitsSold30d, 0),
      revenueTrendDirection,
      revenueChangePct,
    },
    salesTrends: weeklyBuckets.map(({ label, startDate, endDate, revenue, units, orders: ordCount }) => ({
      label,
      startDate,
      endDate,
      revenue,
      units,
      orders: ordCount,
    })),
    lowStockAlerts,
    excessStockAlerts,
    fastMovingProducts,
    slowMovingProducts,
    reorderSuggestions,
    products: productInsights,
  };
}

/**
 * Uses Gemini (or clearly-labelled Demo Mode fallback) to explain inventory intelligence
 * in simple business language. Never alters stock automatically.
 */
export async function explainInventoryInsights(businessId) {
  const intel = await computeInventoryIntelligence(businessId);
  const aiStatus = getAIConfigStatus();

  const compactFacts = {
    businessName: intel.businessName,
    hasSufficientHistory: intel.hasSufficientHistory,
    dataCoverageNote: intel.dataCoverageNote,
    summary: intel.summary,
    lowStockAlerts: intel.lowStockAlerts.slice(0, 6).map((p) => ({
      name: p.name,
      currentStock: p.currentStock,
      threshold: p.lowStockThreshold,
      movingAvgWeekly: p.movingAvgWeekly,
      estimatedDaysOfStockLeft: p.estimatedDaysOfStockLeft,
      suggestedReorderQty: p.suggestedReorderQty,
    })),
    excessStockAlerts: intel.excessStockAlerts.slice(0, 5).map((p) => ({
      name: p.name,
      currentStock: p.currentStock,
      unitsSold30d: p.unitsSold30d,
      stockValue: p.stockValue,
    })),
    fastMoving: intel.fastMovingProducts.slice(0, 5).map((p) => ({
      name: p.name,
      unitsSold30d: p.unitsSold30d,
      revenue30d: p.revenue30d,
    })),
    slowMoving: intel.slowMovingProducts.slice(0, 5).map((p) => ({
      name: p.name,
      currentStock: p.currentStock,
      unitsSold30d: p.unitsSold30d,
    })),
    weeklyTrends: intel.salesTrends,
  };

  if (aiStatus.hasGeminiKey && !aiStatus.simulatedFailureActive) {
    try {
      const prompt = `You are an Operations & Inventory Advisor for an Indian MSME store ("${intel.businessName}").
Explain the following VERIFIED MongoDB inventory and 4-week Moving Average forecast numbers in simple, practical business language (3 short bullet points + 1 recommended owner action).
Rules:
- Use ONLY the exact numbers provided below. Never invent new numbers.
- Remind the owner that reorder suggestions require their manual review and approval.
- If hasSufficientHistory is false, clearly note that historical order data is still limited.

Data:
${JSON.stringify(compactFacts, null, 2)}`;

      const aiRes = await generateWithGemini(prompt);
      if (aiRes.usedGemini && aiRes.text) {
        return {
          explanation: aiRes.text.trim(),
          isDemoMode: false,
          model: aiStatus.model,
          generatedAt: new Date().toISOString(),
        };
      }
    } catch {
      // Fall through to deterministic summary with honest notice
    }
  }

  // Deterministic Demo Mode summary using real MongoDB numbers
  const lines = [];
  if (!intel.hasSufficientHistory) {
    lines.push(
      `Data Status: ${intel.dataCoverageNote} Moving average projections will become sharper as more orders complete.`
    );
  } else {
    const topSeller = intel.fastMovingProducts[0];
    lines.push(
      `Sales Momentum: Across ${intel.summary.totalOrdersAnalyzed} orders, 30-day revenue is ₹${intel.summary.revenue30d.toLocaleString('en-IN')} (${intel.summary.unitsSold30d} units sold).${
        topSeller ? ` Top mover is "${topSeller.name}" (${topSeller.unitsSold30d} units in 30 days).` : ''
      }`
    );
  }

  if (intel.lowStockAlerts.length > 0) {
    lines.push(
      `Restock Priority (Owner Review Needed): ${intel.lowStockAlerts
        .slice(0, 3)
        .map((p) => `${p.name} (${p.currentStock} left, suggest +${p.suggestedReorderQty})`)
        .join('; ')}.`
    );
  } else {
    lines.push('Stock Health: No products are currently below low-stock thresholds.');
  }

  if (intel.excessStockAlerts.length > 0) {
    lines.push(
      `Excess Stock Watch: ${intel.excessStockAlerts
        .slice(0, 3)
        .map((p) => `${p.name} (${p.currentStock} units, ${p.unitsSold30d} sold in 30d)`)
        .join('; ')} — consider bundle discounts rather than fresh purchases.`
    );
  }

  return {
    explanation: lines.join('\n\n'),
    isDemoMode: true,
    model: 'Deterministic Demo Summary (set GEMINI_API_KEY for live Gemini explanation)',
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Full Business Analytics payload computed strictly from MongoDB for `businessId`.
 */
export async function getBusinessAnalytics(businessId) {
  const [intel, enquiries, quotations, orders, workflows] = await Promise.all([
    computeInventoryIntelligence(businessId),
    Enquiry.find({ businessId }).select('status createdAt').lean(),
    Quotation.find({ businessId }).select('status totalAmount discountAmount createdAt').lean(),
    Order.find({ businessId }).select('totalAmount status items createdAt').lean(),
    Workflow.find({ businessId })
      .select('status currentStep automatedDurationMs estimatedManualDurationMs timeSavedMs')
      .lean(),
  ]);

  const activeOrders = orders.filter((o) => o.status !== 'cancelled');
  const totalRevenue = activeOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);
  const avgOrderValue = activeOrders.length > 0 ? Math.round(totalRevenue / activeOrders.length) : 0;

  const approvedOrAcceptedQuotes = quotations.filter((q) =>
    ['approved', 'modified_and_approved', 'accepted'].includes(q.status)
  ).length;
  const acceptedQuotes = quotations.filter((q) => q.status === 'accepted').length;

  const enquiryToOrderRate =
    enquiries.length > 0 ? Math.round((activeOrders.length / enquiries.length) * 1000) / 10 : 0;
  const quoteAcceptanceRate =
    approvedOrAcceptedQuotes > 0
      ? Math.round((acceptedQuotes / approvedOrAcceptedQuotes) * 1000) / 10
      : 0;

  // Revenue by category
  const categoryRevenueMap = new Map();
  const prodCatMap = new Map(intel.products.map((p) => [p.productId, p.category]));
  for (const ord of activeOrders) {
    for (const item of ord.items || []) {
      const cat = prodCatMap.get(item.productId?.toString()) || 'Other';
      const cur = categoryRevenueMap.get(cat) || { category: cat, revenue: 0, units: 0 };
      cur.revenue += item.lineTotal || 0;
      cur.units += item.quantity || 0;
      categoryRevenueMap.set(cat, cur);
    }
  }

  const completedWorkflows = workflows.filter((w) => w.status === 'completed');
  const totalTimeSavedMs = completedWorkflows.reduce((s, w) => s + (w.timeSavedMs || 0), 0);

  return {
    generatedAt: new Date().toISOString(),
    kpis: {
      totalRevenue,
      totalOrders: activeOrders.length,
      avgOrderValue,
      totalEnquiries: enquiries.length,
      totalQuotations: quotations.length,
      enquiryToOrderRate,
      quoteAcceptanceRate,
      totalInventoryValue: intel.summary.totalInventoryValue,
      totalTimeSavedMs,
    },
    weeklySalesTrends: intel.salesTrends,
    categoryBreakdown: Array.from(categoryRevenueMap.values()).sort((a, b) => b.revenue - a.revenue),
    topProductsByRevenue: [...intel.products]
      .sort((a, b) => b.revenueAllTime - a.revenueAllTime)
      .slice(0, 6),
    quotationFunnel: {
      pendingApproval: quotations.filter((q) => q.status === 'pending_approval').length,
      approvedAwaitingCustomer: quotations.filter((q) =>
        ['approved', 'modified_and_approved'].includes(q.status)
      ).length,
      accepted: acceptedQuotes,
      rejectedOrDeclined: quotations.filter((q) => ['rejected', 'declined'].includes(q.status)).length,
    },
    workflowBreakdown: {
      completed: completedWorkflows.length,
      paused: workflows.filter((w) => w.status === 'paused').length,
      failed: workflows.filter((w) => w.status === 'failed').length,
      cancelled: workflows.filter((w) => w.status === 'cancelled').length,
    },
  };
}
