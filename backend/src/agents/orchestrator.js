import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { Business } from '../models/Business.js';
import { Enquiry } from '../models/Enquiry.js';
import { Quotation } from '../models/Quotation.js';
import { Workflow } from '../models/Workflow.js';
import { Product } from '../models/Product.js';
import { logAIActivity } from './activityLogger.js';
import { getAIConfigStatus, AIProviderError, generateWithGemini } from './aiClient.js';
import { runCustomerEnquiryAgent } from './enquiryAgent.js';
import { runInventoryAgent } from './inventoryAgent.js';
import { runPricingQuotationAgent, calculateQuotationTotals } from './pricingQuotationAgent.js';
import { runOrderManagementAgent, OrderGuardError } from './orderManagementAgent.js';
import { runCustomerFollowUpAgent, retryFailedNotification } from './followUpAgent.js';
import { emitBusinessEvent, emitEnquiryEvent, emitTrackingEvent } from '../services/socketService.js';
import { OwnerQueryMessage } from '../models/OwnerQueryMessage.js';
import { computeInventoryIntelligence } from '../services/inventoryIntelligenceService.js';
import { retrieveRelevantContext, syncBusinessRAGIndex } from '../services/ragService.js';
import { getExperienceBasedBusinessAdvice } from '../services/businessAdvisorService.js';

const IntakeState = Annotation.Root({
  businessId: Annotation({ reducer: (_, y) => y }),
  enquiryId: Annotation({ reducer: (_, y) => y }),
  workflowId: Annotation({ reducer: (_, y) => y }),
  rawMessage: Annotation({ reducer: (_, y) => y }),
  customerPhone: Annotation({ reducer: (_, y) => y }),
  customerEmail: Annotation({ reducer: (_, y) => y }),
  skipDuplicateCheck: Annotation({ reducer: (_, y) => y, default: () => false }),
  isDemoMode: Annotation({ reducer: (_, y) => y, default: () => true }),
  isDuplicate: Annotation({ reducer: (_, y) => y, default: () => false }),
  duplicateOfEnquiryId: Annotation({ reducer: (_, y) => y, default: () => null }),
  extractedData: Annotation({ reducer: (_, y) => y, default: () => null }),
  missingFields: Annotation({ reducer: (_, y) => y, default: () => [] }),
  clarificationPrompt: Annotation({ reducer: (_, y) => y, default: () => '' }),
  inventoryResult: Annotation({ reducer: (_, y) => y, default: () => null }),
  quotationId: Annotation({ reducer: (_, y) => y, default: () => null }),
  quotationNumber: Annotation({ reducer: (_, y) => y, default: () => null }),
  pauseReason: Annotation({ reducer: (_, y) => y, default: () => null }),
  error: Annotation({ reducer: (_, y) => y, default: () => null }),
});

const FulfillmentState = Annotation.Root({
  businessId: Annotation({ reducer: (_, y) => y }),
  enquiryId: Annotation({ reducer: (_, y) => y }),
  workflowId: Annotation({ reducer: (_, y) => y }),
  quotationId: Annotation({ reducer: (_, y) => y }),
  isDemoMode: Annotation({ reducer: (_, y) => y, default: () => true }),
  orderId: Annotation({ reducer: (_, y) => y, default: () => null }),
  orderNumber: Annotation({ reducer: (_, y) => y, default: () => null }),
  stockUpdates: Annotation({ reducer: (_, y) => y, default: () => [] }),
  notificationSuccess: Annotation({ reducer: (_, y) => y, default: () => false }),
  notificationId: Annotation({ reducer: (_, y) => y, default: () => null }),
  error: Annotation({ reducer: (_, y) => y, default: () => null }),
  errorCode: Annotation({ reducer: (_, y) => y, default: () => null }),
});

function emitWorkflowSnapshot(workflow, extra = {}) {
  if (!workflow) return;
  const payload = {
    workflowId: workflow._id.toString(),
    enquiryId: workflow.enquiryId.toString(),
    businessId: workflow.businessId,
    currentStep: workflow.currentStep,
    status: workflow.status,
    ...extra,
  };
  emitBusinessEvent(workflow.businessId, 'workflow_update', payload);
  emitEnquiryEvent(workflow.enquiryId, 'workflow_update', payload);
}

