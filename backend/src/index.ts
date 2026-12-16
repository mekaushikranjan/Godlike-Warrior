import 'dotenv/config';
import http from 'http';
import { Server } from 'socket.io';
import { createApp } from './app';
import { setSocketServer } from './lib/realtime';
import { initNotificationQueue } from './services/notifications.service';

const PORT = Number(process.env.PORT || 4000);
const app = createApp();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL,
    credentials: true,
  },
});

io.on('connection', (socket) => {
  socket.on('join:tournament', (tournamentId: string) => {
    if (tournamentId) socket.join(`tournament:${tournamentId}`);
  });
  socket.on('join:user', (userId: string) => {
    if (userId) socket.join(`user:${userId}`);
  });
});

setSocketServer(io);
initNotificationQueue();

server.listen(PORT, () => {
  console.log(`[gw-backend] API + Socket.IO server listening on port ${PORT}`);
});
