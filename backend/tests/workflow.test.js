import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { connectDatabase, disconnectDatabase, setSimulatedDbDown } from '../src/config/db.js';
import { seedIfEmpty } from '../src/seed/seedData.js';
import { createApp } from '../src/app.js';
import { Product } from '../src/models/Product.js';
import { Order } from '../src/models/Order.js';
import { setSimulatedGeminiFailure } from '../src/agents/aiClient.js';
import { setSimulatedNotificationFailure } from '../src/agents/followUpAgent.js';

let server;
let baseUrl;

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test.before(async () => {
  process.env.DEMO_MEMORY_DB = 'true';
  process.env.JWT_SECRET = 'test-secret-key';
  delete process.env.MONGODB_URI;
  delete process.env.GEMINI_API_KEY;

  await connectDatabase();
  await seedIfEmpty();

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDatabase();
});

test('Multi-business tenant isolation prevents cross-store access', async () => {
  const abcLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'rajesh@abcmobile.in', password: 'DemoPassword123!' },
  });
  assert.equal(abcLogin.status, 200);
  const abcToken = abcLogin.data.token;

  const fhLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'priya@fashionhub.in', password: 'DemoPassword123!' },
  });
  assert.equal(fhLogin.status, 200);
  const fhToken = fhLogin.data.token;

  // ABC owner sees only ABC products; Fashion Hub owner sees only Fashion Hub products
  const abcProds = await api('/api/owner/products', { token: abcToken });
  const fhProds = await api('/api/owner/products', { token: fhToken });
  assert.ok(abcProds.data.products.every((p) => p.businessId === 'abc-mobile-store'));
  assert.ok(fhProds.data.products.every((p) => p.businessId === 'fashion-hub'));

  // ABC owner trying to update a Fashion Hub product gets 404
  const fhProductId = fhProds.data.products[0]._id;
  const crossEdit = await api(`/api/owner/products/${fhProductId}`, {
    method: 'PUT',
    token: abcToken,
    body: { price: 1 },
  });
  assert.equal(crossEdit.status, 404);
});

test('Complete end-to-end workflow: 10 wireless earphones @ ₹500 -> ₹5,000 & stock 15 -> 5', async () => {
  const login = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'rajesh@abcmobile.in', password: 'DemoPassword123!' },
  });
  const ownerToken = login.data.token;

  const earphoneBefore = await Product.findOne({
    businessId: 'abc-mobile-store',
    name: 'Wireless Earphones',
  }).lean();
  assert.equal(earphoneBefore.stock, 15);
  assert.equal(earphoneBefore.price, 500);

  // 1. Customer submits enquiry
  const enqRes = await api('/api/public/stores/abc-mobile-store/enquiries', {
    method: 'POST',
    body: {
      customerName: 'Rahul Verma',
      customerPhone: '+91 98111 55443',
      message: 'I need 10 wireless earphones. Can you deliver tomorrow?',
    },
  });
  assert.equal(enqRes.status, 201);
  assert.equal(enqRes.data.enquiry.status, 'quoted');
  assert.equal(enqRes.data.quotation.totalAmount, 5000);
  assert.equal(enqRes.data.quotation.status, 'pending_approval');

  const quoteId = enqRes.data.quotation._id;
  const quoteToken = enqRes.data.quotation.accessToken;

  // 2. Customer CANNOT accept before owner approval
  const prematureAccept = await api(`/api/public/quotations/${quoteToken}/respond`, {
    method: 'POST',
    body: { decision: 'accept' },
  });
  assert.equal(prematureAccept.status, 400);

  // 3. Owner approves quotation -> Order must NOT be created yet, stock must still be 15
  const ownerApprove = await api(`/api/owner/quotations/${quoteId}/decision`, {
    method: 'POST',
    token: ownerToken,
    body: { decision: 'approve' },
  });
  assert.equal(ownerApprove.status, 200);
  assert.equal(ownerApprove.data.quotation.status, 'approved');

  const orderBeforeCustomerAccept = await Order.findOne({ quotationId: quoteId });
  assert.equal(orderBeforeCustomerAccept, null);

  const stockAfterOwnerApprove = await Product.findById(earphoneBefore._id).lean();
  assert.equal(stockAfterOwnerApprove.stock, 15);

  // 4. Customer accepts quotation -> Order created, stock reduced 15 -> 5
  const custAccept = await api(`/api/public/quotations/${quoteToken}/respond`, {
    method: 'POST',
    body: { decision: 'accept' },
  });
  assert.equal(custAccept.status, 200);
  assert.ok(custAccept.data.order.orderNumber.startsWith('ORD-'));
  assert.equal(custAccept.data.order.totalAmount, 5000);

  const stockAfterOrder = await Product.findById(earphoneBefore._id).lean();
  assert.equal(stockAfterOrder.stock, 5);

  // 5. Duplicate order attempt on same quotation is blocked (409) and stock stays 5
  const dupOrder = await api(`/api/public/quotations/${quoteToken}/respond`, {
    method: 'POST',
    body: { decision: 'accept' },
  });
  assert.equal(dupOrder.status, 409);
  assert.equal(dupOrder.data.code, 'DUPLICATE_ORDER_ATTEMPT');
  const stockAfterDupAttempt = await Product.findById(earphoneBefore._id).lean();
  assert.equal(stockAfterDupAttempt.stock, 5);
});