// Build LangGraph Intake Graph: parse_enquiry -> check_inventory -> generate_quotation
function buildIntakeGraph() {
  const graph = new StateGraph(IntakeState)
    .addNode('parse_enquiry', async (state) => {
      await Workflow.findByIdAndUpdate(state.workflowId, {
        currentStep: 'enquiry_parsing',
        status: 'running',
        errorDetails: '',
      });
      await logAIActivity({
        businessId: state.businessId,
        workflowId: state.workflowId,
        enquiryId: state.enquiryId,
        agentName: 'Customer Enquiry Agent',
        eventType: 'agent_started',
        title: 'Parsing customer enquiry',
        description: `Analyzing message: "${state.rawMessage}"`,
        isDemoMode: state.isDemoMode,
      });

      const res = await runCustomerEnquiryAgent({
        businessId: state.businessId,
        enquiryId: state.enquiryId,
        rawMessage: state.rawMessage,
        customerPhone: state.customerPhone,
        customerEmail: state.customerEmail,
        skipDuplicateCheck: state.skipDuplicateCheck,
      });

      await Enquiry.findByIdAndUpdate(state.enquiryId, {
        messageHash: res.messageHash,
        extractedData: res.extractedData,
        missingFields: res.missingFields,
        clarificationPrompt: res.clarificationPrompt,
      });

      if (res.isDuplicate) {
        await Enquiry.findByIdAndUpdate(state.enquiryId, {
          status: 'duplicate',
          duplicateOfEnquiryId: res.duplicateOfEnquiryId,
        });
        await Workflow.findByIdAndUpdate(state.workflowId, {
          currentStep: 'cancelled',
          status: 'cancelled',
          errorDetails: 'Duplicate enquiry detected within active window.',
          stateSnapshot: { duplicateOfEnquiryId: res.duplicateOfEnquiryId },
        });
        await logAIActivity({
          businessId: state.businessId,
          workflowId: state.workflowId,
          enquiryId: state.enquiryId,
          agentName: 'Customer Enquiry Agent',
          eventType: 'duplicate_blocked',
          title: 'Duplicate enquiry detected & linked',
          description: 'Blocked duplicate processing for identical recent enquiry.',
          metadata: { duplicateOfEnquiryId: res.duplicateOfEnquiryId },
          severity: 'warning',
          isDemoMode: res.isDemoMode,
        });
        return {
          isDuplicate: true,
          duplicateOfEnquiryId: res.duplicateOfEnquiryId,
          pauseReason: 'duplicate',
          isDemoMode: res.isDemoMode,
        };
      }

      if (res.missingFields.length > 0) {
        await Enquiry.findByIdAndUpdate(state.enquiryId, {
          status: 'needs_info',
          $push: {
            conversationHistory: { role: 'ai', text: res.clarificationPrompt },
          },
        });
        const wf = await Workflow.findByIdAndUpdate(
          state.workflowId,
          {
            currentStep: 'awaiting_customer_info',
            status: 'paused',
            stateSnapshot: {
              missingFields: res.missingFields,
              clarificationPrompt: res.clarificationPrompt,
              extractedData: res.extractedData,
            },
          },
          { new: true }
        );
        await logAIActivity({
          businessId: state.businessId,
          workflowId: state.workflowId,
          enquiryId: state.enquiryId,
          agentName: 'Customer Enquiry Agent',
          eventType: 'missing_info_requested',
          title: 'Missing enquiry details — paused for customer reply',
          description: res.clarificationPrompt,
          metadata: { missingFields: res.missingFields },
          severity: 'warning',
          isDemoMode: res.isDemoMode,
        });
        emitWorkflowSnapshot(wf);
        return {
          extractedData: res.extractedData,
          missingFields: res.missingFields,
          clarificationPrompt: res.clarificationPrompt,
          pauseReason: 'missing_info',
          isDemoMode: res.isDemoMode,
        };
      }

      await logAIActivity({
        businessId: state.businessId,
        workflowId: state.workflowId,
        enquiryId: state.enquiryId,
        agentName: 'Customer Enquiry Agent',
        eventType: 'agent_completed',
        title: 'Structured enquiry extracted',
        description: `Items: ${res.extractedData.items.map((i) => `${i.quantity}x ${i.productQuery}`).join(', ')} (${res.extractedData.deliveryPreference})`,
        metadata: res.extractedData,
        severity: 'success',
        isDemoMode: res.isDemoMode,
      });

      return {
        extractedData: res.extractedData,
        missingFields: [],
        isDemoMode: res.isDemoMode,
      };
    })
    .addNode('check_inventory', async (state) => {
      await Workflow.findByIdAndUpdate(state.workflowId, {
        currentStep: 'inventory_check',
        status: 'running',
      });
      await logAIActivity({
        businessId: state.businessId,
        workflowId: state.workflowId,
        enquiryId: state.enquiryId,
        agentName: 'Inventory Agent',
        eventType: 'agent_started',
        title: 'Checking live MongoDB inventory',
        description: 'Verifying actual stock levels and product availability.',
        isDemoMode: state.isDemoMode,
      });

      const invResult = await runInventoryAgent({
        businessId: state.businessId,
        extractedItems: state.extractedData?.items || [],
      });

      // Update matched product IDs on Enquiry
      if (invResult.checkedItems.length > 0) {
        await Enquiry.findByIdAndUpdate(state.enquiryId, {
          'extractedData.items': invResult.checkedItems.map((ci) => ({
            productQuery: ci.productName,
            matchedProductId: ci.productId,
            matchedProductName: ci.productName,
            quantity: ci.requestedQty,
          })),
        });
      }

      if (invResult.hasShortage) {
        await Enquiry.findByIdAndUpdate(state.enquiryId, { status: 'shortage_pending' });
        const wf = await Workflow.findByIdAndUpdate(
          state.workflowId,
          {
            currentStep: 'awaiting_shortage_resolution',
            status: 'paused',
            stateSnapshot: {
              extractedData: state.extractedData,
              inventoryResult: invResult,
            },
          },
          { new: true }
        );
        await logAIActivity({
          businessId: state.businessId,
          workflowId: state.workflowId,
          enquiryId: state.enquiryId,
          agentName: 'Inventory Agent',
          eventType: 'shortage_detected',
          title: 'Stock shortage detected — awaiting owner resolution',
          description: invResult.shortages.map((s) => s.message).join(' '),
          metadata: { shortages: invResult.shortages, alternatives: invResult.alternatives },
          severity: 'warning',
          isDemoMode: state.isDemoMode,
        });
        emitWorkflowSnapshot(wf);
        return { inventoryResult: invResult, pauseReason: 'shortage' };
      }

      await logAIActivity({
        businessId: state.businessId,
        workflowId: state.workflowId,
        enquiryId: state.enquiryId,
        agentName: 'Inventory Agent',
        eventType: 'inventory_checked',
        title: 'Inventory verified — sufficient stock available',
        description: invResult.checkedItems
          .map((i) => `${i.productName}: requested ${i.requestedQty}, available ${i.availableStock}`)
          .join('; '),
        metadata: { checkedItems: invResult.checkedItems },
        severity: 'success',
        isDemoMode: state.isDemoMode,
      });

      return { inventoryResult: invResult };
    })
    .addNode('generate_quotation', async (state) => {
      await Workflow.findByIdAndUpdate(state.workflowId, {
        currentStep: 'quotation_generation',
        status: 'running',
      });

      const enquiry = await Enquiry.findById(state.enquiryId);
      const quotation = await runPricingQuotationAgent({
        businessId: state.businessId,
        enquiry,
        checkedItems: state.inventoryResult.checkedItems,
        deliveryDetails: state.extractedData?.deliveryPreference || 'Standard delivery',
      });

      enquiry.quotationId = quotation._id;
      enquiry.status = 'quoted';
      await enquiry.save();

      const wf = await Workflow.findByIdAndUpdate(
        state.workflowId,
        {
          currentStep: 'awaiting_owner_approval',
          status: 'paused',
          stateSnapshot: {
            extractedData: state.extractedData,
            inventoryResult: state.inventoryResult,
            quotationId: quotation._id.toString(),
          },
        },
        { new: true }
      );

      await logAIActivity({
        businessId: state.businessId,
        workflowId: state.workflowId,
        enquiryId: state.enquiryId,
        agentName: 'Pricing & Quotation Agent',
        eventType: 'quotation_generated',
        title: `Quotation ${quotation.quotationNumber} generated (₹${quotation.totalAmount})`,
        description: `Calculated from real catalog prices. Paused for owner approval.`,
        metadata: {
          quotationId: quotation._id.toString(),
          quotationNumber: quotation.quotationNumber,
          totalAmount: quotation.totalAmount,
          accessToken: quotation.accessToken,
        },
        severity: 'info',
        isDemoMode: state.isDemoMode,
      });

      await logAIActivity({
        businessId: state.businessId,
        workflowId: state.workflowId,
        enquiryId: state.enquiryId,
        agentName: 'Main Orchestrator',
        eventType: 'waiting_owner_approval',
        title: `Paused: Waiting for owner approval on ${quotation.quotationNumber}`,
        description: 'Owner must approve, modify, or reject in the Approval Centre.',
        severity: 'warning',
        isDemoMode: state.isDemoMode,
      });

      emitWorkflowSnapshot(wf, { quotationId: quotation._id.toString(), quotationNumber: quotation.quotationNumber });
      return {
        quotationId: quotation._id.toString(),
        quotationNumber: quotation.quotationNumber,
        pauseReason: 'awaiting_owner_approval',
      };
    })
    .addEdge(START, 'parse_enquiry')
    .addConditionalEdges('parse_enquiry', (state) => {
      if (state.isDuplicate || (state.missingFields && state.missingFields.length > 0)) {
        return END;
      }
      return 'check_inventory';
    })
    .addConditionalEdges('check_inventory', (state) => {
      if (state.inventoryResult?.hasShortage) {
        return END;
      }
      return 'generate_quotation';
    })
    .addEdge('generate_quotation', END);

  return graph.compile();
}

