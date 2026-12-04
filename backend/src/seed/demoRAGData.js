import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { Product } from '../models/Product.js';
import { SalesRecord } from '../models/SalesRecord.js';
import { syncBusinessRAGIndex } from '../services/ragService.js';

async function seedDemoRAGData() {
  console.log('[seed:demoRAG] Connecting to database...');
  await connectDatabase();

  // First check if products exist
  const products = await Product.find({ isActive: true }).lean();
  console.log(`[seed:demoRAG] Found ${products.length} active products across all businesses`);

  if (products.length === 0) {
    console.log('[seed:demoRAG] No products found. Run `npm run seed` first.');
    await disconnectDatabase();
    return { success: false, message: 'No products found. Run `npm run seed` first.' };
  }

  // Group products by business
  const productsByBusiness = {};
  for (const p of products) {
    if (!productsByBusiness[p.businessId]) productsByBusiness[p.businessId] = [];
    productsByBusiness[p.businessId].push(p);
  }

  // Check existing SalesRecords
  const existingSales = await SalesRecord.countDocuments();
  console.log(`[seed:demoRAG] Existing SalesRecords: ${existingSales}`);

  // Only seed SalesRecords if none exist
  let newSalesCount = 0;
  if (existingSales === 0) {
    console.log('[seed:demoRAG] Seeding SalesRecords for RAG analytics...');

    // Helper to get product by SKU
    const getProduct = (businessId, sku) =>
      productsByBusiness[businessId]?.find(p => p.sku === sku);

    // Define historical sales specs per business
    const salesSpecs = [
      // ABC Mobile Store
      { businessId: 'abc-mobile-store', sku: 'ABC-EAR-01', daysAgo: 26, qty: 6 },
      { businessId: 'abc-mobile-store', sku: 'ABC-CHG-02', daysAgo: 19, qty: 5 },
      { businessId: 'abc-mobile-store', sku: 'ABC-EAR-01', daysAgo: 13, qty: 8 },
      { businessId: 'abc-mobile-store', sku: 'ABC-SPK-05', daysAgo: 8, qty: 3 },
      { businessId: 'abc-mobile-store', sku: 'ABC-WAT-03', daysAgo: 4, qty: 2 },
      { businessId: 'abc-mobile-store', sku: 'ABC-NCK-06', daysAgo: 2, qty: 4 },

      // Fashion Hub
      { businessId: 'fashion-hub', sku: 'FH-SHT-01', daysAgo: 24, qty: 6 },
      { businessId: 'fashion-hub', sku: 'FH-JNS-02', daysAgo: 16, qty: 4 },
      { businessId: 'fashion-hub', sku: 'FH-KRT-03', daysAgo: 9, qty: 3 },
      { businessId: 'fashion-hub', sku: 'FH-SNK-04', daysAgo: 3, qty: 5 },

      // Fresh Mart
      { businessId: 'fresh-mart', sku: 'FM-RIC-01', daysAgo: 22, qty: 10 },
      { businessId: 'fresh-mart', sku: 'FM-OIL-02', daysAgo: 18, qty: 8 },
      { businessId: 'fresh-mart', sku: 'FM-ATA-05', daysAgo: 12, qty: 6 },
      { businessId: 'fresh-mart', sku: 'FM-MNG-04', daysAgo: 6, qty: 4 },
      { businessId: 'fresh-mart', sku: 'FM-HNY-03', daysAgo: 1, qty: 2 },
    ];

    const salesRecords = [];
    for (const spec of salesSpecs) {
      const product = getProduct(spec.businessId, spec.sku);
      if (!product) {
        console.warn(`[seed:demoRAG] Product not found: ${spec.sku} in ${spec.businessId}`);
        continue;
      }
      const saleDate = new Date(Date.now() - spec.daysAgo * 24 * 3600 * 1000);
      salesRecords.push({
        businessId: spec.businessId,
        productName: product.name,
        quantity: spec.qty,
        unitPrice: product.price,
        totalAmount: product.price * spec.qty,
        saleDate,
      });
    }

    if (salesRecords.length > 0) {
      await SalesRecord.insertMany(salesRecords);
      newSalesCount = salesRecords.length;
      console.log(`[seed:demoRAG] Inserted ${newSalesCount} SalesRecords`);
    }
  } else {
    console.log('[seed:demoRAG] SalesRecords already exist, skipping SalesRecord seed.');
  }

  // Now sync RAG index for all businesses that have products
  console.log('[seed:demoRAG] Syncing RAG index (generating embeddings)...');
  const businessIds = Object.keys(productsByBusiness);
  let totalSynced = 0;
  let totalEmbedded = 0;

  for (const businessId of businessIds) {
    try {
      console.log(`[seed:demoRAG] Syncing RAG for ${businessId}...`);
      const result = await syncBusinessRAGIndex(businessId, { forceReembed: true });
      console.log(`[seed:demoRAG] ${businessId}: synced=${result.syncedCount}, embedded=${result.embeddedNowCount}`);
      if (result.embeddingError) {
        console.error(`[seed:demoRAG] ${businessId} embedding error:`, result.embeddingError);
      }
      totalSynced += result.syncedCount;
      totalEmbedded += result.embeddedNowCount;
    } catch (err) {
      console.error(`[seed:demoRAG] RAG sync failed for ${businessId}:`, err.message);
    }
  }

  // Get final RAG status
  console.log('\n[seed:demoRAG] Final RAG Status:');
  for (const businessId of businessIds) {
    const { getRAGSystemStatus } = await import('../services/ragService.js');
    const status = await getRAGSystemStatus(businessId);
    console.log(`  ${businessId}:`, {
      available: status.available,
      totalDocuments: status.totalDocuments,
      embeddedDocuments: status.embeddedDocuments,
      reason: status.reason,
    });
  }

  await disconnectDatabase();
  console.log('[seed:demoRAG] Done.');
  return {
    success: true,
    message: `Seeded ${newSalesCount} SalesRecords, synced ${totalSynced} documents, embedded ${totalEmbedded} new vectors.`,
    newSalesCount,
    totalSynced,
    totalEmbedded,
  };
}

// Allow running directly
if (process.argv[1] && process.argv[1].endsWith('demoRAGData.js')) {
  seedDemoRAGData()
    .then(result => {
      console.log(result);
      process.exit(0);
    })
    .catch(err => {
      console.error('[seed:demoRAG] Failed:', err);
      process.exit(1);
    });
}