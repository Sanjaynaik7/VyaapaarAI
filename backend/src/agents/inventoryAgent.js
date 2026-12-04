import { Product } from '../models/Product.js';

function scoreProductMatch(query, product) {
  const q = query.toLowerCase().trim();
  const name = product.name.toLowerCase().trim();
  if (!q) return 0;
  if (name === q) return 100;
  if (name.includes(q) || q.includes(name)) return 80;

  const qTokens = q.split(/\s+/).filter((t) => t.length > 2);
  const nameTokens = name.split(/\s+/).filter((t) => t.length > 2);
  let overlap = 0;
  for (const qt of qTokens) {
    const singular = qt.replace(/s$/, '');
    if (nameTokens.some((nt) => nt.includes(singular) || singular.includes(nt.replace(/s$/, '')))) {
      overlap += 1;
    }
  }
  return qTokens.length > 0 ? Math.round((overlap / qTokens.length) * 70) : 0;
}

/**
 * Agent 2: Inventory Agent
 * Strictly queries MongoDB for the given businessId. Never invents stock.
 */
export async function runInventoryAgent({ businessId, extractedItems = [] }) {
  const products = await Product.find({ businessId, isActive: true }).lean();

  const checkedItems = [];
  const shortages = [];
  const alternatives = [];

  for (const reqItem of extractedItems) {
    const query = reqItem.productQuery || '';
    const requestedQty = Number(reqItem.quantity) || 0;

    let bestProduct = null;
    let bestScore = 0;
    for (const p of products) {
      const score = scoreProductMatch(query, p);
      if (score > bestScore) {
        bestScore = score;
        bestProduct = p;
      }
    }

    if (!bestProduct || bestScore < 30) {
      shortages.push({
        productQuery: query,
        reason: 'PRODUCT_NOT_FOUND',
        requestedQty,
        availableStock: 0,
        message: `No active product matching "${query}" was found in this store's inventory.`,
      });
      // Suggest top in-stock products
      const fallbackAlts = products
        .filter((p) => p.stock > 0)
        .slice(0, 3)
        .map((p) => ({
          productId: p._id.toString(),
          name: p.name,
          category: p.category,
          price: p.price,
          stock: p.stock,
          unit: p.unit,
        }));
      alternatives.push(...fallbackAlts);
      continue;
    }

    const availableStock = bestProduct.stock;
    const isShort = availableStock < requestedQty;

    checkedItems.push({
      productId: bestProduct._id.toString(),
      productName: bestProduct.name,
      sku: bestProduct.sku,
      category: bestProduct.category,
      unitPrice: bestProduct.price,
      unit: bestProduct.unit,
      requestedQty,
      availableStock,
      sufficient: !isShort,
    });

    if (isShort) {
      shortages.push({
        productId: bestProduct._id.toString(),
        productName: bestProduct.name,
        reason: availableStock === 0 ? 'OUT_OF_STOCK' : 'INSUFFICIENT_STOCK',
        requestedQty,
        availableStock,
        shortfall: requestedQty - availableStock,
        message: `Requested ${requestedQty} ${bestProduct.unit}(s) of ${bestProduct.name}, but only ${availableStock} in stock.`,
      });

      // Suggest alternatives in same category (or other in-stock items) that can fulfill or partially fulfill
      const sameCatAlts = products.filter(
        (p) =>
          p._id.toString() !== bestProduct._id.toString() &&
          p.stock > 0 &&
          p.category === bestProduct.category
      );
      const otherAlts = products.filter(
        (p) =>
          p._id.toString() !== bestProduct._id.toString() &&
          p.stock >= requestedQty &&
          p.category !== bestProduct.category
      );
      for (const alt of [...sameCatAlts, ...otherAlts].slice(0, 3)) {
        if (!alternatives.some((a) => a.productId === alt._id.toString())) {
          alternatives.push({
            productId: alt._id.toString(),
            name: alt.name,
            category: alt.category,
            price: alt.price,
            stock: alt.stock,
            unit: alt.unit,
          });
        }
      }
    }
  }

  return {
    hasShortage: shortages.length > 0 || checkedItems.length === 0,
    checkedItems,
    shortages,
    alternatives,
  };
}
