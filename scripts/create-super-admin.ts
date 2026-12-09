/**
 * Creates the initial super administrator.
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='long-unique-password' npm run create-super-admin
 * The password is read from the environment of this one command only — it is never written to disk or logged.
 * After first sign-in you MUST enable 2FA (staff accounts cannot use /admin without it).
 */
import { connect, disconnect } from "./_env";
import { User } from "@/models/User";
import { Wallet } from "@/models/Wallet";
import { NotificationPreference } from "@/models/NotificationPreference";
import { hashPassword } from "@/lib/security/password";
import { passwordSchema } from "@/lib/validation/schemas";
import { newAccountId, newCustomerId, newWalletId } from "@/lib/security/ids";

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD for this command");
  const ok = passwordSchema.safeParse(password);
  if (!ok.success) throw new Error(`Weak password: ${ok.error.issues[0].message}`);
  await connect();
  if (await User.exists({ email })) throw new Error("A user with that email already exists");
  const u = await User.create({
    customerId: newCustomerId(), accountId: newAccountId(), username: `admin${Date.now().toString(36)}`, firstName: process.env.ADMIN_FIRST_NAME ?? "Super", lastName: process.env.ADMIN_LAST_NAME ?? "Admin",
    email, emailVerified: true, phone: "+10000000000", country: "United States", address: "KivexPay HQ", dateOfBirth: new Date("1990-01-01"),
    passwordHash: await hashPassword(password), role: "super_admin", acceptedTermsAt: new Date(),
  });
  await Wallet.create({ walletId: newWalletId(), user: u._id });
  await NotificationPreference.create({ user: u._id });
  console.log(`Super admin created: ${email}\nNext: sign in, go to Dashboard → Security and enable 2FA, then open /admin.`);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(disconnect);
