import { Server } from 'socket.io';
import { getEnvConfig } from '../config/env.js';

let ioInstance = null;

export function initSocketHub(httpServer, clientOrigin = '*') {
  const env = getEnvConfig();
  const origins =
    clientOrigin === '*' || env.nodeEnv !== 'production'
      ? true
      : Array.from(
          new Set([
            ...env.allowedOrigins,
            clientOrigin,
            'http://localhost:5173',
            'http://127.0.0.1:5173'
          ])
        );

  ioInstance = new Server(httpServer, {
    cors: {
      origin: origins,
      methods: ['GET', 'POST'],
      credentials: true
    }
  });

  ioInstance.on('connection', (socket) => {
    socket.emit('system:connected', {
      connectedAt: new Date().toISOString(),
      message: 'Connected to PolicyPrism Real-Time Market & Agent Telemetry Stream'
    });
  });

  return ioInstance;
}

export function emitSocketEvent(eventName, payload) {
  if (ioInstance) {
    ioInstance.emit(eventName, payload);
  }
}
