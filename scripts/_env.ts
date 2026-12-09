import { existsSync } from "node:fs";
import mongoose from "mongoose";

for (const f of [".env.local", ".env"]) if (existsSync(f)) { process.loadEnvFile(f); break; }

export async function connect() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set (copy .env.example to .env.local)");
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}
export const disconnect = () => mongoose.disconnect();
