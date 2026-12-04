import mongoose from 'mongoose';

let memoryServer = null;
let simulatedDbDown = false;
let dbMode = 'uninitialized'; // 'atlas' | 'memory_demo' | 'disconnected'

export function setSimulatedDbDown(flag) {
  simulatedDbDown = Boolean(flag);
}

export function isSimulatedDbDown() {
  return simulatedDbDown;
}

export function getDbStatus() {
  return {
    connected: !simulatedDbDown && mongoose.connection.readyState === 1,
    readyState: simulatedDbDown ? 0 : mongoose.connection.readyState,
    mode: simulatedDbDown ? 'simulated_outage' : dbMode,
    simulatedOutage: simulatedDbDown,
  };
}

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI?.trim();
  const allowMemoryFallback = process.env.DEMO_MEMORY_DB !== 'false';

  if (uri) {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 8000,
      });
      dbMode = 'atlas';
      console.log('[DB] Connected to MongoDB Atlas');
      return { mode: dbMode, connected: true };
    } catch (err) {
      console.error('[DB] MongoDB Atlas connection failed:', err.message);
      if (!allowMemoryFallback) {
        dbMode = 'disconnected';
        throw err;
      }
      console.warn('[DB] Falling back to local in-memory MongoDB for Demo Mode...');
    }
  }

  if (allowMemoryFallback) {
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      const memUri = memoryServer.getUri();
      await mongoose.connect(memUri);
      dbMode = 'memory_demo';
      console.log('[DB] Connected to Demo In-Memory MongoDB (configure MONGODB_URI for MongoDB Atlas)');
      return { mode: dbMode, connected: true };
    } catch (err) {
      dbMode = 'disconnected';
      console.error('[DB] Failed to start in-memory MongoDB:', err.message);
      throw err;
    }
  }

  dbMode = 'disconnected';
  throw new Error('MONGODB_URI is not set and DEMO_MEMORY_DB fallback is disabled.');
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  dbMode = 'disconnected';
}