// Build LangGraph Fulfillment Graph: create_order -> send_notification
function buildFulfillmentGraph() {
  const graph = new StateGraph(FulfillmentState)
    .addNode('create_order', async (state) => {
      await Workflow.findByIdAndUpdate(state.workflowId, {
        currentStep: 'order_creation',
        status: 'running',
      });
      await logAIActivity({
        businessId: state.businessId,
        workflowId: state.workflowId,
        enquiryId: state.enquiryId,
        agentName: 'Order Management Agent',
        eventType: 'agent_started',
        title: 'Rechecking inventory & creating order',
        description: 'Verifying owner approval, customer acceptance, duplicate guard, and live stock.',
        isDemoMode: state.isDemoMode,
      });

      try {
        const enquiry = await Enquiry.findById(state.enquiryId);
        const { order, stockUpdates } = await runOrderManagementAgent({
          businessId: state.businessId,
          quotationId: state.quotationId,
          enquiry,
        });

        await Enquiry.findByIdAndUpdate(state.enquiryId, {
          status: 'ordered',
          orderId: order._id,
        });

        await Workflow.findByIdAndUpdate(state.workflowId, {
          currentStep: 'stock_update',
          stateSnapshot: {
            quotationId: state.quotationId,
            orderId: order._id.toString(),
            stockUpdates,
          },
        });

        await logAIActivity({
          businessId: state.businessId,
          workflowId: state.workflowId,
          enquiryId: state.enquiryId,
          agentName: 'Order Management Agent',
          eventType: 'order_created',
          title: `Order ${order.orderNumber} created (₹${order.totalAmount})`,
          description: 'Order recorded safely after owner approval and customer acceptance.',
          metadata: { orderId: order._id.toString(), orderNumber: order.orderNumber },
          severity: 'success',
          isDemoMode: state.isDemoMode,
        });

        await logAIActivity({
          businessId: state.businessId,
          workflowId: state.workflowId,
          enquiryId: state.enquiryId,
          agentName: 'Order Management Agent',
          eventType: 'stock_updated',
          title: 'Inventory stock updated atomically',
          description: stockUpdates
            .map((s) => `${s.productName}: ${s.previousStock} → ${s.newStock}`)
            .join('; '),
          metadata: { stockUpdates },
          severity: 'success',
          isDemoMode: state.isDemoMode,
        });

        return {
          orderId: order._id.toString(),
          orderNumber: order.orderNumber,
          stockUpdates,
        };
      } catch (err) {
        const errorCode = err instanceof OrderGuardError ? err.code : 'ORDER_CREATION_ERROR';
        await Workflow.findByIdAndUpdate(state.workflowId, {
          currentStep: 'failed',
          status: 'failed',
          errorDetails: err.message,
        });
        await logAIActivity({
          businessId: state.businessId,
          workflowId: state.workflowId,
          enquiryId: state.enquiryId,
          agentName: 'Order Management Agent',
          eventType: errorCode === 'DUPLICATE_ORDER_ATTEMPT' ? 'duplicate_blocked' : 'error',
          title: `Order creation blocked: ${errorCode}`,
          description: err.message,
          metadata: err.details || {},
          severity: 'error',
          isDemoMode: state.isDemoMode,
        });
        return { error: err.message, errorCode };
      }
    })
    .addNode('send_notification', async (state) => {
      await Workflow.findByIdAndUpdate(state.workflowId, {
        currentStep: 'customer_notification',
        status: 'running',
      });

      const { Order } = await import('../models/Order.js');
      const order = await Order.findById(state.orderId);
      const enquiry = await Enquiry.findById(state.enquiryId);

      const notifRes = await runCustomerFollowUpAgent({
        businessId: state.businessId,
        order,
        enquiry,
        eventKind: 'order_confirmed',
      });

      const wfDoc = await Workflow.findById(state.workflowId);
      const business = await Business.findOne({ businessId: state.businessId }).lean();
      const manualMs = (business?.manualBenchmarkMinutes || 25) * 60 * 1000;
      const now = new Date();
      // Active AI processing time (approx 3.5s - 6s) or elapsed since creation capped reasonably for paused human waits
      const activeMs = Math.max(1800, (wfDoc?.automatedDurationMs || 0) + 3200);
      const timeSavedMs = Math.max(0, manualMs - activeMs);

      if (notifRes.success) {
        wfDoc.currentStep = 'completed';
        wfDoc.status = 'completed';
        wfDoc.completedAt = now;
        wfDoc.automatedDurationMs = activeMs;
        wfDoc.estimatedManualDurationMs = manualMs;
        wfDoc.timeSavedMs = timeSavedMs;
        await wfDoc.save();

        await logAIActivity({
          businessId: state.businessId,
          workflowId: state.workflowId,
          enquiryId: state.enquiryId,
          agentName: 'Customer Follow-up Agent',
          eventType: 'notification_sent',
          title: `Customer confirmation sent for ${order.orderNumber}`,
          description: notifRes.notification.message,
          metadata: { notificationId: notifRes.notification._id.toString() },
          severity: 'success',
          isDemoMode: state.isDemoMode,
        });
        emitWorkflowSnapshot(wfDoc, { orderNumber: order.orderNumber });
      } else {
        // Order stays intact; workflow marks notification failure cleanly for retry!
        wfDoc.currentStep = 'customer_notification';
        wfDoc.status = 'completed';
        wfDoc.completedAt = now;
        wfDoc.automatedDurationMs = activeMs;
        wfDoc.estimatedManualDurationMs = manualMs;
        wfDoc.timeSavedMs = timeSavedMs;
        wfDoc.errorDetails = `Notification failed (Order ${order.orderNumber} is intact): ${notifRes.error}`;
        await wfDoc.save();

        await logAIActivity({
          businessId: state.businessId,
          workflowId: state.workflowId,
          enquiryId: state.enquiryId,
          agentName: 'Customer Follow-up Agent',
          eventType: 'notification_failed',
          title: `Notification delivery failed for ${order.orderNumber} (Order intact)`,
          description: `${notifRes.error} Use Retry Notification without recreating the order.`,
          metadata: {
            notificationId: notifRes.notification._id.toString(),
            orderNumber: order.orderNumber,
          },
          severity: 'error',
          isDemoMode: state.isDemoMode,
        });
        emitWorkflowSnapshot(wfDoc, { orderNumber: order.orderNumber, notificationFailed: true });
      }

      if (order.trackingToken) {
        emitTrackingEvent(order.trackingToken, 'order_created', {
          orderNumber: order.orderNumber,
          status: order.status,
          trackingToken: order.trackingToken,
        });
      }

      return {
        notificationSuccess: notifRes.success,
        notificationId: notifRes.notification._id.toString(),
      };
    })
    .addEdge(START, 'create_order')
    .addConditionalEdges('create_order', (state) => {
      if (state.error) return END;
      return 'send_notification';
    })
    .addEdge('send_notification', END);

  return graph.compile();
}

