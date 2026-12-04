import crypto from 'crypto';
import { Product } from '../models/Product.js';
import { Enquiry } from '../models/Enquiry.js';
import { generateWithGemini, getAIConfigStatus } from './aiClient.js';

const WORD_NUMBERS = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  dozen: 12,
};

function computeMessageHash(businessId, customerPhone, customerEmail, rawMessage) {
  const identity = (customerPhone || customerEmail || 'anon').trim().toLowerCase();
  const normalizedMsg = rawMessage.trim().toLowerCase().replace(/\s+/g, ' ');
  return crypto.createHash('sha256').update(`${businessId}|${identity}|${normalizedMsg}`).digest('hex');
}

function demoExtractEnquiry(rawMessage, catalogProducts) {
  const text = rawMessage.trim();
  const lower = text.toLowerCase();

  // Extract delivery preference/date
  let deliveryPreference = '';
  let deliveryDate = '';
  if (/\btomorrow\b/i.test(lower)) {
    deliveryPreference = 'Tomorrow delivery';
    deliveryDate = 'Tomorrow';
  } else if (/\btoday\b|\bsame\s*day\b/i.test(lower)) {
    deliveryPreference = 'Same-day delivery';
    deliveryDate = 'Today';
  } else if (/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|next week)\b/i.test(lower)) {
    const m = lower.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|next week)\b/i);
    deliveryPreference = `Deliver by ${m[1]}`;
    deliveryDate = m[1];
  }

  // Match catalog products using token overlap + quantity nearby
  const items = [];
  for (const prod of catalogProducts) {
    const prodLower = prod.name.toLowerCase();
    const tokens = prodLower.split(/\s+/).filter((t) => t.length > 2);
    const fullMatch = lower.includes(prodLower);
    const matchedTokens = tokens.filter((t) => lower.includes(t) || lower.includes(t.replace(/s$/, '')));

    if (fullMatch || matchedTokens.length >= Math.min(2, tokens.length) || (tokens.length === 1 && matchedTokens.length === 1)) {
      // Look for a quantity near the product mention or anywhere in sentence
      let qty = null;
      const escapedFirst = tokens[0]?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') || '';
      const qtyRegex = new RegExp(`(\\d+)\\s*(?:x|pcs|pieces|units|bags|bottles|jars|boxes|sets|pairs)?\\s*(?:of\\s+)?[\\w\\s-]{0,25}${escapedFirst}`, 'i');
      const nearMatch = text.match(qtyRegex);
      if (nearMatch) {
        qty = parseInt(nearMatch[1], 10);
      } else {
        const anyNum = text.match(/\b(\d+)\b/);
        if (anyNum) {
          qty = parseInt(anyNum[1], 10);
        } else {
          for (const [word, num] of Object.entries(WORD_NUMBERS)) {
            if (new RegExp(`\\b${word}\\b`, 'i').test(lower)) {
              qty = num;
              break;
            }
          }
        }
      }

      items.push({
        productQuery: prod.name,
        quantity: qty,
        score: fullMatch ? 100 : matchedTokens.length * 10,
      });
    }
  }

  // Keep highest-scoring matches (avoid false duplicates if one is subset unless clearly both mentioned)
  items.sort((a, b) => b.score - a.score);
  const selectedItems = items.slice(0, 3).map(({ productQuery, quantity }) => ({ productQuery, quantity }));

  // If no catalog product matched, check if there is at least a number + noun phrase
  if (selectedItems.length === 0) {
    const genericMatch = text.match(/(\d+)\s+([a-zA-Z][a-zA-Z\s-]{2,30})/);
    if (genericMatch) {
      selectedItems.push({
        productQuery: genericMatch[2].replace(/\b(please|tomorrow|today|deliver|can you|for)\b/gi, '').trim(),
        quantity: parseInt(genericMatch[1], 10),
      });
    }
  }

  const missingFields = [];
  if (selectedItems.length === 0 || !selectedItems[0].productQuery) {
    missingFields.push('product');
  }
  if (selectedItems.length > 0 && (!selectedItems[0].quantity || selectedItems[0].quantity <= 0)) {
    missingFields.push('quantity');
  }

  let clarificationPrompt = '';
  if (missingFields.includes('product') && missingFields.includes('quantity')) {
    clarificationPrompt =
      'Please tell us which product(s) from our store and what quantity you need (for example: "10 wireless earphones for tomorrow").';
  } else if (missingFields.includes('product')) {
    clarificationPrompt =
      'Could you please clarify the exact product name you are looking for from our catalog?';
  } else if (missingFields.includes('quantity')) {
    clarificationPrompt = `How many units of "${selectedItems[0].productQuery}" do you need, and when would you like delivery?`;
  }

  return {
    items: selectedItems,
    deliveryPreference: deliveryPreference || 'Standard delivery',
    deliveryDate: deliveryDate || 'Standard',
    notes: '',
    missingFields,
    clarificationPrompt,
  };
}

