import { AIActivity } from '../models/AIActivity.js';
import { emitBusinessEvent, emitEnquiryEvent } from '../services/socketService.js';

export async function logAIActivity({
  businessId,
  workflowId = null,
  enquiryId = null,
  agentName,
  eventType,
  title,
  description = '',
  metadata = {},
  severity = 'info',
  isDemoMode = false,
}) {
  const activity = await AIActivity.create({
    businessId,
    workflowId,
    enquiryId,
    agentName,
    eventType,
    title,
    description,
    metadata,
    severity,
    isDemoMode,
  });

  const payload = activity.toObject();
  emitBusinessEvent(businessId, 'ai_activity', payload);
  if (enquiryId) {
    emitEnquiryEvent(enquiryId, 'enquiry_activity', payload);
  }
  return payload;
}
