import type { Types } from "mongoose";
import { Notification, type NotificationCategory } from "@/models/Notification";
import { NotificationPreference } from "@/models/NotificationPreference";
import { User } from "@/models/User";
import { queueEmail } from "@/lib/email/send";
import type { TemplateName, templates } from "@/lib/email/templates";

// Categories whose in-app/email delivery can never be disabled by the user.
const MANDATORY: NotificationCategory[] = ["security", "account"];

type Channels = { email: boolean; inApp: boolean };

export async function getChannels(userId: Types.ObjectId, category: NotificationCategory): Promise<Channels> {
  if (MANDATORY.includes(category)) return { email: true, inApp: true };
  const pref = await NotificationPreference.findOne({ user: userId }).lean();
  const c = pref?.[category as "funding" | "transfers" | "kyc" | "system" | "support"];
  return { email: c?.email ?? true, inApp: c?.inApp ?? true };
}

export async function notify<T extends TemplateName>(opts: {
  userId: Types.ObjectId;
  category: NotificationCategory;
  title: string;
  message: string;
  link?: string;
  email?: { template: T; data: Parameters<(typeof templates)[T]>[0] };
  forceEmail?: boolean;
}) {
  const ch = await getChannels(opts.userId, opts.category);
  if (ch.inApp) {
    await Notification.create({ user: opts.userId, category: opts.category, title: opts.title, message: opts.message, link: opts.link });
  }
  if (opts.email && (ch.email || opts.forceEmail)) {
    const user = await User.findById(opts.userId).select("email").lean();
    if (user) await queueEmail({ to: user.email, user: opts.userId, template: opts.email.template, data: opts.email.data });
  }
}
