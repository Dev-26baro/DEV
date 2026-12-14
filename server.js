const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

const camps = {}; // Stores active camps and players

// Simple health check so visiting your Render URL in Chrome shows it's alive
app.get("/", (req, res) => {
  res.send("Blox Dungeon multiplayer server is online!");
});

io.on("connection", (socket) => {
  // 1. Host creates a new camp
  socket.on("createCamp", (playerData) => {
    const code = Math.random().toString(36).substring(2, 7).toUpperCase();
    camps[code] = {
      wave: 1,
      players: { [socket.id]: playerData }
    };
    socket.join(code);
    socket.emit("campCreated", { code, camp: camps[code] });
  });

  // 2. Another player joins using a camp code
  socket.on("joinCamp", ({ code, playerData }) => {
    const camp = camps[code];
    if (!camp) return socket.emit("errorMsg", "Camp code not found!");
    if (Object.keys(camp.players).length >= 16) {
      return socket.emit("errorMsg", "Camp is full (16/16)!");
    }

    camp.players[socket.id] = playerData;
    socket.join(code);
    io.to(code).emit("campUpdated", camp);
  });

  // 3. Sync movement, sword swings, and abilities to everyone in the camp
  socket.on("playerAction", ({ code, action }) => {
    socket.to(code).emit("remoteAction", { id: socket.id, action });
  });

  // 4. Clean up when someone closes their Chromebook
  socket.on("disconnect", () => {
    for (const [code, camp] of Object.entries(camps)) {
      if (camp.players[socket.id]) {
        delete camp.players[socket.id];
        io.to(code).emit("campUpdated", camp);
        if (Object.keys(camp.players).length === 0) {
          delete camps[code];
        }
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Blox Dungeon server running on ${PORT}`));
