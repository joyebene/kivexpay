import { api, pageParams } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Notification, NOTIFICATION_CATEGORIES } from "@/models/Notification";

export const GET = api(async (req) => {
  const { user } = await requireAuth();
  const { page, pageSize, skip, sp } = pageParams(req, 50);
  const f: Record<string, unknown> = { user: user._id };
  const cat = sp.get("category");
  if (cat && (NOTIFICATION_CATEGORIES as readonly string[]).includes(cat)) f.category = cat;
  if (sp.get("unread") === "1") f.read = false;
  const [items, total, unread] = await Promise.all([
    Notification.find(f).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean(),
    Notification.countDocuments(f),
    Notification.countDocuments({ user: user._id, read: false }),
  ]);
  return { notifications: items.map((n) => ({ id: n._id, category: n.category, title: n.title, message: n.message, link: n.link, read: n.read, createdAt: n.createdAt })), total, unread, page, pageSize };
});