const intakeGraph = buildIntakeGraph();
const fulfillmentGraph = buildFulfillmentGraph();

export async function startEnquiryWorkflow(enquiryId, { skipDuplicateCheck = false } = {}) {
  const enquiry = await Enquiry.findById(enquiryId);
  if (!enquiry) throw new Error('Enquiry not found');

  const business = await Business.findOne({ businessId: enquiry.businessId }).lean();
  const { isDemoMode } = getAIConfigStatus();
  const stepStart = Date.now();

  let workflow = enquiry.workflowId ? await Workflow.findById(enquiry.workflowId) : null;
  if (!workflow) {
    workflow = await Workflow.create({
      businessId: enquiry.businessId,
      enquiryId: enquiry._id,
      currentStep: 'enquiry_received',
      status: 'running',
      startedAt: new Date(),
      estimatedManualDurationMs: (business?.manualBenchmarkMinutes || 25) * 60 * 1000,
      isDemoMode,
    });
    enquiry.workflowId = workflow._id;
    await enquiry.save();
  }

  await logAIActivity({
    businessId: enquiry.businessId,
    workflowId: workflow._id,
    enquiryId: enquiry._id,
    agentName: 'Main Orchestrator',
    eventType: 'enquiry_received',
    title: `Enquiry received from ${enquiry.customerName}`,
    description: enquiry.rawMessage,
    isDemoMode,
  });

  try {
    const result = await intakeGraph.invoke({
      businessId: enquiry.businessId,
      enquiryId: enquiry._id.toString(),
      workflowId: workflow._id.toString(),
      rawMessage: enquiry.rawMessage,
      customerPhone: enquiry.customerPhone,
      customerEmail: enquiry.customerEmail,
      skipDuplicateCheck,
      isDemoMode,
    });

    const elapsed = Date.now() - stepStart;
    await Workflow.findByIdAndUpdate(workflow._id, {
      $inc: { automatedDurationMs: elapsed },
    });

    const updatedEnquiry = await Enquiry.findById(enquiry._id).populate('quotationId').populate('workflowId').lean();
    return { workflow, enquiry: updatedEnquiry, result };
  } catch (err) {
    const isAIError = err instanceof AIProviderError || err.name === 'AIProviderError';
    await Enquiry.findByIdAndUpdate(enquiry._id, { status: 'failed' });
    const failedWf = await Workflow.findByIdAndUpdate(
      workflow._id,
      {
        currentStep: 'failed',
        status: 'failed',
        errorDetails: err.message,
        stateSnapshot: {
          rawMessage: enquiry.rawMessage,
          lastFailedStep: 'intake',
          canRetry: true,
        },
      },
      { new: true }
    );

    await logAIActivity({
      businessId: enquiry.businessId,
      workflowId: workflow._id,
      enquiryId: enquiry._id,
      agentName: 'Main Orchestrator',
      eventType: 'error',
      title: isAIError ? 'Gemini AI API failure — workflow state preserved' : 'Workflow error — state preserved',
      description: `${err.message}. You can safely retry this workflow once resolved.`,
      metadata: { code: err.code || 'WORKFLOW_ERROR' },
      severity: 'error',
      isDemoMode,
    });

    emitWorkflowSnapshot(failedWf, { error: err.message });
    const updatedEnquiry = await Enquiry.findById(enquiry._id).populate('workflowId').lean();
    return { workflow: failedWf, enquiry: updatedEnquiry, error: err.message };
  }
}

export async function resumeWithCustomerClarification(enquiryId, replyMessage) {
  const enquiry = await Enquiry.findById(enquiryId);
  if (!enquiry) throw new Error('Enquiry not found');

  const combinedMessage = `${enquiry.rawMessage}\nCustomer clarification: ${replyMessage}`;
  enquiry.rawMessage = combinedMessage;
  enquiry.conversationHistory.push({ role: 'customer', text: replyMessage });
  enquiry.status = 'processing';
  await enquiry.save();

  return startEnquiryWorkflow(enquiry._id, { skipDuplicateCheck: true });
}

export async function retryWorkflow(workflowId, businessId) {
  const workflow = await Workflow.findOne({ _id: workflowId, businessId });
  if (!workflow) throw new Error('Workflow not found for this business.');

  workflow.retryCount += 1;
  workflow.status = 'running';
  workflow.errorDetails = '';
  await workflow.save();

  await logAIActivity({
    businessId,
    workflowId: workflow._id,
    enquiryId: workflow.enquiryId,
    agentName: 'Main Orchestrator',
    eventType: 'recovery_attempted',
    title: `Recovery attempt #${workflow.retryCount} started`,
    description: 'Resuming preserved workflow state safely.',
    severity: 'info',
    isDemoMode: getAIConfigStatus().isDemoMode,
  });

  return startEnquiryWorkflow(workflow.enquiryId, { skipDuplicateCheck: true });
}

