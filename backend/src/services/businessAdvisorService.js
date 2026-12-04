import { Business } from '../models/Business.js';
import { computeInventoryIntelligence } from './inventoryIntelligenceService.js';
import { retrieveRelevantContext } from './ragService.js';
import { generateWithGemini, getAIConfigStatus } from '../agents/aiClient.js';

export const EXPERIENCE_LABELS = {
  planning: 'Planning to start a business',
  less_than_6_months: 'Less than 6 months',
  '6_months_to_1_year': '6 months–1 year',
  '1_to_3_years': '1–3 years',
  '3_to_5_years': '3–5 years',
  more_than_5_years: 'More than 5 years',
};

export const GOAL_LABELS = {
  increase_sales: 'Increase sales',
  improve_inventory: 'Improve inventory',
  reduce_expenses: 'Reduce expenses',
  find_profitable_products: 'Find profitable products',
  expand: 'Expand business',
};

// Transparent, curated reference knowledge (no fabricated statistics)
const CATEGORY_MARKET_REFERENCES = {
  electronics: {
    label: 'Electronics & Mobile Accessories',
    emergingCategories: [
      'GaN fast chargers & multi-device Type-C hubs',
      'True Wireless Stereo (TWS) earphones & neckbands',
      'AMOLED budget smartwatches & fitness bands',
      'Protective tempered glass & MagSafe-style cases',
    ],
    seasonalOpportunities: [
      'Year-end & festive gifting bundles (earphones + smartwatch combos)',
      'Back-to-college / office refresh (laptop chargers, desk speakers, cables)',
    ],
    starterInventoryTip:
      'Start with high-turnover, low-return-rate accessories (chargers, cables, screen guards, mid-range TWS) before stocking expensive flagship devices.',
  },
  'mobile-and-accessories': {
    label: 'Mobile & Accessories',
    emergingCategories: [
      '65W+ GaN PD adapters',
      'Braided Type-C cables & power banks',
      'Bluetooth calling wearables',
    ],
    seasonalOpportunities: [
      'Festival & wedding season gift packs',
      'Monsoon waterproof pouches & rugged phone protection',
    ],
    starterInventoryTip:
      'Keep 60% of initial budget in universal accessories (cables, tempered glass, audio) and 40% in trend-driven wearables.',
  },
  'clothing-and-fashion': {
    label: 'Clothing & Fashion',
    emergingCategories: [
      'Breathable cotton & linen work-casual wear',
      'Festive & occasion ethnic kurta sets',
      'Everyday comfort footwear & athleisure',
    ],
    seasonalOpportunities: [
      'Winter layering & year-end wedding/festive ethnic wear (Oct–Jan)',
      'Summer breathable linen & cotton collections (Mar–Jun)',
    ],
    starterInventoryTip:
      'Stock core sizes (M, L, XL) in classic neutrals first, and use pre-order enquiries for specialty festive pieces to avoid dead stock.',
  },
  'grocery-and-food': {
    label: 'Grocery & Food',
    emergingCategories: [
      'Cold-pressed cooking oils & unrefined staples',
      'GI-tagged / regional organic produce & raw honey',
      'Daily staple subscription bundles (atta, basmati rice, pulses)',
    ],
    seasonalOpportunities: [
      'Winter immunity staples (raw honey, dry fruits, cold-pressed mustard oil)',
      'Summer seasonal fruit boxes (GI-tagged mangoes) & hydration beverages',
    ],
    starterInventoryTip:
      'Anchor 70% of shelf space in fast-moving daily staples (rice, atta, cooking oil) for repeat footfall, and 30% in higher-margin organic specialty items.',
  },
  default: {
    label: 'Retail & Local Commerce',
    emergingCategories: [
      'Value combo packs for repeat local buyers',
      'Fast-delivery neighborhood essentials',
    ],
    seasonalOpportunities: [
      'Festive gifting bundles & weekend neighborhood promotions',
      'Corporate / bulk enquiry discounts for local offices',
    ],
    starterInventoryTip:
      'Focus initial capital on fast-turning core SKUs with low spoilage/obsolescence risk and track weekly sell-through before expanding assortment.',
  },
};

