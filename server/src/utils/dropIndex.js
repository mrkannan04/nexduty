import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config({ path: "./.env" });

const run = async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const db = mongoose.connection.db;
  
  try {
    await db.collection("users").dropIndex("phoneNumber_1");
    console.log("Dropped stale phoneNumber_1 index");
  } catch (e) {
    console.log("Index not found or already dropped:", e.message);
  }
  
  process.exit(0);
};

run();
