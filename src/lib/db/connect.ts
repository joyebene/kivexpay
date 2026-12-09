import mongoose from "mongoose";
import { env } from "@/config/env";

type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const g = globalThis as unknown as { _mongoose?: Cache };
const cache: Cache = g._mongoose ?? (g._mongoose = { conn: null, promise: null });

/**
 * Shared mongoose settings (also applied by the test harness so tests run under production settings).
 * NoSQL-injection defence: every request body/query is parsed by a Zod schema into primitive strings/numbers
 * before reaching a query, filters are built server-side, and user text is regex-escaped. We deliberately do NOT
 * enable `sanitizeFilter`, which would rewrite our own trusted `$gt`/`$in` operators.
 */
export function configureMongoose() {
  mongoose.set("strictQuery", true);
}

export async function connectDB() {
  if (cache.conn) return cache.conn;
  if (!cache.promise) {
    configureMongoose();
    cache.promise = mongoose.connect(env().MONGODB_URI, { bufferCommands: false, maxPoolSize: 10 });
  }
  cache.conn = await cache.promise;
  return cache.conn;
}
