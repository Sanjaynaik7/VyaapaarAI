import crypto from 'crypto';
import { BusinessDocument } from '../models/BusinessDocument.js';
import { Product } from '../models/Product.js';
import { Order } from '../models/Order.js';
import { Quotation } from '../models/Quotation.js';
import { Enquiry } from '../models/Enquiry.js';
import { AIActivity } from '../models/AIActivity.js';
import { getDbStatus } from '../config/db.js';
import { generateEmbedding, getAIConfigStatus } from '../agents/aiClient.js';
import { SalesRecord } from '../models/SalesRecord.js';
import { HistoricalSale } from '../models/HistoricalSale.js';

export function getVectorIndexName() {
  return process.env.MONGODB_VECTOR_INDEX || 'business_documents_vector_index';
}

export function getRecommendedAtlasVectorIndexDefinition() {
  return {
    name: getVectorIndexName(),
    collection: 'businessdocuments',
    definition: {
      fields: [
        {
          type: 'vector',
          path: 'embedding',
          numDimensions: 768,
          similarity: 'cosine',
        },
        {
          type: 'filter',
          path: 'businessId',
        },
      ],
    },
  };
}

function hashText(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function formatDate(d) {
  if (!d) return 'Unknown date';
  return new Date(d).toISOString().split('T')[0];
}

/**
 * Collects historical business records strictly for `businessId`
 * and converts them into searchable text documents for RAG.
 */
export async function buildBusinessDocumentsFromDB(businessId) {
  const [products, orders, quotations, enquiries, activities, salesRecords, historicalSales] = await Promise.all([
    Product.find({ businessId }).lean(),
    Order.find({ businessId }).sort({ createdAt: -1 }).limit(100).lean(),
    Quotation.find({ businessId }).sort({ createdAt: -1 }).limit(100).lean(),
    Enquiry.find({ businessId }).sort({ createdAt: -1 }).limit(100).lean(),
    AIActivity.find({ businessId }).sort({ createdAt: -1 }).limit(30).lean(),
    SalesRecord.find({ businessId }).sort({ saleDate: -1 }).limit(5000).lean(),
    HistoricalSale.find({ businessId }).sort({ saleDate: -1 }).limit(5000).lean(),
  ]);

  const docs = [];

  // Historical sales records (from SalesRecord - legacy)
  for (const sale of salesRecords) {
    const content = [
      `Historical Sales Record: ${sale.productName}`,
      `Sale Date: ${formatDate(sale.saleDate)}`,
      `Quantity Sold: ${sale.quantity}`,
      `Unit Price: ₹${sale.unitPrice}`,
      `Total Sales Amount: ₹${sale.totalAmount}`,
    ].join(' | ');

    docs.push({
      businessId,
      sourceType: 'sales_record',
      sourceId: sale._id.toString(),
      title: `Sales: ${sale.productName} (${formatDate(sale.saleDate)})`,
      content,
      metadata: {
        productName: sale.productName,
        quantity: sale.quantity,
        unitPrice: sale.unitPrice,
        totalAmount: sale.totalAmount,
        recordDate: formatDate(sale.saleDate),
      },
    });
  }

  // Enhanced historical sales records (from HistoricalSale - new multi-store with profit tracking)
  for (const sale of historicalSales) {
    const content = [
      `Historical Sales Record: ${sale.productName}`,
      `Store: ${sale.storeId || 'main'}`,
      `SKU: ${sale.sku || 'N/A'}`,
      `Category: ${sale.productCategory || 'N/A'}`,
      `Sale Date: ${formatDate(sale.saleDate)}`,
      `Quantity Sold: ${sale.quantity}`,
      `Unit Price: ₹${sale.unitPrice}`,
      `Purchase Cost: ₹${sale.purchaseCost || 0}`,
      `Total Revenue: ₹${sale.totalAmount}`,
      `Total Cost: ₹${sale.totalCost || 0}`,
      `Gross Profit: ₹${Math.round((sale.totalAmount - (sale.totalCost || 0)) * 100) / 100}`,
      `Customer: ${sale.customerName || 'Walk-in'}`,
      `Customer Type: ${sale.customerCategory || 'N/A'}`,
      sale.notes ? `Notes: ${sale.notes}` : '',
    ].filter(Boolean).join(' | ');

    docs.push({
      businessId,
      sourceType: 'historical_sale',
      sourceId: sale._id.toString(),
      title: `Historical Sale: ${sale.productName} (${formatDate(sale.saleDate)}) - ${sale.storeId || 'main'}`,
      content,
      metadata: {
        productName: sale.productName,
        sku: sale.sku,
        productCategory: sale.productCategory,
        storeId: sale.storeId || 'main',
        quantity: sale.quantity,
        unitPrice: sale.unitPrice,
        purchaseCost: sale.purchaseCost || 0,
        totalAmount: sale.totalAmount,
        totalCost: sale.totalCost || 0,
        grossProfit: Math.round((sale.totalAmount - (sale.totalCost || 0)) * 100) / 100,
        customerName: sale.customerName || '',
        customerCategory: sale.customerCategory || '',
        source: sale.source,
        recordDate: formatDate(sale.saleDate),
      },
    });
  }

  for (const o of orders) {
    const itemsText = (o.items || [])
      .map((i) => `${i.quantity}x ${i.productName} (@ ₹${i.unitPrice} = ₹${i.lineTotal})`)
      .join(', ');
    const content = [
      `Order ${o.orderNumber} on ${formatDate(o.createdAt)}`,
      `Customer: ${o.customerName}`,
      `Items: ${itemsText}`,
      `Total Amount: ₹${o.totalAmount} (Discount: ₹${o.discountAmount || 0})`,
      `Order Status: ${o.status}`,
      `Delivery: ${o.deliveryDetails || 'Standard'}`,
    ].join(' | ');

    docs.push({
      businessId,
      sourceType: 'order',
      sourceId: o._id.toString(),
      title: `Order ${o.orderNumber} (${formatDate(o.createdAt)})`,
      content,
      metadata: {
        orderNumber: o.orderNumber,
        status: o.status,
        totalAmount: o.totalAmount,
        recordDate: formatDate(o.createdAt),
      },
    });
  }

  for (const q of quotations) {
    const itemsText = (q.items || []).map((i) => `${i.quantity}x ${i.productName}`).join(', ');
    const content = [
      `Quotation ${q.quotationNumber} on ${formatDate(q.createdAt)}`,
      `Customer: ${q.customerName}`,
      `Items: ${itemsText}`,
      `Total: ₹${q.totalAmount}`,
      `Status: ${q.status}`,
      q.ownerNotes ? `Owner notes: ${q.ownerNotes}` : '',
      q.rejectionReason ? `Rejection reason: ${q.rejectionReason}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    docs.push({
      businessId,
      sourceType: 'quotation',
      sourceId: q._id.toString(),
      title: `Quotation ${q.quotationNumber} (${q.status})`,
      content,
      metadata: {
        quotationNumber: q.quotationNumber,
        status: q.status,
        totalAmount: q.totalAmount,
        recordDate: formatDate(q.createdAt),
      },
    });
  }

  for (const e of enquiries) {
    const extracted = (e.extractedData?.items || [])
      .map((i) => `${i.quantity || '?'}x ${i.matchedProductName || i.productQuery}`)
      .join(', ');
    const content = [
      `Customer Enquiry on ${formatDate(e.createdAt)} from ${e.customerName}`,
      `Message: "${e.rawMessage}"`,
      extracted ? `Requested Items: ${extracted}` : '',
      `Status: ${e.status}`,
      e.extractedData?.deliveryPreference ? `Delivery Preference: ${e.extractedData.deliveryPreference}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    docs.push({
      businessId,
      sourceType: 'enquiry',
      sourceId: e._id.toString(),
      title: `Enquiry from ${e.customerName} (${formatDate(e.createdAt)})`,
      content,
      metadata: {
        status: e.status,
        recordDate: formatDate(e.createdAt),
      },
    });
  }

  for (const a of activities.slice(0, 15)) {
    const content = `[${formatDate(a.createdAt)}] ${a.agentName} (${a.eventType}): ${a.title}. ${a.description || ''}`;
    docs.push({
      businessId,
      sourceType: 'activity',
      sourceId: a._id.toString(),
      title: `AI Activity: ${a.title}`,
      content,
      metadata: {
        agentName: a.agentName,
        severity: a.severity,
        recordDate: formatDate(a.createdAt),
      },
    });
  }

  return docs;
}

/**
 * Syncs business documents into MongoDB and generates Gemini embeddings for new/changed records.
 */
export async function syncBusinessRAGIndex(businessId, { forceReembed = false } = {}) {
  const docs = await buildBusinessDocumentsFromDB(businessId);
  const aiStatus = getAIConfigStatus();

  let syncedCount = 0;
  let embeddedNowCount = 0;
  let embeddingError = null;

  for (const doc of docs) {
    const contentHash = hashText(doc.content);
    const existing = await BusinessDocument.findOne({
      businessId,
      sourceType: doc.sourceType,
      sourceId: doc.sourceId,
    });

    const needsEmbedding =
      aiStatus.hasGeminiKey &&
      !aiStatus.simulatedFailureActive &&
      (forceReembed ||
        !existing ||
        existing.contentHash !== contentHash ||
        !Array.isArray(existing.embedding) ||
        existing.embedding.length === 0);

    let embeddingUpdate = {};
    if (needsEmbedding) {
      try {
        const embRes = await generateEmbedding(doc.content);
        if (embRes.usedGemini && embRes.embedding) {
          embeddingUpdate = {
            embedding: embRes.embedding,
            embeddingModel: embRes.model,
            embeddingDimensions: embRes.dimensions,
          };
          embeddedNowCount += 1;
        }
      } catch (err) {
        embeddingError = err.message;
      }
    }

    await BusinessDocument.findOneAndUpdate(
      { businessId, sourceType: doc.sourceType, sourceId: doc.sourceId },
      {
        $set: {
          title: doc.title,
          content: doc.content,
          metadata: doc.metadata,
          contentHash,
          indexedAt: new Date(),
          ...embeddingUpdate,
        },
      },
      { upsert: true, new: true }
    );
    syncedCount += 1;
  }

  const status = await getRAGSystemStatus(businessId);
  return {
    syncedCount,
    embeddedNowCount,
    embeddingError,
    status,
  };
}

export async function getRAGSystemStatus(businessId) {
  const dbStatus = getDbStatus();
  const aiStatus = getAIConfigStatus();
  const vectorIndexName = getVectorIndexName();

  const [totalDocuments, embeddedDocuments] = await Promise.all([
    BusinessDocument.countDocuments({ businessId }),
    BusinessDocument.countDocuments({
      businessId,
      embedding: { $exists: true, $ne: [] },
    }),
  ]);

  const isAtlas = dbStatus.mode === 'atlas';
  const hasKey = aiStatus.hasGeminiKey && !aiStatus.simulatedFailureActive;
  const ready = isAtlas && hasKey && embeddedDocuments > 0;

  let reason = '';
  if (!hasKey) {
    reason = aiStatus.simulatedFailureActive
      ? 'Gemini API simulation failure is active.'
      : 'GEMINI_API_KEY is not configured. Gemini Embedding API and live RAG generation are unavailable.';
  } else if (!isAtlas) {
    reason = `Connected to "${dbStatus.mode}" instead of MongoDB Atlas. MongoDB Atlas $vectorSearch requires a MongoDB Atlas cluster with vector index "${vectorIndexName}".`;
  } else if (embeddedDocuments === 0) {
    reason = 'No embedded business documents found yet. Click "Sync & Embed Knowledge Base" to generate Gemini embeddings.';
  }

  return {
    available: ready,
    dbMode: dbStatus.mode,
    isAtlas,
    hasGeminiKey: aiStatus.hasGeminiKey,
    embeddingModel: aiStatus.embeddingModel,
    vectorIndexName,
    totalDocuments,
    embeddedDocuments,
    reason,
    recommendedIndex: getRecommendedAtlasVectorIndexDefinition(),
  };
}

/**
 * Genuine RAG retrieval using Gemini Embedding API + MongoDB Atlas Vector Search ($vectorSearch).
 * Strictly filters by `businessId`. Never pretends RAG worked if credentials or Atlas Vector Search are unavailable.
 */
export async function retrieveRelevantContext({ businessId, query, topK = 6 }) {
  const dbStatus = getDbStatus();
  const aiStatus = getAIConfigStatus();
  const vectorIndexName = getVectorIndexName();

  const totalDocs = await BusinessDocument.countDocuments({ businessId });
  if (totalDocs === 0) {
    await syncBusinessRAGIndex(businessId);
  }

  if (!aiStatus.hasGeminiKey || aiStatus.simulatedFailureActive) {
    return {
      available: false,
      usedAtlasVectorSearch: false,
      usedEmbeddings: false,
      reason: aiStatus.simulatedFailureActive
        ? 'Gemini API simulated failure active; query embedding skipped.'
        : 'GEMINI_API_KEY is not set; Gemini Embedding API is unavailable.',
      documents: [],
    };
  }

  // Generate query embedding via Gemini Embedding API
  let queryEmbedding;
  let embeddingModel;
  try {
    const emb = await generateEmbedding(query);
    if (!emb.usedGemini || !emb.embedding) {
      return {
        available: false,
        usedAtlasVectorSearch: false,
        usedEmbeddings: false,
        reason: emb.reason || 'Could not generate query embedding.',
        documents: [],
      };
    }
    queryEmbedding = emb.embedding;
    embeddingModel = emb.model;
  } catch (err) {
    return {
      available: false,
      usedAtlasVectorSearch: false,
      usedEmbeddings: false,
      reason: `Gemini Embedding API error: ${err.message}`,
      documents: [],
    };
  }

  // Ensure embedded docs exist for this business
  const embeddedCount = await BusinessDocument.countDocuments({
    businessId,
    embedding: { $exists: true, $ne: [] },
  });
  if (embeddedCount === 0) {
    await syncBusinessRAGIndex(businessId);
  }

  if (dbStatus.mode !== 'atlas') {
    return {
      available: false,
      usedAtlasVectorSearch: false,
      usedEmbeddings: true,
      embeddingModel,
      reason: `MongoDB Atlas Vector Search ($vectorSearch) is unavailable because the server is currently running in "${dbStatus.mode}" mode. Configure MONGODB_URI (MongoDB Atlas) and index "${vectorIndexName}" to enable live vector search.`,
      documents: [],
    };
  }

  try {
    const results = await BusinessDocument.aggregate([
      {
        $vectorSearch: {
          index: vectorIndexName,
          path: 'embedding',
          queryVector: queryEmbedding,
          numCandidates: Math.max(40, topK * 10),
          limit: topK,
          filter: { businessId: { $eq: businessId } },
        },
      },
      {
        $project: {
          businessId: 1,
          sourceType: 1,
          sourceId: 1,
          title: 1,
          content: 1,
          metadata: 1,
          score: { $meta: 'vectorSearchScore' },
        },
      },
    ]);

    // Strict defense-in-depth tenant filter
    const isolatedResults = results.filter((doc) => doc.businessId === businessId);

    return {
      available: true,
      usedAtlasVectorSearch: true,
      usedEmbeddings: true,
      embeddingModel,
      vectorIndexName,
      reason:
        isolatedResults.length === 0
          ? 'Atlas Vector Search executed successfully, but no matching historical documents were found for this business.'
          : '',
      documents: isolatedResults.map((d) => ({
        sourceType: d.sourceType,
        sourceId: d.sourceId,
        title: d.title,
        content: d.content,
        metadata: d.metadata,
        score: typeof d.score === 'number' ? Math.round(d.score * 1000) / 1000 : null,
      })),
    };
  } catch (err) {
    return {
      available: false,
      usedAtlasVectorSearch: false,
      usedEmbeddings: true,
      embeddingModel,
      vectorIndexName,
      reason: `MongoDB Atlas Vector Search ($vectorSearch) failed: ${err.message}. Ensure vector search index "${vectorIndexName}" is active on collection "businessdocuments" with filter field "businessId".`,
      documents: [],
    };
  }
}
