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
      participants: new Map()
    });
  }
  return rooms.get(code);
}

function broadcastParticipants(room) {
  const r = rooms.get(room);
  if (!r) return;

  const participants = Array.from(r.participants.values());

  io.to(room).emit('participants-updated', participants);
}

io.on('connection', s => {

  s.on('join-room', ({ room, role, name }) => {
    room = String(room || '').toUpperCase();

    name = String(name || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 20);

    if (!/^[A-Z0-9]{5,8}$/.test(room) ||
        !['host', 'viewer'].includes(role)) {
      return s.emit('app-error', 'Código inválido.');
    }

    if (role === 'viewer' && !name) {
      return s.emit('app-error', 'Digite seu nome antes de entrar.');
    }

    const r = state(room);

    if (role === 'host' && r.host && r.host !== s.id) {
      return s.emit('app-error', 'Já existe um transmissor nesta sala.');
    }

    s.data.room = room;
    s.data.role = role;
    s.join(room);

    const participant = {
      id: s.id,
      name: role === 'host' ? 'ADMIN' : name,
      role
    };

    r.participants.set(s.id, participant);

    if (role === 'host') {
      r.host = s.id;

      s.emit('joined', {
        role,
        room,
        viewers: r.viewers.size,
        participants: Array.from(r.participants.values())
      });

      for (const id of r.viewers) {
        s.emit('viewer-joined', { viewerId: id });
      }

      s.to(room).emit('host-available');

    } else {
      r.viewers.add(s.id);

      s.emit('joined', {
        role,
        room,
        hostOnline: !!r.host,
        participants: Array.from(r.participants.values())
      });

      if (r.host) {
        io.to(r.host).emit('viewer-joined', {
          viewerId: s.id
        });
      }
    }

    broadcastParticipants(room);
  });

  s.on('signal', ({ to, payload }) => {
    const target = io.sockets.sockets.get(to);

    if (target && target.data.room === s.data.room) {
      target.emit('signal', {
        from: s.id,
        payload
      });
    }
  });

  s.on('disconnect', () => {
    const room = s.data.room;

    if (!room || !rooms.has(room)) return;

    const r = rooms.get(room);

    r.participants.delete(s.id);

    if (s.data.role === 'host' && r.host === s.id) {
      r.host = null;
      io.to(room).emit('host-left');

    } else {
      r.viewers.delete(s.id);

      if (r.host) {
        io.to(r.host).emit('viewer-left', {
          viewerId: s.id
        });
      }
    }

    broadcastParticipants(room);

    if (!r.host && !r.viewers.size) {
      rooms.delete(room);
    }
  });
});

server.listen(PORT, () => {
  console.log('Caxias Stream na porta ' + PORT);
});