export async function resolveShortageAndContinue({
  businessId,
  workflowId,
  resolutionType, // 'restock_and_retry' | 'adjust_items'
  adjustedItems = [], // [{ productId, quantity }]
}) {
  const workflow = await Workflow.findOne({ _id: workflowId, businessId });
  if (!workflow) throw new Error('Workflow not found.');

  const enquiry = await Enquiry.findOne({ _id: workflow.enquiryId, businessId });
  if (!enquiry) throw new Error('Enquiry not found.');

  const { isDemoMode } = getAIConfigStatus();
  let checkedItems = [];

  if (resolutionType === 'adjust_items' && adjustedItems.length > 0) {
    for (const adj of adjustedItems) {
      const prod = await Product.findOne({ _id: adj.productId, businessId, isActive: true }).lean();
      if (!prod) throw new Error('Selected product not found in business inventory.');
      if (prod.stock < Number(adj.quantity) || Number(adj.quantity) <= 0) {
        throw new Error(`Product ${prod.name} only has ${prod.stock} units available.`);
      }
      checkedItems.push({
        productId: prod._id.toString(),
        productName: prod.name,
        sku: prod.sku,
        category: prod.category,
        unitPrice: prod.price,
        unit: prod.unit,
        requestedQty: Number(adj.quantity),
        availableStock: prod.stock,
        sufficient: true,
      });
    }
  } else {
    // Re-check current inventory after owner restocked
    const invRes = await runInventoryAgent({
      businessId,
      extractedItems: enquiry.extractedData?.items || [],
    });
    if (invRes.hasShortage) {
      throw new Error(
        `Stock is still insufficient: ${invRes.shortages.map((s) => s.message).join(' ')}`
      );
    }
    checkedItems = invRes.checkedItems;
  }

  const quotation = await runPricingQuotationAgent({
    businessId,
    enquiry,
    checkedItems,
    deliveryDetails: enquiry.extractedData?.deliveryPreference || 'Standard delivery',
  });

  enquiry.quotationId = quotation._id;
  enquiry.status = 'quoted';
  await enquiry.save();

  workflow.currentStep = 'awaiting_owner_approval';
  workflow.status = 'paused';
  workflow.stateSnapshot = {
    ...workflow.stateSnapshot,
    quotationId: quotation._id.toString(),
    shortageResolved: true,
  };
  await workflow.save();

  await logAIActivity({
    businessId,
    workflowId: workflow._id,
    enquiryId: enquiry._id,
    agentName: 'Business Owner',
    eventType: 'shortage_resolved',
    title: `Shortage resolved & quotation ${quotation.quotationNumber} generated`,
    description: `Owner resolved stock shortage (${resolutionType}). Total ₹${quotation.totalAmount}.`,
    severity: 'success',
    isDemoMode,
  });

  emitWorkflowSnapshot(workflow, { quotationId: quotation._id.toString() });
  return { workflow, quotation };
}

export async function handleOwnerQuotationDecision({
  businessId,
  quotationId,
  decision, // 'approve' | 'modify' | 'reject'
  discountType = 'none',
  discountValue = 0,
  itemsOverride = null, // optional [{ productId, quantity, unitPrice }]
  ownerNotes = '',
  rejectionReason = '',
}) {
  const quotation = await Quotation.findOne({ _id: quotationId, businessId });
  if (!quotation) throw new Error('Quotation not found for this business.');

  if (!['pending_approval', 'approved', 'modified_and_approved'].includes(quotation.status)) {
    throw new Error(`Quotation cannot be updated in its current state (${quotation.status}).`);
  }

  const enquiry = await Enquiry.findOne({ _id: quotation.enquiryId, businessId });
  const workflow = enquiry?.workflowId ? await Workflow.findById(enquiry.workflowId) : null;
  const { isDemoMode } = getAIConfigStatus();

  if (decision === 'reject') {
    quotation.status = 'rejected';
    quotation.rejectionReason = rejectionReason || 'Rejected by business owner.';
    quotation.ownerNotes = ownerNotes;
    await quotation.save();

    if (enquiry) {
      enquiry.status = 'rejected';
      await enquiry.save();
    }
    if (workflow) {
      workflow.currentStep = 'cancelled';
      workflow.status = 'cancelled';
      workflow.completedAt = new Date();
      await workflow.save();
    }

    await logAIActivity({
      businessId,
      workflowId: workflow?._id,
      enquiryId: enquiry?._id,
      agentName: 'Business Owner',
      eventType: 'owner_rejected',
      title: `Quotation ${quotation.quotationNumber} rejected by owner`,
      description: quotation.rejectionReason,
      severity: 'warning',
      isDemoMode,
    });

    await runCustomerFollowUpAgent({
      businessId,
      quotation,
      enquiry,
      eventKind: 'owner_rejected',
    });

    emitWorkflowSnapshot(workflow);
    emitTrackingEvent(quotation.accessToken, 'quotation_updated', { status: quotation.status });
    return { quotation, workflow };
  }

  // Approve or Modify & Approve
  let nextItems = quotation.items.map((i) => i.toObject());
  if (decision === 'modify' && Array.isArray(itemsOverride) && itemsOverride.length > 0) {
    nextItems = nextItems.map((orig) => {
      const match = itemsOverride.find((o) => String(o.productId) === String(orig.productId));
      if (!match) return orig;
      return {
        ...orig,
        quantity: Math.max(1, Number(match.quantity) || orig.quantity),
        unitPrice: Math.max(0, Number(match.unitPrice ?? orig.unitPrice)),
      };
    });
  }

  const totals = calculateQuotationTotals(
    nextItems,
    discountType ?? quotation.discountType,
    discountValue ?? quotation.discountValue
  );

  quotation.items = totals.items;
  quotation.subtotal = totals.subtotal;
  quotation.discountType = totals.discountType;
  quotation.discountValue = totals.discountValue;
  quotation.discountAmount = totals.discountAmount;
  quotation.totalAmount = totals.totalAmount;
  quotation.ownerNotes = ownerNotes || quotation.ownerNotes;
  quotation.status = decision === 'modify' ? 'modified_and_approved' : 'approved';
  quotation.approvedAt = new Date();
  await quotation.save();

  if (enquiry) {
    enquiry.status = 'approved';
    await enquiry.save();
  }
  if (workflow) {
    workflow.currentStep = 'awaiting_customer_acceptance';
    workflow.status = 'paused';
    await workflow.save();
  }

  await logAIActivity({
    businessId,
    workflowId: workflow?._id,
    enquiryId: enquiry?._id,
    agentName: 'Business Owner',
    eventType: decision === 'modify' ? 'owner_modified' : 'owner_approved',
    title: `Quotation ${quotation.quotationNumber} ${decision === 'modify' ? 'modified & approved' : 'approved'} (₹${quotation.totalAmount})`,
    description: 'Now awaiting customer acceptance via secure quotation link. Order NOT created yet.',
    metadata: { quotationNumber: quotation.quotationNumber, totalAmount: quotation.totalAmount },
    severity: 'success',
    isDemoMode,
  });

  await runCustomerFollowUpAgent({
    businessId,
    quotation,
    enquiry,
    eventKind: 'quotation_approved',
  });

  emitWorkflowSnapshot(workflow, { quotationStatus: quotation.status });
  emitTrackingEvent(quotation.accessToken, 'quotation_updated', {
    status: quotation.status,
    totalAmount: quotation.totalAmount,
  });

  return { quotation, workflow };
}

