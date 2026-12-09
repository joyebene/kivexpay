import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { configureMongoose } from "@/lib/db/connect";

(process.env as Record<string, string>).NODE_ENV = "test";
process.env.AUTH_SECRET = "a".repeat(40);
process.env.SESSION_SECRET = "b".repeat(40);
process.env.TWO_FACTOR_ENCRYPTION_KEY = "0123456789abcdef".repeat(4);
process.env.FILE_STORAGE_SECRET = "c".repeat(40);
process.env.FILE_STORAGE_DIR = "./storage-test";
process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
process.env.EMAIL_PROVIDER = "log";
process.env.SUPPORT_EMAIL = "support@kivexpay.test";
process.env.MONGODB_URI = "mongodb://placeholder";

let repl: MongoMemoryReplSet;

beforeAll(async () => {
  configureMongoose();
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(repl.getUri(), { dbName: "kivexpay_test" });
  // Ensure all indexes exist (unique constraints are part of what is under test).
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
});

beforeEach(async () => {
  const cols = await mongoose.connection.db!.collections();
  await Promise.all(cols.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await repl?.stop();
});
