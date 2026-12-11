/**
 * Multi-currency / funding-source migration. DRY RUN by default.
 *   npx tsx scripts/migrate-multi-currency.ts            # report only, writes nothing
 *   npx tsx scripts/migrate-multi-currency.ts --apply    # perform the migration (take a database backup first!)
 * Run it BEFORE deploying the new application version, ideally in a maintenance window. Safe to re-run.
 */
import { writeFileSync } from "node:fs";
import { connect, disconnect } from "./_env";
import { migrateMultiCurrency } from "@/lib/migrations/multi-currency";

async function main() {
  const apply = process.argv.includes("--apply");
  await connect();
  const report = await migrateMultiCurrency({ dryRun: !apply });
  const file = `migration-report-${new Date().toISOString().replace(/[:.]/g, "-")}${apply ? "" : "-dryrun"}.json`;
  writeFileSync(file, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report, flagged: `${report.flagged.length} wallet(s) flagged - see ${file}` }, null, 2));
  if (report.flagged.length) console.log("Flagged balances were NOT made withdrawable: they were classified as restricted KivexPay funds pending review.");
  if (!apply) console.log("Dry run only. Re-run with --apply to write changes.");
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(disconnect);
