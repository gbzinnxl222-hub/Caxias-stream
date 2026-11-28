
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

const rooms = new Map();

function state(code) {
  if (!rooms.has(code)) {
    rooms.set(code, {
      host: null,
      viewers: new Set(),
      participants: new Map(),
      roomName: 'Sala sem nome'
    });
  }
  return rooms.get(code);
}

function broadcastParticipants(room) {
  const r = rooms.get(room);
  if (!r) return;
  io.to(room).emit(
    'participants-updated',
    Array.from(r.participants.values())
  );
}

function broadcastRoomInfo(room) {
  const r = rooms.get(room);
  if (!r) return;
  io.to(room).emit('room-info', {
    room,
    roomName: r.roomName
  });
}

io.on('connection', socket => {
  socket.on('join-room', ({ room, role, name, roomName }) => {
    room = String(room || '').toUpperCase().trim();
    name = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 20);
    roomName = String(roomName || '').trim().replace(/\s+/g, ' ').slice(0, 35);

    if (!/^[A-Z0-9]{5,8}$/.test(room) ||
        !['host', 'viewer'].includes(role)) {
      return socket.emit('app-error', 'Código de sala inválido.');
    }

    if (role === 'viewer' && !name) {
      return socket.emit('app-error', 'Digite seu nome para entrar.');
    }

    const r = state(room);

    if (role === 'host' && r.host && r.host !== socket.id) {
      return socket.emit('app-error', 'Já existe um transmissor nesta sala.');
    }

    if (role === 'host') {
      r.roomName = roomName || 'Sala sem nome';
      r.host = socket.id;
    }

    socket.data.room = room;
    socket.data.role = role;
    socket.join(room);

    r.participants.set(socket.id, {
      id: socket.id,
      name: role === 'host' ? 'ADMIN' : name,
      role,
      micOn: false
    });

    socket.emit('joined', {
      role,
      room,
      roomName: r.roomName,
      hostOnline: !!r.host,
      participants: Array.from(r.participants.values())
    });

    if (role === 'host') {
      for (const id of r.viewers) {
        socket.emit('viewer-joined', { viewerId: id });
      }
      socket.to(room).emit('host-available');
    } else {
      r.viewers.add(socket.id);
      if (r.host) {
        io.to(r.host).emit('viewer-joined', { viewerId: socket.id });
      }
    }

    broadcastRoomInfo(room);
    broadcastParticipants(room);
  });

  // Sinalização da transmissão de vídeo
  socket.on('signal', ({ to, payload }) => {
    const target = io.sockets.sockets.get(to);
    if (target && target.data.room === socket.data.room) {
      target.emit('signal', {
        from: socket.id,
        payload
      });
    }
  });

  // Sinalização do chat de voz
  socket.on('voice-signal', ({ to, payload }) => {
    const target = io.sockets.sockets.get(to);

    if (target &&
        target.data.room &&
        target.data.room === socket.data.room) {
      target.emit('voice-signal', {
        from: socket.id,
        payload
      });
    }
  });

  // Estado do microfone
  socket.on('voice-state', ({ micOn }) => {
    const room = socket.data.room;
    if (!room || !rooms.has(room)) return;

    const r = rooms.get(room);
    const participant = r.participants.get(socket.id);

    if (!participant) return;

    participant.micOn = !!micOn;
    broadcastParticipants(room);
  });

  socket.on('disconnect', () => {
    const room = socket.data.room;

    if (!room || !rooms.has(room)) return;

    const r = rooms.get(room);
    r.participants.delete(socket.id);

    if (socket.data.role === 'host' && r.host === socket.id) {
      r.host = null;
      io.to(room).emit('host-left');
    } else {
      r.viewers.delete(socket.id);

      if (r.host) {
        io.to(r.host).emit('viewer-left', {
          viewerId: socket.id
        });
      }
    }

    broadcastParticipants(room);

    if (!r.host && r.viewers.size === 0) {
      rooms.delete(room);
    }
  });
});

server.listen(PORT, () => {
  console.log('Caxias Stream na porta ' + PORT);
});
