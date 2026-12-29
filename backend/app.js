// import express from "express";
// import { Server } from "socket.io";
// const app = express();
// import dotenv from "dotenv";
// import cors from "cors";
// import connectdb from "./db.js";
// import userroute from "./routes/userroutes.js";
// import Message from "./models/messagemodel.js"
// import { verifyToken } from "./middlewares/verifytoken.js";
// //import { startEmailWorker } from "./emailWorker.js";

// dotenv.config();
// app.use(cors());

// app.use(express.json());

// app.use('/api', userroute);

// await connectdb();

// // Start SQS email worker (polls queue and sends emails via nodemailer)
// //startEmailWorker();



// const server = app.listen(5000,()=>{ console.log("server is runing")});

// const io = new Server(server,{
//     cors: {
//       origin: '*', 
//       methods: ['GET', 'POST'],
//     },
//   });
//   const onlineUsers = new Set();
//   // const onlineUsers = new Map(); 
  
//    const userSockets = {};
  
  
//   io.on('connection',(socket)=>{
//     console.log(`User connected: ${socket.id}`);
  
//     const token = socket.handshake.query.token;
//     // console.log("token is",token);
//     const user = verifyToken(token);

//     // const onlineUsers = new Map();
     
    


//     if (!user) {
//         console.log('Invalid token. Disconnecting socket:', socket.id);
//         socket.disconnect();
//         return;
//     }

//     const userId = user.id;
    
//      console.log(`${userId} connected and is online`);
  
//      if (!userSockets[userId]) {
//       userSockets[userId] = [];
//   }
//   userSockets[userId].push(socket.id);
  
//     onlineUsers.add(user.id);
//     io.emit('onlineUsers', Array.from(onlineUsers));
    
//     console.log('User connected:', user.id);
//     console.log('Current online users:', onlineUsers);
  
//    //new
//    socket.on('callUser', ({ receiverId, signalData, from }) => {
//     const receiverSockets = userSockets[receiverId] || [];
//     receiverSockets.forEach(socketId => {
//         io.to(socketId).emit('incomingCall', { from, signalData });
//     });
// });

// // Handle Call Answering  
// socket.on('answerCall', ({ to, signal }) => {
//     const senderSockets = userSockets[to] || [];
//     senderSockets.forEach(socketId => {
//         io.to(socketId).emit('callAccepted', signal);
//     });
// });

// // Handle Call Rejection
// socket.on('rejectCall', ({ to }) => {
//     const senderSockets = userSockets[to] || [];
//     senderSockets.forEach(socketId => {
//         io.to(socketId).emit('callRejected');
//     });
// });

// // Handle Call End
// socket.on('endCall', ({ to }) => {
//     const senderSockets = userSockets[to] || [];
//     senderSockets.forEach(socketId => {
//         io.to(socketId).emit('callEnded');
//     });
// });




//     socket.on('sendMessage', async ({ senderId, receiverId, messageText, fileUrl, fileType, fileName, messageType, replyTo }) => {
//       try {
//           // Build message payload — support both text and file messages
//           const messagePayload = {
//               sender: senderId,
//               receiver: receiverId,
//               content: messageText || '',
//               messageType: messageType || 'text',
//           };

//           // Attach file metadata if present
//           if (fileUrl) {
//               messagePayload.fileUrl = fileUrl;
//               messagePayload.fileType = fileType || null;
//               messagePayload.fileName = fileName || null;
//           }

//           // Attach reply-to snapshot if present
//           if (replyTo) {
//               messagePayload.replyTo = replyTo;
//           }

//           const message = new Message(messagePayload);
//           await message.save();

//           console.log("New message saved:", message);

//           const senderSockets = userSockets[senderId] || [];
//           senderSockets.forEach(socketId => {
//               io.to(socketId).emit('receiveMessage', message);
//           });

//           const receiverSockets = userSockets[receiverId] || [];
//           receiverSockets.forEach(socketId => {
//               io.to(socketId).emit('receiveMessage', message);
//           });

//           console.log(`Message emitted to sender ${senderId} and receiver ${receiverId}`);
//       } catch (error) {
//           console.error("Error handling sendMessage:", error);
//       }
//   });
  

   
   
//   socket.on('userOffline', (userId) => {
//     console.log('User offline:', userId);
//     onlineUsers.delete(userId);
//     io.emit('onlineUsers', Array.from(onlineUsers));
// });
      
  
     
//     socket.on('typing', ({ senderId, receiverId, isTyping }) => {
//       socket.to(receiverId).emit('displayTyping', { senderId, isTyping });
//     });
     


// //     socket.on('disconnect', () => {
// //       onlineUsers.delete(user.id);
// //       io.emit('onlineUsers', Array.from(onlineUsers));
// //       console.log('User disconnected:', user.id);
// //   });


