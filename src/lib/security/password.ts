import { hash, verify } from "@node-rs/argon2";

// algorithm 2 === Argon2id (const enum is not usable under isolatedModules)
const opts = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (pw: string) => hash(pw, opts);
export async function verifyPassword(hashed: string, pw: string) {
  try {
    return await verify(hashed, pw);
  } catch {
    return false;
  }
}
