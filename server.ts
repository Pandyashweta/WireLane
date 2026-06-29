import express from "express";
import http from "http";
import path from "path";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";

interface ExtWebSocket extends WebSocket {
  isAlive?: boolean;
  roomId?: string;
  role?: "sender" | "receiver";
  peer?: ExtWebSocket;
}

interface Room {
  id: string;
  senderSocket: ExtWebSocket | null;
  receiverSocket: ExtWebSocket | null;
  paired: boolean;
  expiresAt: number;
  timeoutId: NodeJS.Timeout;
}

const rooms = new Map<string, Room>();

// Helper to generate a 6-character uppercase alphanumeric room code
function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Removed lookalikes like O, I, 1, 0
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const PORT = 3000;

  // Security Hardening with Helmet
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "https://fonts.gstatic.com"],
          imgSrc: ["'self'", "data:", "blob:"],
          connectSrc: ["'self'", "ws:", "wss:", "http://localhost:3000", "ws://localhost:3000"],
          workerSrc: ["'self'", "blob:"],
          frameAncestors: ["'none'"],
          formAction: ["'none'"],
          baseUri: ["'none'"],
        },
      },
    })
  );

  app.use(express.json());

  // Rate Limiting for Room Creation
  const roomCreationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20, // limit each IP to 20 room creations per window
    message: { error: "Too many room creation requests from this IP. Please try again later." },
    standardHeaders: true,
    legacyHeaders: false,
  });

  // REST API Endpoint for creating a room
  app.post("/api/rooms", roomCreationLimiter, (req, res) => {
    // Clean expired rooms from map occasionally
    const now = Date.now();
    for (const [id, r] of rooms.entries()) {
      if (now > r.expiresAt) {
        clearTimeout(r.timeoutId);
        rooms.delete(id);
      }
    }

    // Try generating a unique room code
    let roomId = generateRoomCode();
    let attempts = 0;
    while (rooms.has(roomId) && attempts < 10) {
      roomId = generateRoomCode();
      attempts++;
    }

    const ttlMs = 15 * 60 * 1000; // 15 minutes room life if unjoined
    const expiresAt = Date.now() + ttlMs;

    const timeoutId = setTimeout(() => {
      const expiredRoom = rooms.get(roomId);
      if (expiredRoom) {
        if (expiredRoom.senderSocket) {
          expiredRoom.senderSocket.send(
            JSON.stringify({ type: "error", message: "Room expired due to inactivity." })
          );
          expiredRoom.senderSocket.terminate();
        }
        rooms.delete(roomId);
      }
    }, ttlMs);

    const room: Room = {
      id: roomId,
      senderSocket: null,
      receiverSocket: null,
      paired: false,
      expiresAt,
      timeoutId,
    };

    rooms.set(roomId, room);

    res.json({ roomId, expiresAt, ttlMs });
  });

  // REST API Endpoint to verify if a room is joinable
  app.get("/api/rooms/:roomId", (req, res) => {
    const { roomId } = req.params;
    const room = rooms.get(roomId?.toUpperCase());
    if (!room) {
      res.status(404).json({ error: "Room not found. Check the code and try again." });
      return;
    }
    if (room.paired) {
      res.status(400).json({ error: "This room is already full or transfer is underway." });
      return;
    }
    res.json({ valid: true });
  });

  // WebSocket Server
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const { pathname } = new URL(request.url || "", `http://${request.headers.host}`);
    
    // Simple origin check
    const origin = request.headers.origin;
    const host = request.headers.host;
    if (origin && host) {
      const originUrl = new URL(origin);
      // Allow self requests
      if (originUrl.host !== host && process.env.NODE_ENV === "production") {
        socket.destroy();
        return;
      }
    }

    if (pathname === "/ws") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on("connection", (ws: ExtWebSocket) => {
    ws.isAlive = true;

    ws.on("pong", () => {
      ws.isAlive = true;
    });

    ws.on("message", (messageData) => {
      // Security check: limit signaling message size to 64KB (SDP/ICE are tiny)
      // This strictly prevents sending file chunk data through the signaling server
      if (messageData.toString().length > 65536) {
        ws.send(JSON.stringify({ type: "error", message: "Message size limit exceeded." }));
        ws.terminate();
        return;
      }

      let parsed: any;
      try {
        parsed = JSON.parse(messageData.toString());
      } catch (err) {
        return;
      }

      if (parsed.type === "join-room") {
        const rawRoomId = parsed.roomId;
        if (!rawRoomId) return;
        const roomId = rawRoomId.toUpperCase();

        const room = rooms.get(roomId);
        if (!room) {
          ws.send(JSON.stringify({ type: "error", message: "Room not found. Check the code and try again." }));
          return;
        }

        if (room.paired) {
          ws.send(JSON.stringify({ type: "error", message: "This room is already connected." }));
          return;
        }

        if (!room.senderSocket) {
          // First to join is the sender (room creator)
          room.senderSocket = ws;
          ws.roomId = roomId;
          ws.role = "sender";
          ws.send(JSON.stringify({ type: "waiting-for-peer" }));
        } else {
          // Second to join is the receiver
          room.receiverSocket = ws;
          ws.roomId = roomId;
          ws.role = "receiver";
          room.paired = true;

          // Link them directly for fast relay
          const sender = room.senderSocket;
          ws.peer = sender;
          sender.peer = ws;

          // Clear room TTL timer
          clearTimeout(room.timeoutId);

          // Delete the room from table so it cannot be reused or discovered
          rooms.delete(roomId);

          // Send confirmation to both
          sender.send(JSON.stringify({ type: "paired", role: "sender" }));
          ws.send(JSON.stringify({ type: "paired", role: "receiver" }));
        }
      } else if (parsed.type === "signal") {
        // Blind relay of SDP offers, answers, and ICE candidates to paired peer
        if (ws.peer && ws.peer.readyState === WebSocket.OPEN) {
          ws.peer.send(JSON.stringify({ type: "signal", data: parsed.data }));
        }
      }
    });

    ws.on("close", () => {
      // Handle cleanup
      if (ws.peer) {
        // Notify the peer that connection was lost
        if (ws.peer.readyState === WebSocket.OPEN) {
          ws.peer.send(
            JSON.stringify({
              type: "peer-disconnected",
              reason: "The other user closed their browser window or lost network connection.",
            })
          );
        }
        ws.peer.peer = undefined;
      }

      // If they were still in a room that hadn't paired, clean it up
      if (ws.roomId && rooms.has(ws.roomId)) {
        const room = rooms.get(ws.roomId)!;
        if (room.senderSocket === ws) {
          clearTimeout(room.timeoutId);
          rooms.delete(ws.roomId);
        }
      }
    });

    ws.on("error", () => {
      ws.terminate();
    });
  });

  // Heartbeat ping/pong interval to prune dead sockets
  const interval = setInterval(() => {
    wss.clients.forEach((ws: ExtWebSocket) => {
      if (ws.isAlive === false) {
        if (ws.peer) {
          if (ws.peer.readyState === WebSocket.OPEN) {
            ws.peer.send(
              JSON.stringify({
                type: "peer-disconnected",
                reason: "The other user disconnected due to a lost socket connection.",
              })
            );
          }
          ws.peer.peer = undefined;
        }
        return ws.terminate();
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on("close", () => {
    clearInterval(interval);
  });

  // Vite Integration for Dev / Production Static Assets
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT} in ${process.env.NODE_ENV || "development"} mode`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