export function getExperienceTier(experience) {
  if (['planning', 'less_than_6_months'].includes(experience)) return 'new_startup';
  if (['6_months_to_1_year', '1_to_3_years'].includes(experience)) return 'growing';
  return 'existing';
}

function getCurrentSeasonLabel() {
  const month = new Date().getMonth() + 1; // 1-12
  if (month >= 10 || month <= 1) return 'Winter & Festive / Wedding Season';
  if (month >= 2 && month <= 3) return 'Spring & Financial Year-End Transition';
  if (month >= 4 && month <= 6) return 'Summer & Back-to-School Season';
  return 'Monsoon & Early Festive Prep Season';
}

function buildReferenceMarketInfo(business) {
  const cats = business.categories?.length ? business.categories : ['default'];
  const ref = CATEGORY_MARKET_REFERENCES[cats[0]] || CATEGORY_MARKET_REFERENCES.default;
  const locationLabel = [business.city, business.state, business.country].filter(Boolean).join(', ') || business.location;
  const currentSeason = getCurrentSeasonLabel();

  return {
    sourceName: 'VyapaarAI Curated Indian MSME Retail Playbook (Category & Seasonal Reference)',
    sourceType: 'curated_reference_guidance',
    lastUpdated: '2026-12-01',
    disclaimer:
      'Curated category & seasonal reference guidance. Live external market statistics are not fabricated; store-specific metrics come directly from your MongoDB records.',
    categoryLabel: ref.label,
    locationContext: locationLabel,
    pinCode: business.pinCode || null,
    currentSeason,
    emergingCategories: ref.emergingCategories,
    seasonalOpportunities: ref.seasonalOpportunities,
    starterInventoryTip: ref.starterInventoryTip,
  };
}

/**
 * Generates experience-adapted AI Business Advisor recommendations.
 */
