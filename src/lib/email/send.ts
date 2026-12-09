import nodemailer from "nodemailer";
import { Resend } from "resend";
import type { Types } from "mongoose";
import { env } from "@/config/env";
import { EmailLog } from "@/models/EmailLog";
import { logger } from "@/lib/security/logger";
import { templates, type TemplateName, type EmailContent } from "./templates";

const MAX_ATTEMPTS = 5;

/** Queue an email in the outbox. Never throws: email problems must not break financial operations. */
export async function queueEmail<T extends TemplateName>(opts: { to: string; user?: Types.ObjectId; template: T; data: Parameters<(typeof templates)[T]>[0] }) {
  try {
    const c: EmailContent = (templates[opts.template] as (d: unknown) => EmailContent)(opts.data);
    const log = await EmailLog.create({ to: opts.to, user: opts.user, template: opts.template, subject: c.subject, html: c.html, text: c.text });
    // Fire-and-forget immediate attempt; the cron processor retries failures.
    void deliver(log._id.toString()).catch(() => undefined);
    return log._id;
  } catch (e) {
    logger.error("queueEmail failed", { template: opts.template, error: String(e) });
    return null;
  }
}

async function transport(content: { to: string; subject: string; html: string; text?: string }) {
  const cfg = env();
  if (cfg.EMAIL_PROVIDER === "resend") {
    if (!cfg.RESEND_API_KEY) throw new Error("RESEND_API_KEY not configured");
    const { error } = await new Resend(cfg.RESEND_API_KEY).emails.send({ from: cfg.EMAIL_FROM, ...content, text: content.text ?? "" });
    if (error) throw new Error(error.message);
    return "resend";
  }
  if (cfg.EMAIL_PROVIDER === "smtp") {
    if (!cfg.SMTP_HOST) throw new Error("SMTP_HOST not configured");
    const t = nodemailer.createTransport({ host: cfg.SMTP_HOST, port: cfg.SMTP_PORT, secure: cfg.SMTP_PORT === 465, auth: cfg.SMTP_USER ? { user: cfg.SMTP_USER, pass: cfg.SMTP_PASSWORD } : undefined });
    await t.sendMail({ from: cfg.EMAIL_FROM, ...content });
    return "smtp";
  }
  // "log" provider: no real delivery — clearly recorded as such, never reported as a live send.
  logger.info("email (log provider, NOT delivered)", { to: content.to, subject: content.subject });
  return "log";
}

export async function deliver(id: string) {
  const log = await EmailLog.findOneAndUpdate(
    { _id: id, status: { $in: ["queued", "failed"] }, attempts: { $lt: MAX_ATTEMPTS } },
    { $set: { status: "sending" }, $inc: { attempts: 1 } },
    { returnDocument: "after" },
  ).select("+html +text");
  if (!log) return;
  try {
    const provider = await transport({ to: log.to, subject: log.subject, html: log.html, text: log.text ?? undefined });
    await EmailLog.updateOne({ _id: log._id }, { $set: { status: "sent", sentAt: new Date(), provider, lastError: null } });
  } catch (e) {
    const backoffMin = Math.min(60, 2 ** log.attempts);
    await EmailLog.updateOne(
      { _id: log._id },
      { $set: { status: log.attempts >= MAX_ATTEMPTS ? "failed" : "queued", lastError: String(e).slice(0, 500), nextAttemptAt: new Date(Date.now() + backoffMin * 60_000) } },
    );
    logger.warn("email delivery failed", { id: String(log._id), attempts: log.attempts });
  }
}

/** Background processor: retries queued emails whose backoff has elapsed. Invoked by cron route. */
export async function processEmailQueue(limit = 50) {
  const due = await EmailLog.find({ status: "queued", nextAttemptAt: { $lte: new Date() }, attempts: { $lt: MAX_ATTEMPTS } }).limit(limit).select("_id");
  for (const d of due) await deliver(d._id.toString());
  return due.length;
}