test('Error scenarios: missing info, duplicate enquiry, shortage, owner/customer rejection, Gemini/Notification/DB failures', async () => {
  const login = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'rajesh@abcmobile.in', password: 'DemoPassword123!' },
  });
  const ownerToken = login.data.token;

  // A. Missing info & customer clarification resumption
  const missingRes = await api('/api/public/stores/abc-mobile-store/enquiries', {
    method: 'POST',
    body: {
      customerName: 'Kiran',
      customerPhone: '+91 90000 11111',
      message: 'Hello, I want to place an order soon.',
    },
  });
  assert.equal(missingRes.status, 201);
  assert.equal(missingRes.data.enquiry.status, 'needs_info');

  const replyRes = await api(`/api/public/enquiries/${missingRes.data.enquiry._id}/reply`, {
    method: 'POST',
    body: {
      message: '2 USB-C 65W Fast Charger tomorrow',
      trackingToken: missingRes.data.enquiry.trackingToken,
    },
  });
  assert.equal(replyRes.status, 200);
  assert.equal(replyRes.data.enquiry.status, 'quoted');

  // B. Duplicate enquiry blocked
  const dupMsg = 'Need 2 Portable Bluetooth Speaker today';
  const firstEnq = await api('/api/public/stores/abc-mobile-store/enquiries', {
    method: 'POST',
    body: { customerName: 'Meera', customerPhone: '+91 90000 22222', message: dupMsg },
  });
  assert.equal(firstEnq.data.enquiry.status, 'quoted');

  const secondEnq = await api('/api/public/stores/abc-mobile-store/enquiries', {
    method: 'POST',
    body: { customerName: 'Meera', customerPhone: '+91 90000 22222', message: dupMsg },
  });
  assert.equal(secondEnq.data.enquiry.status, 'duplicate');

  // C. Owner rejection -> no order created
  const rejQuoteId = firstEnq.data.quotation._id;
  const ownerRej = await api(`/api/owner/quotations/${rejQuoteId}/decision`, {
    method: 'POST',
    token: ownerToken,
    body: { decision: 'reject', rejectionReason: 'Out of delivery zone' },
  });
  assert.equal(ownerRej.status, 200);
  assert.equal(ownerRej.data.quotation.status, 'rejected');

  // D. Customer rejection -> no order created
  const custDeclineQuoteId = replyRes.data.quotation._id;
  const custDeclineToken = replyRes.data.quotation.accessToken;
  await api(`/api/owner/quotations/${custDeclineQuoteId}/decision`, {
    method: 'POST',
    token: ownerToken,
    body: { decision: 'approve' },
  });
  const declined = await api(`/api/public/quotations/${custDeclineToken}/respond`, {
    method: 'POST',
    body: { decision: 'decline' },
  });
  assert.equal(declined.status, 200);
  assert.equal(declined.data.quotation.status, 'declined');
  assert.equal(declined.data.order, null);

  // E. Insufficient stock -> shortage_pending + owner adjustment resolution
  const shortEnq = await api('/api/public/stores/abc-mobile-store/enquiries', {
    method: 'POST',
    body: {
      customerName: 'Suresh',
      customerPhone: '+91 90000 33333',
      message: 'I need 50 Smartwatch Pro AMOLED tomorrow',
    },
  });
  assert.equal(shortEnq.data.enquiry.status, 'shortage_pending');
  const wfId = shortEnq.data.workflow._id;

  const neckband = await Product.findOne({
    businessId: 'abc-mobile-store',
    name: 'Neckband Wireless Pro',
  }).lean();
  const resolved = await api(`/api/owner/workflows/${wfId}/resolve-shortage`, {
    method: 'POST',
    token: ownerToken,
    body: {
      resolutionType: 'adjust_items',
      adjustedItems: [{ productId: neckband._id, quantity: 2 }],
    },
  });
  assert.equal(resolved.status, 200);
  assert.equal(resolved.data.quotation.totalAmount, 1300);

  // F. Notification failure + Retry Notification ONLY (without recreating order)
  setSimulatedNotificationFailure(true);
  await api(`/api/owner/quotations/${resolved.data.quotation._id}/decision`, {
    method: 'POST',
    token: ownerToken,
    body: { decision: 'approve' },
  });
  const orderWithNotifFail = await api(
    `/api/public/quotations/${resolved.data.quotation.accessToken}/respond`,
    { method: 'POST', body: { decision: 'accept' } }
  );
  assert.equal(orderWithNotifFail.status, 200);
  assert.equal(orderWithNotifFail.data.notificationSuccess, false);
  const notifId = orderWithNotifFail.data.notificationId;

  setSimulatedNotificationFailure(false);
  const retriedNotif = await api(`/api/owner/notifications/${notifId}/retry`, {
    method: 'POST',
    token: ownerToken,
  });
  assert.equal(retriedNotif.status, 200);
  assert.equal(retriedNotif.data.success, true);

  // G. Gemini API Failure + Workflow Recovery
  process.env.GEMINI_API_KEY = 'fake-test-key-for-simulation';
  setSimulatedGeminiFailure(true);
  const failedAiEnq = await api('/api/public/stores/abc-mobile-store/enquiries', {
    method: 'POST',
    body: {
      customerName: 'Vikash',
      customerPhone: '+91 90000 44444',
      message: 'Need 2 Tempered Glass Screen Guard',
    },
  });
  assert.equal(failedAiEnq.data.enquiry.status, 'failed');

  setSimulatedGeminiFailure(false);
  delete process.env.GEMINI_API_KEY;
  const recovered = await api(`/api/owner/workflows/${failedAiEnq.data.workflow._id}/retry`, {
    method: 'POST',
    token: ownerToken,
  });
  assert.equal(recovered.status, 200);
  assert.equal(recovered.data.enquiry.status, 'quoted');

  // H. DB Connection Failure -> 503 Guard & Safe Restore
  setSimulatedDbDown(true);
  const dbDownRes = await api('/api/public/stores');
  assert.equal(dbDownRes.status, 503);
  assert.equal(dbDownRes.data.code, 'DB_UNAVAILABLE');
  setSimulatedDbDown(false);
  const dbRestoredRes = await api('/api/public/stores');
  assert.equal(dbRestoredRes.status, 200);
});

