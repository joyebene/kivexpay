import { connect, disconnect } from "./_env";
import { User } from "@/models/User";

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) {
    throw new Error("Please set the ADMIN_EMAIL environment variable for this command.");
  }

  await connect();

  const user = await User.findOne({ email });

  if (!user) {
    throw new Error(`User with email ${email} not found.`);
  }

  if (!user.twoFactorEnabled) {
    console.log(`2FA is already disabled for ${email}. No changes made.`);
    return;
  }

  user.twoFactorEnabled = false;
  user.twoFactorMethod = null; // Also clear the method
  await user.save();

  console.log(`2FA successfully disabled for admin account: ${email}`);
  console.log("The admin can now log in without a 2FA code. Please instruct them to re-enable 2FA through the application's security settings for enhanced security.");
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(disconnect);