export async function handleCustomerQuotationDecision({ accessToken, decision }) {
  const quotation = await Quotation.findOne({ accessToken });
  if (!quotation) throw new Error('Invalid or expired quotation link.');

  const enquiry = await Enquiry.findById(quotation.enquiryId);
  const workflow = enquiry?.workflowId ? await Workflow.findById(enquiry.workflowId) : null;
  const { isDemoMode } = getAIConfigStatus();

  if (quotation.status === 'pending_approval') {
    throw new Error('This quotation is still awaiting business owner approval.');
  }
  if (quotation.status === 'rejected') {
    throw new Error('This quotation was rejected by the business owner.');
  }
  if (quotation.status === 'accepted') {
    const { Order } = await import('../models/Order.js');
    const existingOrder = await Order.findOne({ quotationId: quotation._id }).lean();
    if (existingOrder) {
      await logAIActivity({
        businessId: quotation.businessId,
        workflowId: workflow?._id,
        enquiryId: enquiry?._id,
        agentName: 'Order Management Agent',
        eventType: 'duplicate_blocked',
        title: `Duplicate order attempt blocked for ${quotation.quotationNumber}`,
        description: `Order ${existingOrder.orderNumber} already exists. Prevented duplicate creation and double stock deduction.`,
        severity: 'warning',
        isDemoMode,
      });
      throw new OrderGuardError(
        `Duplicate order blocked: Order ${existingOrder.orderNumber} has already been placed for this quotation.`,
        'DUPLICATE_ORDER_ATTEMPT',
        { order: existingOrder }
      );
    }
  }
  if (quotation.status === 'declined') {
    throw new Error('You have already declined this quotation.');
  }

  if (decision === 'decline') {
    quotation.status = 'declined';
    quotation.declinedAt = new Date();
    await quotation.save();

    if (enquiry) {
      enquiry.status = 'declined';
      await enquiry.save();
    }
    if (workflow) {
      workflow.currentStep = 'cancelled';
      workflow.status = 'cancelled';
      workflow.completedAt = new Date();
      await workflow.save();
    }

    await logAIActivity({
      businessId: quotation.businessId,
      workflowId: workflow?._id,
      enquiryId: enquiry?._id,
      agentName: 'Customer',
      eventType: 'customer_declined',
      title: `Customer declined quotation ${quotation.quotationNumber}`,
      description: 'Workflow closed cleanly without creating an order or deducting stock.',
      severity: 'warning',
      isDemoMode,
    });

    emitWorkflowSnapshot(workflow);
    return { quotation, workflow, order: null };
  }

  // Customer accepted -> mark accepted & run Fulfillment LangGraph!
  quotation.status = 'accepted';
  quotation.acceptedAt = new Date();
  await quotation.save();

  if (enquiry) {
    enquiry.status = 'accepted';
    await enquiry.save();
  }

  await logAIActivity({
    businessId: quotation.businessId,
    workflowId: workflow?._id,
    enquiryId: enquiry?._id,
    agentName: 'Customer',
    eventType: 'customer_accepted',
    title: `Customer accepted quotation ${quotation.quotationNumber}`,
    description: 'Triggering Order Management Agent and Stock Update.',
    severity: 'success',
    isDemoMode,
  });

  const fulfillmentResult = await fulfillmentGraph.invoke({
    businessId: quotation.businessId,
    enquiryId: enquiry?._id?.toString(),
    workflowId: workflow?._id?.toString(),
    quotationId: quotation._id.toString(),
    isDemoMode,
  });

  if (fulfillmentResult.error) {
    // Revert quotation back to approved if stock recheck failed so nothing is left inconsistent
    if (fulfillmentResult.errorCode === 'INSUFFICIENT_STOCK_ON_RECHECK') {
      quotation.status = 'approved';
      quotation.acceptedAt = null;
      await quotation.save();
    }
    throw new OrderGuardError(fulfillmentResult.error, fulfillmentResult.errorCode);
  }

  const { Order } = await import('../models/Order.js');
  const order = await Order.findById(fulfillmentResult.orderId).lean();
  const updatedWf = workflow ? await Workflow.findById(workflow._id).lean() : null;

  // Keep RAG index up-to-date asynchronously without blocking order response
  syncBusinessRAGIndex(quotation.businessId).catch(() => {});

  return {
    quotation,
    workflow: updatedWf,
    order,
    notificationId: fulfillmentResult.notificationId,
    notificationSuccess: fulfillmentResult.notificationSuccess,
  };
}

export async function retryNotificationOnly({ businessId, notificationId }) {
  const res = await retryFailedNotification(notificationId, businessId);
  const { isDemoMode } = getAIConfigStatus();
  await logAIActivity({
    businessId,
    enquiryId: res.notification.enquiryId,
    agentName: 'Customer Follow-up Agent',
    eventType: res.success ? 'notification_retried' : 'notification_failed',
    title: res.success
      ? `Notification retry succeeded (${res.notification.subject})`
      : `Notification retry failed (${res.notification.subject})`,
    description: res.success
      ? 'Delivered notification without recreating order or modifying inventory.'
      : res.error,
    severity: res.success ? 'success' : 'error',
    isDemoMode,
  });
  return res;
}

function classifyOwnerQuestion(question) {
  const q = question.toLowerCase();
  if (/top|most|best\s*sell|highest|popular|fast/.test(q)) return 'top_selling';
  if (/run out|out of stock|shortage|low\s*stock|expir|deplet/.test(q)) return 'stockout_risk';
  if (/restock|reorder|buy|purchase|replenish/.test(q)) return 'restock_plan';
  if (/decreas|drop|declin|down|slow|revenue|sales\s*trend/.test(q)) return 'sales_decline';
  if (/low demand|slow\s*mov|excess|overstock|unsold|dead\s*stock/.test(q)) return 'low_demand';
  if (/opportun|grow|expand|advisor|suggest|start|market|new product/.test(q)) return 'opportunities';
  return 'general_operations';
}

