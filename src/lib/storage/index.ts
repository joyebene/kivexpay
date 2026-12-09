import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { env } from "@/config/env";
import { badRequest } from "@/lib/utils/errors";

const ALLOWED: Record<string, { ext: string; magic: number[][] }> = {
  "image/jpeg": { ext: "jpg", magic: [[0xff, 0xd8, 0xff]] },
  "image/png": { ext: "png", magic: [[0x89, 0x50, 0x4e, 0x47]] },
  "application/pdf": { ext: "pdf", magic: [[0x25, 0x50, 0x44, 0x46]] },
};
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Validates declared type AND file signature, so a renamed executable cannot pass as a PNG. */
export function validateUpload(buf: Buffer, mime: string) {
  const rule = ALLOWED[mime];
  if (!rule) throw badRequest("Only JPEG, PNG or PDF files are accepted");
  if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) throw badRequest("File must be between 1 byte and 5MB");
  if (!rule.magic.some((m) => m.every((b, i) => buf[i] === b))) throw badRequest("File content does not match its type");
  return rule.ext;
}

const root = () => path.resolve(/*turbopackIgnore: true*/ process.cwd(), env().FILE_STORAGE_DIR);

/** Files are written outside /public and served only through authorised API routes. */
export async function saveFile(buf: Buffer, mime: string): Promise<string> {
  const ext = validateUpload(buf, mime);
  const key = `kyc/${randomBytes(16).toString("hex")}.${ext}`;
  const full = path.join(root(), key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buf, { mode: 0o600 });
  return key;
}

export async function readStoredFile(key: string): Promise<Buffer> {
  if (!/^kyc\/[a-f0-9]{32}\.(jpg|png|pdf)$/.test(key)) throw badRequest("Invalid file key");
  return readFile(path.join(root(), key));
}
