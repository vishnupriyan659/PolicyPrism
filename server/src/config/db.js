import mongoose from 'mongoose';
import { getEnvConfig } from './env.js';

const dbStatus = {
  connected: false,
  mode: 'initializing', // 'mongodb' | 'in_memory_demo'
  label: 'Initializing storage',
  uriRedacted: '',
  lastError: null,
  connectedAt: null
};

export function getDbStatus() {
  return { ...dbStatus };
}

export async function connectDatabase(customUri) {
  const { mongodbUri } = getEnvConfig();
  const targetUri = customUri || mongodbUri;
  dbStatus.uriRedacted = targetUri.replace(/\/\/([^:]+):([^@]+)@/, '//***:***@');

  if (!targetUri || targetUri === 'memory') {
    dbStatus.connected = false;
    dbStatus.mode = 'in_memory_demo';
    dbStatus.label = 'Temporary In-Memory Demo Mode (Configured)';
    dbStatus.lastError = null;
    return getDbStatus();
  }

  try {
    await mongoose.connect(targetUri, {
      serverSelectionTimeoutMS: 2200,
      connectTimeoutMS: 2200
    });
    dbStatus.connected = true;
    dbStatus.mode = 'mongodb';
    dbStatus.label = 'MongoDB Connected (Mongoose ODM)';
    dbStatus.lastError = null;
    dbStatus.connectedAt = new Date().toISOString();
    return getDbStatus();
  } catch (err) {
    dbStatus.connected = false;
    dbStatus.mode = 'in_memory_demo';
    dbStatus.label = 'Temporary In-Memory Demo Mode (MongoDB Unavailable)';
    dbStatus.lastError = err?.message || 'MongoDB connection refused';
    try {
      await mongoose.disconnect();
    } catch {
      // ignore disconnect errors
    }
    return getDbStatus();
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  dbStatus.connected = false;
}