export async function getExperienceBasedBusinessAdvice(businessId, customFocus = '') {
  const business = await Business.findOne({ businessId }).lean();
  if (!business) {
    throw new Error('Business not found.');
  }

  const tier = getExperienceTier(business.businessExperience);
  const experienceLabel = EXPERIENCE_LABELS[business.businessExperience] || business.businessExperience;
  const goalLabel = GOAL_LABELS[business.mainGoal] || business.mainGoal;

  const [intel, ragContext] = await Promise.all([
    computeInventoryIntelligence(businessId),
    retrieveRelevantContext({
      businessId,
      query: customFocus || `${goalLabel} ${experienceLabel} sales inventory products`,
      topK: 4,
    }),
  ]);

  const marketRef = buildReferenceMarketInfo(business);
  const aiStatus = getAIConfigStatus();

  const verifiedStoreSnapshot = {
    storeName: business.name,
    experience: experienceLabel,
    tier,
    mainGoal: goalLabel,
    location: marketRef.locationContext,
    pinCode: business.pinCode || 'Not provided',
    categories: business.categories,
    totalProducts: intel.summary.totalSKUs,
    totalOrdersAnalyzed: intel.summary.totalOrdersAnalyzed,
    revenue30d: intel.summary.revenue30d,
    unitsSold30d: intel.summary.unitsSold30d,
    revenueTrendDirection: intel.summary.revenueTrendDirection,
    revenueChangePct: intel.summary.revenueChangePct,
    fastMovingProducts: intel.fastMovingProducts.slice(0, 4).map((p) => ({
      name: p.name,
      unitsSold30d: p.unitsSold30d,
      revenue30d: p.revenue30d,
      stock: p.currentStock,
    })),
    slowMovingProducts: intel.slowMovingProducts.slice(0, 4).map((p) => ({
      name: p.name,
      unitsSold30d: p.unitsSold30d,
      stock: p.currentStock,
    })),
    lowStockAlerts: intel.lowStockAlerts.slice(0, 4).map((p) => ({
      name: p.name,
      stock: p.currentStock,
      suggestedReorderQty: p.suggestedReorderQty,
    })),
    excessStockAlerts: intel.excessStockAlerts.slice(0, 4).map((p) => ({
      name: p.name,
      stock: p.currentStock,
      stockValue: p.stockValue,
    })),
  };

  let structuredAdvice = null;
  let usedGemini = false;

  if (aiStatus.hasGeminiKey && !aiStatus.simulatedFailureActive) {
    try {
      const tierInstructions =
        tier === 'new_startup'
          ? `This owner is in the NEW / PLANNING stage (${experienceLabel}). Activate Startup & Market Insights mode: emphasize products with potential demand, emerging sub-categories, seasonal opportunities for ${marketRef.currentSeason}, suggested initial inventory mix, location-specific tips for ${marketRef.locationContext}, and practical first-90-day management tips.`
          : tier === 'growing'
            ? `This owner is in the GROWING stage (${experienceLabel}). Combine their verified historical MongoDB business data (sales, fast/slow movers, stock levels) WITH relevant seasonal and category growth opportunities to recommend practical expansion and revenue-growth actions.`
            : `This owner is an EXISTING / ESTABLISHED business (${experienceLabel}). Prioritize deep historical sales analysis, fast-moving vs slow-moving products, moving-average demand forecasting, stock shortage & excess-stock mitigation, and revenue optimization.`;

      const ragSnippet =
        ragContext.available && ragContext.documents.length > 0
          ? ragContext.documents.map((d) => `- [${d.sourceType}] ${d.title}: ${d.content}`).join('\n')
          : 'No Atlas Vector Search RAG snippets retrieved.';

      const prompt = `You are VyapaarAI's Experience-Based AI Business Advisor.
${tierInstructions}

STRICT TRUTHFULNESS RULES:
1. NEVER invent statistics, growth percentages, or market survey numbers.
2. Only cite exact store numbers from "Verified Store Snapshot" below.
3. Clearly frame market/seasonal advice as strategic recommendations rather than verified live statistics.
4. Return ONLY valid JSON with this exact schema:
{
  "headline": "short tailored headline",
  "summary": "2-3 sentence executive summary tailored to their experience and main goal",
  "sections": [
    {
      "title": "section title",
      "badge": "Store Data" | "Market & Seasonal Guidance" | "Action Plan",
      "points": ["concise actionable bullet 1", "bullet 2", "bullet 3"]
    }
  ],
  "practicalTips": ["practical tip 1", "practical tip 2", "practical tip 3"]
}

Verified Store Snapshot (MongoDB as of ${new Date().toISOString().split('T')[0]}):
${JSON.stringify(verifiedStoreSnapshot, null, 2)}

Curated Category & Seasonal Reference (${marketRef.sourceName}, ${marketRef.lastUpdated}):
${JSON.stringify(marketRef, null, 2)}

RAG Historical Context:
${ragSnippet}

${customFocus ? `Owner Specific Focus Request: ${customFocus}` : ''}`;

      const aiRes = await generateWithGemini(prompt, { jsonMode: true });
      if (aiRes.usedGemini && aiRes.text) {
        structuredAdvice = JSON.parse(aiRes.text);
        usedGemini = true;
      }
    } catch {
      // Fall back cleanly to deterministic experience-based guidance
    }
  }

  if (!structuredAdvice) {
    structuredAdvice = buildDeterministicAdvisorResponse({
      business,
      tier,
      experienceLabel,
      goalLabel,
      intel,
      marketRef,
    });
  }

  return {
    advisorMode:
      tier === 'new_startup'
        ? 'AI Market Insights & Startup Advisor'
        : tier === 'growing'
          ? 'Growth Intelligence Advisor (History + Market)'
          : 'Established Operations & Forecasting Advisor',
    tier,
    businessProfile: {
      name: business.name,
      businessExperience: business.businessExperience,
      experienceLabel,
      mainGoal: business.mainGoal,
      goalLabel,
      location: marketRef.locationContext,
      pinCode: business.pinCode,
      categories: business.categories,
    },
    advice: structuredAdvice,
    marketInfoAttribution: {
      source: marketRef.sourceName,
      date: marketRef.lastUpdated,
      season: marketRef.currentSeason,
      note: marketRef.disclaimer,
    },
    verifiedDataSummary: verifiedStoreSnapshot,
    ragSources: ragContext.documents || [],
    isDemoMode: !usedGemini,
    model: usedGemini ? aiStatus.model : 'Deterministic Experience-Based Engine (Demo Mode)',
    generatedAt: new Date().toISOString(),
  };
}