test('Customer & Owner auth separation, experience-based registration, RAG status, Query Desk, Inventory Forecasting & Advisor', async () => {
  // 1. Customer Registration & Login + Role Isolation
  const custReg = await api('/api/auth/customer/register', {
    method: 'POST',
    body: {
      name: 'Riya Kapoor',
      email: 'riya.buyer@example.com',
      password: 'Password123!',
      phone: '+91 98700 11223',
      city: 'Mumbai',
    },
  });
  assert.equal(custReg.status, 201);
  assert.equal(custReg.data.user.role, 'customer');
  const customerToken = custReg.data.token;

  // Customer cannot access owner routes (403)
  const customerBlockedFromOwner = await api('/api/owner/dashboard', { token: customerToken });
  assert.equal(customerBlockedFromOwner.status, 403);

  // Customer cannot log in via Owner Login endpoint (403)
  const customerViaOwnerLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'riya.buyer@example.com', password: 'Password123!' },
  });
  assert.equal(customerViaOwnerLogin.status, 403);

  // Logged-in customer submits enquiry to Fashion Hub and sees it in Customer Portal
  const custEnq = await api('/api/public/stores/fashion-hub/enquiries', {
    method: 'POST',
    token: customerToken,
    body: {
      customerName: 'Riya Kapoor',
      customerPhone: '+91 98700 11223',
      customerEmail: 'riya.buyer@example.com',
      message: 'I need 2 Cotton Casual Shirts tomorrow',
    },
  });
  assert.equal(custEnq.status, 201);
  const custPortal = await api('/api/customer/portal', { token: customerToken });
  assert.equal(custPortal.status, 200);
  assert.ok(custPortal.data.enquiries.length >= 1);
  assert.ok(custPortal.data.quotations.length >= 1);

  // 2. Owner Registration with Business Experience, Location, PIN, Main Goal + Update Settings
  const ownerReg = await api('/api/auth/register', {
    method: 'POST',
    body: {
      ownerName: 'Karan Joshi',
      email: 'karan@newstartup.in',
      password: 'Password123!',
      businessName: 'Karan Gadgets Hub',
      categories: ['electronics'],
      businessExperience: 'planning',
      country: 'India',
      state: 'Maharashtra',
      city: 'Pune',
      pinCode: '411001',
      mainGoal: 'find_profitable_products',
    },
  });
  assert.equal(ownerReg.status, 201);
  assert.equal(ownerReg.data.business.businessExperience, 'planning');
  assert.equal(ownerReg.data.business.pinCode, '411001');
  const newOwnerToken = ownerReg.data.token;

  // Owner cannot access customer portal (403)
  const ownerBlockedFromCust = await api('/api/customer/portal', { token: newOwnerToken });
  assert.equal(ownerBlockedFromCust.status, 403);

  // New owner updates settings
  const updatedSettings = await api('/api/owner/settings', {
    method: 'PUT',
    token: newOwnerToken,
    body: { businessExperience: 'less_than_6_months', mainGoal: 'increase_sales' },
  });
  assert.equal(updatedSettings.status, 200);
  assert.equal(updatedSettings.data.business.businessExperience, 'less_than_6_months');

  // 3. Experience-Based AI Business Advisor across 3 tiers
  const freshMartLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'amit@freshmart.in', password: 'DemoPassword123!' },
  });
  const abcLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'rajesh@abcmobile.in', password: 'DemoPassword123!' },
  });
  const fhLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'priya@fashionhub.in', password: 'DemoPassword123!' },
  });

  const [freshAdvice, abcAdvice, fhAdvice] = await Promise.all([
    api('/api/owner/advisor', { token: freshMartLogin.data.token }),
    api('/api/owner/advisor', { token: abcLogin.data.token }),
    api('/api/owner/advisor', { token: fhLogin.data.token }),
  ]);
  assert.equal(freshAdvice.data.tier, 'new_startup');
  assert.equal(abcAdvice.data.tier, 'growing');
  assert.equal(fhAdvice.data.tier, 'existing');
  assert.ok(freshAdvice.data.marketInfoAttribution.source);
  assert.ok(freshAdvice.data.marketInfoAttribution.date);

  // 4. Genuine RAG Sync & Honest Status (does not pretend Atlas Vector Search is active in memory_demo)
  const ragSync = await api('/api/owner/rag/sync', {
    method: 'POST',
    token: abcLogin.data.token,
    body: {},
  });
  assert.equal(ragSync.status, 200);
  assert.ok(ragSync.data.syncedCount >= 5);
  assert.equal(ragSync.data.status.available, false);

  // 5. Owner Query Desk + History
  const askRes = await api('/api/owner/query-desk/ask', {
    method: 'POST',
    token: abcLogin.data.token,
    body: { question: 'Which products are selling the most?' },
  });
  assert.equal(askRes.status, 200);
  assert.ok(askRes.data.assistantMessage.content.length > 20);
  assert.equal(askRes.data.assistantMessage.ragStatus.usedAtlasVectorSearch, false);

  const histRes = await api('/api/owner/query-desk/history', { token: abcLogin.data.token });
  assert.equal(histRes.status, 200);
  assert.equal(histRes.data.messages.length, 2);

  // 6. AI Inventory Intelligence & Reorder Review (does NOT modify stock automatically)
  const intelRes = await api('/api/owner/inventory-insights', { token: abcLogin.data.token });
  assert.equal(intelRes.status, 200);
  assert.ok(intelRes.data.insights.salesTrends.length === 4);
  assert.ok(intelRes.data.aiExplanation.explanation.length > 10);

  const firstSuggestion = intelRes.data.insights.reorderSuggestions[0];
  if (firstSuggestion) {
    const stockBefore = firstSuggestion.currentStock;
    const revRes = await api('/api/owner/inventory-insights/reorder-review', {
      method: 'POST',
      token: abcLogin.data.token,
      body: {
        productId: firstSuggestion.productId,
        status: 'approved_for_manual_po',
        suggestedQty: firstSuggestion.suggestedReorderQty,
      },
    });
    assert.equal(revRes.status, 200);
    const prodAfter = await Product.findById(firstSuggestion.productId).lean();
    assert.equal(prodAfter.stock, stockBefore);
  }

  // 7. Business Analytics & Upgraded AI Activity Centre
  const analyticsRes = await api('/api/owner/analytics', { token: abcLogin.data.token });
  assert.equal(analyticsRes.status, 200);
  assert.ok(analyticsRes.data.analytics.kpis.totalRevenue > 0);

  const activityRes = await api('/api/owner/activities', { token: abcLogin.data.token });
  assert.equal(activityRes.status, 200);
  assert.ok(activityRes.data.activeAgentState);
  assert.ok(activityRes.data.pendingApprovals);
});
