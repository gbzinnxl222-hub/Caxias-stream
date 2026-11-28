
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

app.use(express.static(path.join(__dirname, "public")));

const rooms = new Map();

function getRoom(code) {
  if (!rooms.has(code)) {
    rooms.set(code, {
      name: code,
      participants: new Map()
    });
  }
  return rooms.get(code);
}

function sendParticipants(code) {
  const room = rooms.get(code);
  if (!room) return;

  io.to(code).emit(
    "participants-updated",
    Array.from(room.participants.values())
  );
}

io.on("connection", (socket) => {
  socket.on("join-room", ({ room: code, role, name, roomName }) => {
    code = String(code || "").trim().toUpperCase();
    name = String(name || "Participante").trim().slice(0, 20);
    roomName = String(roomName || code).trim().slice(0, 35);

    if (!/^[A-Z0-9]{5,8}$/.test(code)) {
      socket.emit("app-error", "Código de sala inválido.");
      return;
    }

    if (socket.data.room) {
      const oldCode = socket.data.room;
      socket.leave(oldCode);
      const oldRoom = rooms.get(oldCode);
      if (oldRoom) {
        oldRoom.participants.delete(socket.id);
        sendParticipants(oldCode);
        if (oldRoom.participants.size === 0) rooms.delete(oldCode);
      }
    }

    const data = getRoom(code);
    if (data.participants.size === 0 || role === "host") {
      data.name = roomName || data.name;
    }

    const participant = {
      id: socket.id,
      name,
      role: role === "host" ? "ADMIN" : "PARTICIPANTE",
      sharing: false,
      micOn: false
    };

    data.participants.set(socket.id, participant);
    socket.data.room = code;
    socket.join(code);

    socket.emit("joined", {
      room: code,
      roomName: data.name,
      participants: Array.from(data.participants.values())
    });

    socket.to(code).emit("participant-joined", participant);
    sendParticipants(code);
  });

  socket.on("screen-signal", ({ to, side, data }) => {
    if (!socket.data.room || !to || !data) return;

    io.to(to).emit("screen-signal", {
      from: socket.id,
      side,
      data
    });
  });

  socket.on("voice-signal", ({ to, side, data }) => {
    if (!socket.data.room || !to || !data) return;

    io.to(to).emit("voice-signal", {
      from: socket.id,
      side,
      data
    });
  });

  socket.on("screen-state", (sharing) => {
    const code = socket.data.room;
    if (!code) return;

    const room = rooms.get(code);
    const participant = room?.participants.get(socket.id);
    if (!participant) return;

    participant.sharing = !!sharing;
    sendParticipants(code);

    socket.to(code).emit("screen-ended", {
      id: socket.id,
      sharing: !!sharing
    });
  });

  socket.on("voice-state", (micOn) => {
    const code = socket.data.room;
    if (!code) return;

    const room = rooms.get(code);
    const participant = room?.participants.get(socket.id);
    if (!participant) return;

    participant.micOn = !!micOn;
    sendParticipants(code);
  });

  socket.on("leave-room", () => {
    removeParticipant(socket);
  });

  socket.on("disconnect", () => {
    removeParticipant(socket);
  });
});

function removeParticipant(socket) {
  const code = socket.data.room;
  if (!code) return;

  const room = rooms.get(code);
  if (!room) return;

  room.participants.delete(socket.id);
  socket.to(code).emit("screen-ended", {
    id: socket.id,
    sharing: false
  });
  socket.to(code).emit("participant-left", socket.id);

  socket.leave(code);
  socket.data.room = null;

  sendParticipants(code);

  if (room.participants.size === 0) {
    rooms.delete(code);
  }
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`CAXIAS STREAM online na porta ${PORT}`);
});