function buildDeterministicAdvisorResponse({
  business,
  tier,
  experienceLabel,
  goalLabel,
  intel,
  marketRef,
}) {
  if (tier === 'new_startup') {
    return {
      headline: `Startup & Market Playbook for ${business.name} (${marketRef.locationContext})`,
      summary: `Tailored for an owner at "${experienceLabel}" aiming to "${goalLabel}". Because historical order data is still early (${intel.summary.totalOrdersAnalyzed} order(s) in MongoDB), recommendations combine curated category insights with your current ${intel.summary.totalSKUs}-product catalog.`,
      sections: [
        {
          title: 'High-Potential & Emerging Product Categories',
          badge: 'Market & Seasonal Guidance',
          points: [
            ...marketRef.emergingCategories.map((c) => `Consider stocking/highlighting: ${c}`),
          ],
        },
        {
          title: `Seasonal & Location Opportunities (${marketRef.currentSeason})`,
          badge: 'Market & Seasonal Guidance',
          points: [
            ...marketRef.seasonalOpportunities,
            `Localize store discovery and enquiry response times for customers around ${marketRef.locationContext}${business.pinCode ? ` (PIN ${business.pinCode})` : ''}.`,
          ],
        },
        {
          title: 'Suggested Initial Inventory & Management Tips',
          badge: 'Action Plan',
          points: [
            marketRef.starterInventoryTip,
            intel.summary.totalSKUs > 0
              ? `You currently have ${intel.summary.totalSKUs} active SKU(s) worth ₹${intel.summary.totalInventoryValue.toLocaleString('en-IN')}. Keep reorder thresholds set on your top 3–5 anchor products.`
              : 'Add 5–10 core anchor products in Inventory first so the Customer Enquiry Agent can auto-quote customers.',
            'Always review AI-generated quotations in Approval Centre before sending to customers to protect early cash flow and margins.',
          ],
        },
      ],
      practicalTips: [
        'Start with smaller batch sizes on new products and reorder only after 2–3 repeat customer enquiries.',
        'Use bundle quotations (main item + accessory) to improve average order value without heavy discounting.',
        'Track every enquiry—even unfulfilled ones reveal what local customers in your area are asking for.',
      ],
    };
  }

  if (tier === 'growing') {
    const topFast = intel.fastMovingProducts[0];
    const topSlow = intel.slowMovingProducts[0];
    return {
      headline: `Growth Intelligence for ${business.name} (History + Market Trends)`,
      summary: `Designed for a growing business (${experienceLabel}) focused on "${goalLabel}". Combines your ${intel.summary.totalOrdersAnalyzed} confirmed MongoDB orders (₹${intel.summary.revenue30d.toLocaleString('en-IN')} in last 30 days) with ${marketRef.currentSeason} opportunities.`,
      sections: [
        {
          title: 'What Your Historical Store Data Shows',
          badge: 'Store Data',
          points: [
            topFast
              ? `Top performer: "${topFast.name}" sold ${topFast.unitsSold30d} units (₹${topFast.revenue30d.toLocaleString('en-IN')}) in the last 30 days; ${topFast.currentStock} left in stock.`
              : 'No high-velocity products detected in the last 30 days yet.',
            intel.lowStockAlerts.length > 0
              ? `Restock watch: ${intel.lowStockAlerts.map((p) => `${p.name} (${p.currentStock} left)`).join(', ')}.`
              : 'Current stock levels cover immediate baseline demand.',
            topSlow
              ? `Slow-moving capital: "${topSlow.name}" has ${topSlow.currentStock} units with ${topSlow.unitsSold30d} sold in 30 days—consider pairing it in combo quotes.`
              : 'All active SKUs recorded recent movement.',
          ],
        },
        {
          title: `Growth & Seasonal Expansion (${marketRef.currentSeason})`,
          badge: 'Market & Seasonal Guidance',
          points: [
            ...marketRef.seasonalOpportunities,
            `Expand in ${marketRef.emergingCategories[0] || marketRef.categoryLabel} based on customer demand patterns in ${marketRef.locationContext}.`,
          ],
        },
      ],
      practicalTips: [
        'Use Owner Query Desk to ask which products need restocking before weekends or peak delivery days.',
        'Offer targeted 5–10% discounts in Approval Centre for bulk enquiries on slow-moving inventory.',
        'Review 4-week Moving Average forecasts weekly before committing supplier purchase orders.',
      ],
    };
  }

  // Existing / Established business
  const fastList = intel.fastMovingProducts
    .slice(0, 3)
    .map((p) => `${p.name} (${p.unitsSold30d} units / ₹${p.revenue30d.toLocaleString('en-IN')})`);
  const slowList = intel.slowMovingProducts
    .slice(0, 3)
    .map((p) => `${p.name} (${p.currentStock} in stock, ${p.unitsSold30d} sold in 30d)`);

  return {
    headline: `Operations & Forecasting Brief for ${business.name}`,
    summary: `Prioritized for an established business (${experienceLabel}) targeting "${goalLabel}". Analysis is grounded in ${intel.summary.totalOrdersAnalyzed} MongoDB orders and ₹${intel.summary.totalInventoryValue.toLocaleString('en-IN')} of current stock.`,
    sections: [
      {
        title: 'Product Performance & Revenue Insights',
        badge: 'Store Data',
        points: [
          fastList.length > 0
            ? `Fast-moving revenue drivers (30d): ${fastList.join('; ')}.`
            : 'Insufficient recent order volume to rank fast movers.',
          slowList.length > 0
            ? `Slow-moving stock tying up working capital: ${slowList.join('; ')}.`
            : 'No slow-moving SKUs detected.',
          `30-day revenue: ₹${intel.summary.revenue30d.toLocaleString('en-IN')} across ${intel.summary.unitsSold30d} units sold.`,
        ],
      },
      {
        title: 'Demand Forecasting & Stock Risk Predictions',
        badge: 'Store Data',
        points: [
          intel.lowStockAlerts.length > 0
            ? `Shortage / Reorder Alerts: ${intel.lowStockAlerts.map((p) => `${p.name} (Stock: ${p.currentStock}, 4-wk avg: ${p.movingAvgWeekly}/wk, Suggest +${p.suggestedReorderQty})`).join('; ')}.`
            : 'Zero imminent stockout risks detected from moving-average velocity.',
          intel.excessStockAlerts.length > 0
            ? `Excess Stock Alerts: ${intel.excessStockAlerts.map((p) => `${p.name} (${p.currentStock} units, ₹${p.stockValue.toLocaleString('en-IN')} tied up)`).join('; ')}.`
            : 'No excess-stock buildup flagged.',
        ],
      },
    ],
    practicalTips: [
      'Prioritize manual purchase orders only for fast-moving items with <10 days of projected stock cover.',
      'Hold off reordering slow-moving items and clear excess units via owner-modified quotation bundles.',
      'Monitor enquiry-to-order conversion in Business Analytics to spot pricing or stockout drop-offs.',
    ],
  };
}
