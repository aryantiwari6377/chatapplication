import mongoose from "mongoose";

const connectdb = async () => {
  try {
    mongoose.set("strictQuery", true);

    await mongoose.connect(
      process.env.MONGODB_URI ||
        "mongodb+srv://aryan:aryan@cluster0.o1st8ov.mongodb.net/chatapplication?retryWrites=true&w=majority&appName=Cluster0",
      {
        serverSelectionTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        maxPoolSize: 10,
      }
    );

    console.log("MongoDB connected");
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    throw error;
  }
};

mongoose.connection.on("connected", () => {
  console.log("MongoDB connection ready");
});

mongoose.connection.on("error", (err) => {
  // Atlas often closes idle TLS sockets → ECONNRESET; log without crashing
  console.error("MongoDB connection error:", err.code || err.message);
});

mongoose.connection.on("disconnected", () => {
  console.warn("MongoDB disconnected — mongoose will retry automatically");
});

mongoose.connection.on("reconnected", () => {
  console.log("MongoDB reconnected");
});

export default connectdb;
