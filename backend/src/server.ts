import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { attachWebSocketServer } from './modules/events/events.ws.js';

const app = createApp();
const server = app.listen(env.PORT, () => {
  console.log(`Intelli Leave API listening on http://localhost:${env.PORT}/api/v1`);
});
const wss = attachWebSocketServer(server);

async function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down...`);
  wss.close();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