function buildDeterministicQueryAnswer({ question, intent, intel, pendingQuotesCount, advisorData, ragRes }) {
  const parts = [];

  if (intel.summary.totalSKUs === 0 && intel.summary.totalOrdersAnalyzed === 0) {
    return `There is currently insufficient historical business data for "${intel.businessName}" (0 products and 0 orders in MongoDB). Add products in Inventory and complete customer orders to unlock sales trends, moving-average forecasting, and historical RAG insights.`;
  }

  if (intent === 'top_selling') {
    if (intel.fastMovingProducts.length > 0) {
      parts.push(
        `Top-selling products in the last 30 days:\n` +
          intel.fastMovingProducts
            .slice(0, 5)
            .map(
              (p, i) =>
                `${i + 1}. ${p.name} — ${p.unitsSold30d} ${p.unit}(s) sold (₹${p.revenue30d.toLocaleString('en-IN')}), ${p.currentStock} currently in stock`
            )
            .join('\n')
      );
    } else {
      parts.push(
        `No completed orders in the last 30 days yet (${intel.summary.totalOrdersAnalyzed} total historical orders). Once orders are confirmed, top-selling products will rank automatically.`
      );
    }
  } else if (intent === 'stockout_risk' || intent === 'restock_plan') {
    if (intel.lowStockAlerts.length > 0) {
      parts.push(
        `Products at low-stock or projected stockout risk (4-week Moving Average):\n` +
          intel.lowStockAlerts
            .map(
              (p) =>
                `• ${p.name}: ${p.currentStock} ${p.unit} left (threshold: ${p.lowStockThreshold}, 4-wk avg: ${p.movingAvgWeekly}/wk${
                  p.estimatedDaysOfStockLeft !== null ? `, ~${p.estimatedDaysOfStockLeft} days left` : ''
                }). Suggested reorder for your review: +${p.suggestedReorderQty} ${p.unit}(s).`
            )
            .join('\n')
      );
      parts.push(
        `Note: Suggested reorder quantities require your manual approval—VyapaarAI never places purchases automatically.`
      );
    } else {
      parts.push(
        `All ${intel.summary.totalSKUs} product(s) are currently above their low-stock thresholds and have healthy stock cover.`
      );
    }
  } else if (intent === 'sales_decline') {
    const [w1, w2, w3, w4] = intel.salesTrends;
    parts.push(
      `Weekly sales trend from MongoDB orders:\n• ${w1.label}: ₹${w1.revenue.toLocaleString('en-IN')} (${w1.units} units)\n• ${w2.label}: ₹${w2.revenue.toLocaleString('en-IN')} (${w2.units} units)\n• ${w3.label}: ₹${w3.revenue.toLocaleString('en-IN')} (${w3.units} units)\n• ${w4.label}: ₹${w4.revenue.toLocaleString('en-IN')} (${w4.units} units)`
    );
    if (intel.summary.revenueChangePct !== null) {
      parts.push(
        `Week-over-week change (Week 4 vs Week 3): ${intel.summary.revenueChangePct > 0 ? '+' : ''}${intel.summary.revenueChangePct}%.`
      );
    }
    if (intel.lowStockAlerts.length > 0) {
      parts.push(
        `Potential cause to check: ${intel.lowStockAlerts.length} product(s) are low or out of stock (${intel.lowStockAlerts.map((p) => p.name).join(', ')}), which can limit order fulfillment.`
      );
    }
    if (pendingQuotesCount > 0) {
      parts.push(
        `Operational bottleneck: You currently have ${pendingQuotesCount} quotation(s) waiting in Approval Centre—approving them unlocks customer acceptance and revenue.`
      );
    }
  } else if (intent === 'low_demand') {
    if (intel.slowMovingProducts.length > 0) {
      parts.push(
        `Low-demand / slow-moving products (last 30 days):\n` +
          intel.slowMovingProducts
            .slice(0, 5)
            .map(
              (p) =>
                `• ${p.name}: ${p.unitsSold30d} sold in 30d, ${p.currentStock} ${p.unit} in stock (₹${p.stockValue.toLocaleString('en-IN')} stock value)`
            )
            .join('\n')
      );
    } else {
      parts.push('All active products had healthy movement over the last 30 days.');
    }
    if (intel.excessStockAlerts.length > 0) {
      parts.push(
        `Excess-stock alerts: ${intel.excessStockAlerts.map((p) => `${p.name} (${p.currentStock} units)`).join(', ')}.`
      );
    }
  } else if (intent === 'opportunities' && advisorData) {
    parts.push(`${advisorData.advice.headline}\n${advisorData.advice.summary}`);
    const firstSec = advisorData.advice.sections?.[0];
    if (firstSec) {
      parts.push(`${firstSec.title}:\n${firstSec.points.map((pt) => `• ${pt}`).join('\n')}`);
    }
  } else {
    parts.push(
      `Operations Snapshot for ${intel.businessName}:\n• Active SKUs: ${intel.summary.totalSKUs} (Inventory value: ₹${intel.summary.totalInventoryValue.toLocaleString('en-IN')})\n• 30-day Revenue: ₹${intel.summary.revenue30d.toLocaleString('en-IN')} across ${intel.summary.unitsSold30d} units\n• Low-stock alerts: ${intel.summary.lowStockCount}\n• Quotations awaiting your approval: ${pendingQuotesCount}`
    );
  }

  if (!intel.hasSufficientHistory) {
    parts.push(`Data Note: ${intel.dataCoverageNote}`);
  }
  if (!ragRes.available && ragRes.reason) {
    parts.push(`RAG Notice: ${ragRes.reason}`);
  }

  return parts.join('\n\n');
}

/**
 * Main Orchestrator Business Intelligence Capability:
 * Coordinates exact MongoDB queries, Atlas Vector Search RAG, Moving Average Forecasting,
 * Experience-Based Advisor, and Gemini synthesis for the Owner Query Desk.
 */