// //pls check need to check scket id=== arrya matching socket id in multiple device case

//   socket.on('disconnect', () => {
//   // Remove disconnected socket ID
//   userSockets[user.id] = (userSockets[user.id] || [])
//     .filter(socketId => socketId !== socket.id);

//   // Mark user offline only if no connections remain
//   if (userSockets[user.id].length === 0) {
//     delete userSockets[user.id];
//     onlineUsers.delete(user.id);
//   }

//   io.emit('onlineUsers', Array.from(onlineUsers));

//   console.log('User disconnected:', user.id);
// });
// })



  import express from "express";
import { Server } from "socket.io";
import dotenv from "dotenv";
import cors from "cors";
import connectdb from "./db.js";
import userroute from "./routes/userroutes.js";
import airoute from "./routes/airoutes.js";
import Message from "./models/messagemodel.js";
import { verifyToken } from "./middlewares/verifytoken.js";
//import { startEmailWorker } from "./emailWorker.js";

dotenv.config();

const app = express();

// Atlas / TLS peers sometimes drop idle sockets → ECONNRESET.
// Log and keep the process alive instead of dumping an unhandled stack.
const isBenignNetworkReset = (err) =>
  err?.code === "ECONNRESET" ||
  err?.code === "ETIMEDOUT" ||
  err?.code === "EPIPE" ||
  err?.message?.includes("ECONNRESET");

process.on("uncaughtException", (err) => {
  if (isBenignNetworkReset(err)) {
    console.warn("Ignored network reset:", err.code || err.message);
    return;
  }
  console.error("Uncaught exception:", err);
});

process.on("unhandledRejection", (reason) => {
  if (isBenignNetworkReset(reason)) {
    console.warn("Ignored network reset (rejection):", reason?.code || reason?.message || reason);
    return;
  }
  console.error("Unhandled rejection:", reason);
});

const allowedOrigins = [
  process.env.FRONTEND_URL,
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://konekto-web-eta.vercel.app",
]
  .filter(Boolean)
  .map((url) => url.trim().replace(/\/+$/, "")); // removes accidental spaces or trailing '/'

const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests without an Origin header (like health checks, curl, or server-to-server)
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`Not allowed by CORS: ${origin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
};

app.use(cors(corsOptions));
app.use(express.json());

// Health check used by Nginx (and uptime monitors).
// `instance` changes per process so you can see which backend answered.
app.get("/health", (req, res) => {
  const instance = process.env.INSTANCE_ID || `pid-${process.pid}`;
  res.set("X-Instance", instance);
  res.status(200).json({
    status: "ok",
    instance,
    pid: process.pid,
    port: Number(process.env.PORT || 5000),
  });
});

app.use("/api", userroute);
app.use("/api", airoute);
await connectdb();

// Start SQS email worker (polls queue and sends emails via nodemailer)
//startEmailWorker();

// Use Render's dynamic PORT in production, fallback to 5000 locally
const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`server is running on port ${PORT}`);
});

// const io = new Server(server, {
//   cors: {
//     origin: allowedOrigins.length > 0 ? allowedOrigins : "*",
//     methods: ["GET", "POST"],
//     credentials: true,
//   },
// });
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Socket CORS blocked: ${origin}`));
    },
    methods: ["GET", "POST"],
    credentials: true,
  },
});

// Share Socket.IO events across Node processes behind Nginx.
// Without this, a user on api-1 never receives a message handled by api-2.
let redisCmd = null;
if (process.env.REDIS_URL) {
  try {
    // Redis adapter is optional — only used when REDIS_URL is set (multi-instance).
    // Install @socket.io/redis-adapter and redis packages to enable it.
    const { createClient } = await import("redis");
    const { createAdapter } = await import("@socket.io/redis-adapter");
    const pubClient = createClient({ url: process.env.REDIS_URL });
    const subClient = pubClient.duplicate();
    pubClient.on("error", (err) => console.error("Redis error:", err.message));
    subClient.on("error", (err) => console.error("Redis subscriber error:", err.message));
    await Promise.all([pubClient.connect(), subClient.connect()]);
    io.adapter(createAdapter(pubClient, subClient));
    redisCmd = pubClient;
    console.log("Socket.IO Redis adapter connected");
  } catch (error) {
    console.error("Redis adapter unavailable. Run a single Node process only:", error.message);
  }
} else {
  console.log("REDIS_URL not set — sockets stay on this process only");
}

const roomFor = (userId) => String(userId);

const emitToUser = (userId, event, payload) => {
  if (!userId) return;
  io.to(roomFor(userId)).emit(event, payload);
};

const onlineUsers = new Set();

