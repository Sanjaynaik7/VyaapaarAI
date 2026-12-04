import 'dotenv/config';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { connectDatabase } from './config/db.js';
import { seedIfEmpty } from './seed/seedData.js';
import { initSocketIO } from './services/socketService.js';
import { createApp } from './app.js';
import { getAIConfigStatus } from './agents/aiClient.js';

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    const dbInfo = await connectDatabase();
    await seedIfEmpty();

    const app = createApp();
    const httpServer = http.createServer(app);
    const io = new SocketIOServer(httpServer, {
      cors: {
        origin: process.env.FRONTEND_URL || ['http://localhost:5173', 'http://127.0.0.1:5173'],
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
        credentials: true,
      },
    });
    initSocketIO(io);

    const aiStatus = getAIConfigStatus();
    httpServer.listen(PORT, () => {
      console.log(`=================================================`);
      console.log(`VyapaarAI Backend running on http://localhost:${PORT}`);
      console.log(`Database mode: ${dbInfo.mode}`);
      console.log(
        `AI mode: ${aiStatus.isDemoMode ? 'DEMO MODE (Simulated AI - set GEMINI_API_KEY for live Gemini)' : `Live Gemini (${aiStatus.model})`}`
      );
      console.log(`=================================================`);
    });
  } catch (err) {
    console.error('[Startup Failed]', err.message);
    process.exit(1);
  }
}

startServer();
