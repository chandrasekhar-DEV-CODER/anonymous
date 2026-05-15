import http from "http";
import { Server } from "socket.io";
import { v4 as uuid } from "uuid";
import dotenv from "dotenv";

dotenv.config();
const server = http.createServer();
const port = process.env.PORT || 5000;

const io = new Server(server, { cors: { origin: "*" } });
const waitingQueue = [];
const activePairs = new Map();

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // Clean up if socket was somehow already in queue
  const idx = waitingQueue.indexOf(socket.id);
  if (idx !== -1) waitingQueue.splice(idx, 1);

  socket.on("start", () => {
    if (waitingQueue.length > 0) {
      const partner = waitingQueue.shift();
      const roomId = uuid();

      // Join both sockets to the room
      socket.join(roomId);
      io.sockets.sockets.get(partner)?.join(roomId);

      // Track active pair
      activePairs.set(socket.id, partner);
      activePairs.set(partner, socket.id);

      // Notify both clients
      socket.emit("matched", { roomId });
      io.to(partner).emit("matched", { roomId });

      console.log(`Paired ${socket.id} with ${partner} in room ${roomId}`);
    } else {
      waitingQueue.push(socket.id);
      console.log("User queued:", socket.id);
      socket.emit("waiting");
    }
  });

  socket.on("next", () => {

    handleLeave(socket.id);
  });

  function handleLeave(socketId) {
    // Remove from queue if waiting
    const idx = waitingQueue.indexOf(socketId);
    if (idx !== -1) waitingQueue.splice(idx, 1);

    // Handle active pair cleanup
    const partner = activePairs.get(socketId);
    if (partner) {
        activePairs.delete(socketId);
        activePairs.delete(partner);
        io.to(partner).emit("match_failed");
    }
  }


  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);

    // Remove from queue if waiting
    const idx = waitingQueue.indexOf(socket.id);
    if (idx !== -1) waitingQueue.splice(idx, 1);

    // Handle active pair cleanup
    const partner = activePairs.get(socket.id);
    if (partner) {
      activePairs.delete(socket.id);
      activePairs.delete(partner);
      io.to(partner).emit("match_failed");
    }
  });
});

server.listen(port, () => {
  console.log("Server is started at", port);
});