export async function runOwnerQueryDesk({ businessId, userId, question }) {
  const trimmed = String(question || '').trim();
  if (!trimmed) {
    throw new Error('Question cannot be empty.');
  }

  const { isDemoMode, model } = getAIConfigStatus();
  const intent = classifyOwnerQuestion(trimmed);

  await logAIActivity({
    businessId,
    agentName: 'Main Orchestrator',
    eventType: 'agent_started',
    title: `Owner Query Desk: "${trimmed.slice(0, 70)}${trimmed.length > 70 ? '...' : ''}"`,
    description: `Routing to DB Analytics, Moving Average Forecasting, and Atlas Vector Search RAG (intent: ${intent}).`,
    isDemoMode,
  });

  // Save owner question first
  const userMsg = await OwnerQueryMessage.create({
    businessId,
    userId,
    role: 'owner',
    content: trimmed,
    intent,
  });

  const [intel, pendingQuotesCount, recentEnquiriesCount, ragRes] = await Promise.all([
    computeInventoryIntelligence(businessId),
    Quotation.countDocuments({ businessId, status: 'pending_approval' }),
    Enquiry.countDocuments({ businessId }),
    retrieveRelevantContext({ businessId, query: trimmed, topK: 5 }),
  ]);

  let advisorData = null;
  if (intent === 'opportunities' || intent === 'general_operations') {
    advisorData = await getExperienceBasedBusinessAdvice(businessId, trimmed).catch(() => null);
  }

  const dataSourcesUsed = [
    `MongoDB Exact Store Queries (${intel.summary.totalSKUs} products, ${intel.summary.totalOrdersAnalyzed} orders, ${recentEnquiriesCount} enquiries)`,
    `Moving Average Forecasting (${intel.forecastingMethod})`,
  ];
  if (ragRes.usedAtlasVectorSearch) {
    dataSourcesUsed.push(`MongoDB Atlas Vector Search RAG (${ragRes.documents.length} docs via ${ragRes.embeddingModel})`);
  }
  if (advisorData) {
    dataSourcesUsed.push(`Experience-Based Business Advisor (${advisorData.businessProfile.experienceLabel})`);
  }

  const exactFactsPayload = {
    businessName: intel.businessName,
    hasSufficientHistory: intel.hasSufficientHistory,
    dataCoverageNote: intel.dataCoverageNote,
    summary: intel.summary,
    pendingOwnerApprovals: pendingQuotesCount,
    totalEnquiries: recentEnquiriesCount,
    weeklySalesTrends: intel.salesTrends,
    fastMovingProducts: intel.fastMovingProducts.slice(0, 6).map((p) => ({
      name: p.name,
      price: p.price,
      currentStock: p.currentStock,
      unitsSold30d: p.unitsSold30d,
      revenue30d: p.revenue30d,
      movingAvgWeekly: p.movingAvgWeekly,
    })),
    slowMovingProducts: intel.slowMovingProducts.slice(0, 6).map((p) => ({
      name: p.name,
      price: p.price,
      currentStock: p.currentStock,
      unitsSold30d: p.unitsSold30d,
      stockValue: p.stockValue,
    })),
    lowStockAndReorderAlerts: intel.lowStockAlerts.map((p) => ({
      name: p.name,
      currentStock: p.currentStock,
      threshold: p.lowStockThreshold,
      movingAvgWeekly: p.movingAvgWeekly,
      estimatedDaysOfStockLeft: p.estimatedDaysOfStockLeft,
      suggestedReorderQty: p.suggestedReorderQty,
    })),
    excessStockAlerts: intel.excessStockAlerts.map((p) => ({
      name: p.name,
      currentStock: p.currentStock,
      unitsSold30d: p.unitsSold30d,
    })),
  };

  let answerText = '';
  let usedGemini = false;

  if (!isDemoMode) {
    try {
      const ragContextBlock =
        ragRes.available && ragRes.documents.length > 0
          ? ragRes.documents
              .map((d, idx) => `[Source ${idx + 1}: ${d.title} | score=${d.score ?? 'N/A'}]\n${d.content}`)
              .join('\n\n')
          : `Atlas Vector Search status: Unavailable (${ragRes.reason || 'No documents retrieved'}).`;

      const advisorBlock = advisorData
        ? `\nExperience-Based Business Context (${advisorData.businessProfile.experienceLabel}, Goal: ${advisorData.businessProfile.goalLabel}):\n${advisorData.advice.summary}`
        : '';

      const prompt = `You are VyapaarAI's Main Orchestrator answering a business owner's operational question.
Owner Question: "${trimmed}"

STRICT GROUNDING RULES:
1. Use ONLY the exact numbers (stock quantities, prices, revenue, order counts) from "Exact MongoDB & Forecasting Facts" below. Never calculate or guess different numbers.
2. Use the "Retrieved Historical Context (RAG)" for qualitative context from past orders, enquiries, and quotations.
3. If historical data is limited or insufficient, clearly state that.
4. Never claim Atlas Vector Search retrieved documents if its status is Unavailable.
5. Never suggest auto-purchasing inventory—state that restock/order decisions require owner review.
6. Answer clearly in concise business English with bullet points where helpful.

Exact MongoDB & Forecasting Facts:
${JSON.stringify(exactFactsPayload, null, 2)}

Retrieved Historical Context (RAG):
${ragContextBlock}
${advisorBlock}`;

      const aiRes = await generateWithGemini(prompt);
      if (aiRes.usedGemini && aiRes.text) {
        answerText = aiRes.text.trim();
        usedGemini = true;
        dataSourcesUsed.push(`Google Gemini (${model})`);
      }
    } catch {
      // Fall back to deterministic grounded answer below
    }
  }

  if (!answerText) {
    answerText = buildDeterministicQueryAnswer({
      question: trimmed,
      intent,
      intel,
      pendingQuotesCount,
      advisorData,
      ragRes,
    });
    dataSourcesUsed.push('Deterministic Operations Summary (Demo Mode)');
  }

  // Build transparent sources list for the UI
  const sources = [
    ...(ragRes.documents || []).map((d) => ({
      kind: 'rag_document',
      sourceType: d.sourceType,
      sourceId: d.sourceId,
      title: d.title,
      snippet: d.content.slice(0, 180) + (d.content.length > 180 ? '...' : ''),
      score: d.score,
    })),
    {
      kind: 'mongodb_metrics',
      sourceType: 'analytics',
      title: 'Live MongoDB Inventory & Order Metrics',
      snippet: `${intel.summary.totalSKUs} SKUs, ${intel.summary.totalOrdersAnalyzed} orders, ₹${intel.summary.revenue30d.toLocaleString('en-IN')} 30-day revenue, ${intel.summary.lowStockCount} low-stock alert(s).`,
      score: null,
    },
  ];

  const assistantMsg = await OwnerQueryMessage.create({
    businessId,
    userId,
    role: 'assistant',
    content: answerText,
    intent,
    sources,
    dataSourcesUsed,
    ragStatus: {
      available: ragRes.available,
      usedAtlasVectorSearch: ragRes.usedAtlasVectorSearch,
      usedEmbeddings: ragRes.usedEmbeddings,
      reason: ragRes.reason || '',
      retrievedCount: ragRes.documents?.length || 0,
    },
    isDemoMode: !usedGemini,
  });

  await logAIActivity({
    businessId,
    agentName: 'Main Orchestrator',
    eventType: 'agent_completed',
    title: `Query Desk answered (${intent.replace(/_/g, ' ')})`,
    description: `Sources: ${dataSourcesUsed.join(' · ')}`,
    severity: 'success',
    isDemoMode: !usedGemini,
  });

  return {
    userMessage: userMsg,
    assistantMessage: assistantMsg,
  };
}
