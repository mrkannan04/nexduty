import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

let isPostgresConnected = false;

export const getIsPostgresConnected = () => isPostgresConnected;
export const setIsPostgresConnected = (val) => {
  isPostgresConnected = Boolean(val);
};

export const connectDB = async () => {
  try {
    // Quick test connection
    await prisma.$connect();
    isPostgresConnected = true;
    console.log("\n======================================");
    console.log("✅ PostgreSQL connected via Prisma !!");
    console.log("======================================");
  } catch (error) {
    isPostgresConnected = false;
    console.warn("\n======================================");
    console.warn("⚠️  PostgreSQL connection notice:");
    console.warn("   PostgreSQL is not reachable at localhost:5432.");
    console.warn("   ⚡ Active Mode: Resilient Zero-Lag Dev Store.");
    console.warn("   To connect PostgreSQL, start Postgres on 5432 or set");
    console.warn("   DATABASE_URL in server/.env (e.g. Neon: https://neon.tech)");
    console.warn("======================================\n");
  }
};

/**
 * Execute a Prisma operation only if PostgreSQL is connected.
 * If disconnected or connection fails, immediately fallback to in-memory store.
 */
export const safePrisma = async (prismaFn, fallbackFn) => {
  if (!isPostgresConnected) {
    return typeof fallbackFn === "function" ? fallbackFn() : null;
  }
  try {
    return await prismaFn();
  } catch (err) {
    const msg = err?.message || "";
    if (msg.includes("Can't reach database server") || msg.includes("connection")) {
      isPostgresConnected = false;
    }
    return typeof fallbackFn === "function" ? fallbackFn() : null;
  }
};

export { prisma };
export default connectDB;
