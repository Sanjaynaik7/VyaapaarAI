import { Notification } from '../models/Notification.js';
import { Business } from '../models/Business.js';
import { generateWithGemini, getAIConfigStatus } from './aiClient.js';

let simulatedNotificationFailure = false;

export function setSimulatedNotificationFailure(flag) {
  simulatedNotificationFailure = Boolean(flag);
}

export function isSimulatedNotificationFailure() {
  return simulatedNotificationFailure;
}

async function deliverNotificationRecord(notification) {
  if (simulatedNotificationFailure) {
    notification.attempts += 1;
    notification.status = 'failed';
    notification.lastError =
      'Simulated notification gateway timeout (SMS/WhatsApp gateway unreachable). Order remains safely intact.';
    await notification.save();
    return { success: false, notification, error: notification.lastError };
  }

  notification.attempts += 1;
  notification.status = 'sent';
  notification.lastError = '';
  notification.sentAt = new Date();
  await notification.save();
  return { success: true, notification };
}

/**
 * Agent 5: Customer Follow-up Agent
 * Crafts and sends customer notifications; supports retrying failed notifications without recreating orders.
 */
export async function runCustomerFollowUpAgent({
  businessId,
  order = null,
  quotation = null,
  enquiry = null,
  eventKind = 'order_confirmed', // 'order_confirmed' | 'quotation_approved' | 'owner_rejected' | 'order_status_updated'
  customMessage = '',
}) {
  const business = await Business.findOne({ businessId }).lean();
  const storeName = business?.name || 'VyapaarAI Store';
  const recipient =
    order?.customerPhone ||
    order?.customerEmail ||
    quotation?.customerPhone ||
    quotation?.customerEmail ||
    enquiry?.customerPhone ||
    enquiry?.customerEmail ||
    'Customer In-App';
  const customerName = order?.customerName || quotation?.customerName || enquiry?.customerName || 'Customer';

  let subject = `Update from ${storeName}`;
  let message = customMessage;

  if (!message) {
    if (eventKind === 'order_confirmed' && order) {
      subject = `Order Confirmed (${order.orderNumber}) – ${storeName}`;
      const itemSummary = order.items.map((i) => `${i.quantity}x ${i.productName}`).join(', ');
      const { isDemoMode } = getAIConfigStatus();
      if (!isDemoMode) {
        try {
          const res = await generateWithGemini(
            `Write a warm, concise 2-sentence Indian retail WhatsApp/SMS confirmation message for ${customerName} from ${storeName}. Order ${order.orderNumber}: ${itemSummary}, Total ₹${order.totalAmount}, Delivery: ${order.deliveryDetails}.`
          );
          if (res.usedGemini && res.text) {
            message = res.text.trim();
          }
        } catch {
          // Non-fatal fallback for message wording
        }
      }
      if (!message) {
        message = `Namaste ${customerName}! Your order ${order.orderNumber} from ${storeName} (${itemSummary}, Total ₹${order.totalAmount}) is confirmed for ${order.deliveryDetails}. Track anytime using your tracking link.`;
      }
    } else if (eventKind === 'quotation_approved' && quotation) {
      subject = `Quotation Ready (${quotation.quotationNumber}) – ${storeName}`;
      message = `Hi ${customerName}, ${storeName} has approved your quotation ${quotation.quotationNumber} for ₹${quotation.totalAmount}. Please review and accept it using your secure quotation link to confirm your order.`;
    } else if (eventKind === 'owner_rejected' && quotation) {
      subject = `Quotation Update (${quotation.quotationNumber}) – ${storeName}`;
      message = `Hi ${customerName}, unfortunately ${storeName} could not fulfill quotation ${quotation.quotationNumber}${quotation.rejectionReason ? `: ${quotation.rejectionReason}` : '.'}`;
    } else if (eventKind === 'order_status_updated' && order) {
      subject = `Order ${order.status.toUpperCase()} (${order.orderNumber}) – ${storeName}`;
      message = `Hi ${customerName}, your order ${order.orderNumber} from ${storeName} is now ${order.status}.`;
    }
  }

  const notification = await Notification.create({
    businessId,
    orderId: order?._id || null,
    quotationId: quotation?._id || null,
    enquiryId: enquiry?._id || order?.enquiryId || quotation?.enquiryId || null,
    customerId: order?.customerId || quotation?.customerId || enquiry?.customerId || null,
    channel: order?.customerPhone || quotation?.customerPhone ? 'whatsapp_sim' : 'in_app',
    recipient,
    subject,
    message,
    status: 'pending',
    attempts: 0,
  });

  return deliverNotificationRecord(notification);
}

export async function retryFailedNotification(notificationId, businessId) {
  const notification = await Notification.findOne({ _id: notificationId, businessId });
  if (!notification) {
    throw new Error('Notification record not found for this business.');
  }
  return deliverNotificationRecord(notification);
}