export async function runCustomerEnquiryAgent({
  businessId,
  enquiryId,
  rawMessage,
  customerPhone = '',
  customerEmail = '',
  skipDuplicateCheck = false,
}) {
  const messageHash = computeMessageHash(businessId, customerPhone, customerEmail, rawMessage);

  // Check duplicate enquiry in the last 10 minutes for the same business
  if (!skipDuplicateCheck) {
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const existingDuplicate = await Enquiry.findOne({
      businessId,
      messageHash,
      _id: { $ne: enquiryId },
      status: { $nin: ['duplicate', 'failed', 'rejected', 'declined'] },
      createdAt: { $gte: tenMinutesAgo },
    }).lean();

    if (existingDuplicate) {
      return {
        isDuplicate: true,
        duplicateOfEnquiryId: existingDuplicate._id.toString(),
        messageHash,
        extractedData: existingDuplicate.extractedData,
        missingFields: [],
        clarificationPrompt: '',
        isDemoMode: getAIConfigStatus().isDemoMode,
      };
    }
  }

  const catalogProducts = await Product.find({ businessId, isActive: true })
    .select('name category price unit')
    .lean();

  const { isDemoMode } = getAIConfigStatus();
  let extracted;
  let usedGemini = false;

  if (!isDemoMode) {
    const catalogList = catalogProducts
      .map((p) => `- ${p.name} (${p.category}, ₹${p.price}/${p.unit})`)
      .join('\n');

    const prompt = `You are the Customer Enquiry Agent for an Indian retail business.
Store Product Catalog:
${catalogList || '(No products listed)'}

Customer Message:
"""${rawMessage}"""

Extract structured order enquiry details as JSON with this exact schema:
{
  "items": [{ "productQuery": "string (closest product name from catalog or user phrase)", "quantity": number or null }],
  "deliveryPreference": "string (e.g. 'Tomorrow delivery', 'Urgent', or 'Standard delivery')",
  "deliveryDate": "string (e.g. 'Tomorrow', 'Friday', or '')",
  "notes": "string",
  "missingFields": ["product" | "quantity"],
  "clarificationPrompt": "string (polite short question if missingFields is non-empty, else empty string)"
}
Rules:
1. Never invent quantities. If quantity is missing or unclear, set quantity: null and include "quantity" in missingFields.
2. If no product can be identified, set items: [] and include "product" in missingFields.
3. Return ONLY valid JSON.`;

    const aiRes = await generateWithGemini(prompt, { jsonMode: true });
    if (aiRes.usedGemini && aiRes.text) {
      usedGemini = true;
      const parsed = JSON.parse(aiRes.text);
      const items = Array.isArray(parsed.items) ? parsed.items : [];
      const missingFields = Array.isArray(parsed.missingFields) ? [...parsed.missingFields] : [];

      if (items.length === 0 && !missingFields.includes('product')) {
        missingFields.push('product');
      }
      if (items.some((i) => !i.quantity || Number(i.quantity) <= 0) && !missingFields.includes('quantity')) {
        missingFields.push('quantity');
      }

      extracted = {
        items: items.map((i) => ({
          productQuery: String(i.productQuery || '').trim(),
          quantity: i.quantity ? Number(i.quantity) : null,
        })),
        deliveryPreference: parsed.deliveryPreference || 'Standard delivery',
        deliveryDate: parsed.deliveryDate || '',
        notes: parsed.notes || '',
        missingFields,
        clarificationPrompt:
          missingFields.length > 0
            ? parsed.clarificationPrompt ||
              'Could you please share the exact product name and quantity you need?'
            : '',
      };
    }
  }

  if (!extracted) {
    extracted = demoExtractEnquiry(rawMessage, catalogProducts);
  }

  return {
    isDuplicate: false,
    duplicateOfEnquiryId: null,
    messageHash,
    extractedData: {
      items: extracted.items,
      deliveryPreference: extracted.deliveryPreference,
      deliveryDate: extracted.deliveryDate,
      notes: extracted.notes,
    },
    missingFields: extracted.missingFields,
    clarificationPrompt: extracted.clarificationPrompt,
    isDemoMode: !usedGemini,
  };
}
