import { z } from "zod";
import { api, body, limit } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { User } from "@/models/User";
import { Notification } from "@/models/Notification";
import { NotificationPreference } from "@/models/NotificationPreference";
import { queueEmail } from "@/lib/email/send";
import { audit } from "@/lib/security/audit";
import { requireSensitiveConfirmation } from "@/services/admin-guard";
import { badRequest } from "@/lib/utils/errors";

const schema = z.object({
  title: z.string().trim().min(3).max(140), message: z.string().trim().min(5).max(1000),
  audience: z.enum(["all", "verified", "unverified_kyc", "user"]), username: z.string().trim().optional(),
  sendEmail: z.boolean().default(false), confirm: z.literal(true), verificationCode: z.string().min(6).max(12),
});

export const POST = api(async (req) => {
  const { user: actor } = await requireStaff("announcements:send");
  limit(req, "announce", 5, 3600_000, String(actor._id));
  const d = await body(req, schema);
  await requireSensitiveConfirmation(actor._id, d.verificationCode);
  const f: Record<string, unknown> = { role: "customer", status: { $in: ["active", "restricted"] } };
  if (d.audience === "verified") f.kycStatus = "verified";
  if (d.audience === "unverified_kyc") f.kycStatus = { $ne: "verified" };
  if (d.audience === "user") { if (!d.username) throw badRequest("Username required"); f.username = d.username.toLowerCase(); }
  const users = await User.find(f).select("_id email").lean();
  const optedOut = new Set((await NotificationPreference.find({ "system.email": false }).select("user").lean()).map((p) => String(p.user)));
  await Notification.insertMany(users.map((u) => ({ user: u._id, category: "system", title: d.title, message: d.message })));
  let emails = 0;
  if (d.sendEmail) for (const u of users) { if (optedOut.has(String(u._id))) continue; await queueEmail({ to: u.email, user: u._id, template: "announcement", data: { title: d.title, message: d.message } }); emails++; } // only users who allow system emails
  await audit(actor, "announcement.send", { type: "announcement", id: d.audience }, { title: d.title, recipients: users.length, emails });
  return { ok: true, recipients: users.length, emails };
});
