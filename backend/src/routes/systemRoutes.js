import express from 'express';
import { getDbStatus, setSimulatedDbDown } from '../config/db.js';
import { getAIConfigStatus, setSimulatedGeminiFailure } from '../agents/aiClient.js';
import { isSimulatedNotificationFailure, setSimulatedNotificationFailure } from '../agents/followUpAgent.js';
import { requireOwnerAuth } from '../middleware/auth.js';

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({
    ok: getDbStatus().connected,
    service: 'VyapaarAI Backend',
    db: getDbStatus(),
    ai: getAIConfigStatus(),
    simulations: {
      geminiFailure: getAIConfigStatus().simulatedFailureActive,
      notificationFailure: isSimulatedNotificationFailure(),
      dbOutage: getDbStatus().simulatedOutage,
    },
    timestamp: new Date().toISOString(),
  });
});

// Allow authenticated owner/demo tester to toggle error simulations for live hackathon demonstration
router.post('/system/simulations', requireOwnerAuth, (req, res) => {
  const { geminiFailure, notificationFailure, dbOutage } = req.body || {};

  if (typeof geminiFailure === 'boolean') {
    setSimulatedGeminiFailure(geminiFailure);
  }
  if (typeof notificationFailure === 'boolean') {
    setSimulatedNotificationFailure(notificationFailure);
  }
  if (typeof dbOutage === 'boolean') {
    setSimulatedDbDown(dbOutage);
  }

  res.json({
    simulations: {
      geminiFailure: getAIConfigStatus().simulatedFailureActive,
      notificationFailure: isSimulatedNotificationFailure(),
      dbOutage: getDbStatus().simulatedOutage,
    },
  });
});

// Unauthenticated DB restore/toggle endpoint for recovering from simulated DB outage
router.post('/system/db-toggle', (req, res) => {
  const { dbOutage } = req.body || {};
  setSimulatedDbDown(Boolean(dbOutage));
  res.json({ db: getDbStatus() });
});

export default router;