const broadcastOnline = async () => {
  if (redisCmd) {
    const members = await redisCmd.sMembers("chat:online");
    io.emit("onlineUsers", members);
    return;
  }
  io.emit("onlineUsers", Array.from(onlineUsers));
};

const markOnline = async (userId) => {
  const id = roomFor(userId);
  if (redisCmd) {
    await redisCmd.incr(`chat:presence:${id}`);
    await redisCmd.sAdd("chat:online", id);
  } else {
    onlineUsers.add(userId);
  }
  await broadcastOnline();
};

const markOffline = async (userId) => {
  const id = roomFor(userId);
  if (redisCmd) {
    const left = await redisCmd.decr(`chat:presence:${id}`);
    if (left <= 0) {
      await redisCmd.del(`chat:presence:${id}`);
      await redisCmd.sRem("chat:online", id);
    }
  } else {
    onlineUsers.delete(userId);
  }
  await broadcastOnline();
};
// const onlineUsers = new Map();

const userSockets = {};

io.on("connection", async (socket) => {
  console.log(`User connected: ${socket.id}`);

  const token = socket.handshake.query.token;
  // console.log("token is",token);
  const user = verifyToken(token);

  // const onlineUsers = new Map();

  if (!user) {
    console.log("Invalid token. Disconnecting socket:", socket.id);
    socket.disconnect();
    return;
  }

  const userId = user.id;

  console.log(`${userId} connected and is online`);

  if (!userSockets[userId]) {
    userSockets[userId] = [];
  }
  userSockets[userId].push(socket.id);
  socket.join(roomFor(user.id));

  await markOnline(user.id);

  console.log("User connected:", user.id);
  console.log("Current online users:", onlineUsers);

  //new
  socket.on("callUser", ({ receiverId, signalData, from }) => {
    emitToUser(receiverId, "incomingCall", { from, signalData });
  });

  socket.on("answerCall", ({ to, signal }) => {
    emitToUser(to, "callAccepted", signal);
  });

  socket.on("rejectCall", ({ to }) => {
    emitToUser(to, "callRejected");
  });

  socket.on("endCall", ({ to }) => {
    emitToUser(to, "callEnded");
  });

  socket.on(
    "sendMessage",
    async ({
      senderId,
      receiverId,
      messageText,
      fileUrl,
      fileType,
      fileName,
      messageType,
      replyTo,
    }) => {
      console.log("sendMessage received:", {
        senderId,
        receiverId,
        messageType: messageType || "text",
        hasFile: Boolean(fileUrl),
        fileName: fileName || null,
      });

      try {
        if (!senderId || !receiverId) {
          console.error("sendMessage missing senderId or receiverId");
          return;
        }

        // Build message payload — support both text and file messages
        const messagePayload = {
          sender: senderId,
          receiver: receiverId,
          content: messageText || "",
          messageType: messageType || (fileUrl ? "file" : "text"),
        };

        // Attach file metadata if present
        if (fileUrl) {
          messagePayload.fileUrl = fileUrl;
          messagePayload.fileType = fileType || null;
          messagePayload.fileName = fileName || null;
        }

        // Attach reply-to snapshot if present
        if (replyTo) {
          messagePayload.replyTo = replyTo;
        }

        const message = new Message(messagePayload);
        await message.save();

        console.log(
          "New message saved:",
          message._id,
          message.messageType,
          "on",
          process.env.INSTANCE_ID || process.pid
        );

        emitToUser(senderId, "receiveMessage", message);
        emitToUser(receiverId, "receiveMessage", message);

        console.log(
          `Message emitted to sender ${senderId} and receiver ${receiverId}`
        );
      } catch (error) {
        console.error("Error handling sendMessage:", error);
      }
    }
  );

  socket.on("userOffline", async (userId) => {
    console.log("User offline:", userId);
    await markOffline(userId);
  });

  socket.on("typing", ({ senderId, receiverId, isTyping }) => {
    emitToUser(receiverId, "displayTyping", { senderId, isTyping });
  });

  //     socket.on('disconnect', () => {
  //       onlineUsers.delete(user.id);
  //       io.emit('onlineUsers', Array.from(onlineUsers));
  //       console.log('User disconnected:', user.id);
  //   });

  //pls check need to check scket id=== arrya matching socket id in multiple device case

  socket.on("disconnect", async () => {
    userSockets[user.id] = (userSockets[user.id] || []).filter(
      (socketId) => socketId !== socket.id
    );

    if (redisCmd) {
      // One decrement per socket, including sockets on the other Nginx backend.
      await markOffline(user.id);
    } else if (userSockets[user.id].length === 0) {
      delete userSockets[user.id];
      onlineUsers.delete(user.id);
      await broadcastOnline();
    }

    if (userSockets[user.id]?.length === 0) {
      delete userSockets[user.id];
    }

    console.log("User disconnected:", user.id);
  });
});
