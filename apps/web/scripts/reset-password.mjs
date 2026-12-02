/**
 * Mint a password reset link for one account, from a laptop.
 *
 *   cd web
 *   node scripts/reset-password.mjs owner@shop.com
 *   node scripts/reset-password.mjs owner@shop.com --origin https://tryzol.com
 *
 * Same connection rules as migrate.mjs: INSTANCE_CONNECTION_NAME with
 * PGUSER/PGPASSWORD/PGDATABASE for Cloud SQL (plus `gcloud auth
 * application-default login`), or DATABASE_URL for local Postgres.
 *
 * Why this exists at all. In the product, an owner issues a reset from Team →
 * People. That covers everybody except one person: the shop's only owner, who
 * has nobody above them to ask. /forgot tells them to email support, and this
 * is what support runs. It is the whole of that promise — without it the page
 * is pointing at a door that doesn't open.
 *
 * It prints a link, not a password. Nobody operating this ever knows or sets
 * what the account's password becomes, which is the same rule the in-product
 * flow follows and the reason neither one can be used to quietly take an
 * account over. Everything else is the ordinary reset: two hours, works once,
 * revokes any outstanding link, and signs out every session when it's spent.
 */

import { createHash, randomBytes } from "node:crypto";

import pg from "pg";
import {
  AuthTypes,
  Connector,
  IpAddressTypes,
} from "@google-cloud/cloud-sql-connector";

const RESET_HOURS = 2;

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith("--"));
const originFlag = args.indexOf("--origin");
const origin =
  (originFlag !== -1 ? args[originFlag + 1] : undefined) ??
  process.env.ZOL_PUBLIC_URL ??
  "https://tryzol.com";

if (!email) {
  console.error("Usage: node scripts/reset-password.mjs <email> [--origin URL]");
  process.exit(1);
}

const instance = process.env.INSTANCE_CONNECTION_NAME;
const url = process.env.DATABASE_URL;

if (!instance && !url) {
  console.error(
    "Set INSTANCE_CONNECTION_NAME (Cloud SQL) or DATABASE_URL (local).",
  );
  process.exit(1);
}

let connector;
let client;

try {
  if (instance) {
    connector = new Connector();
    const options = await connector.getOptions({
      instanceConnectionName: instance,
      ipType:
        process.env.CLOUD_SQL_IP_TYPE === "PRIVATE"
          ? IpAddressTypes.PRIVATE
          : IpAddressTypes.PUBLIC,
      authType: AuthTypes.PASSWORD,
    });
    client = new pg.Client({
      ...options,
      user: process.env.PGUSER ?? "zol",
      password: process.env.PGPASSWORD,
      database: process.env.PGDATABASE ?? "zol",
    });
    console.log(`connecting to ${instance}`);
  } else {
    client = new pg.Client({ connectionString: url });
    console.log("connecting via DATABASE_URL");
  }

  await client.connect();

  const { rows } = await client.query(
    `SELECT s.id, s.full_name, s.role, sh.name AS shop_name
       FROM staff s
       JOIN shops sh ON sh.id = s.shop_id
      WHERE lower(s.email) = lower($1) AND s.disabled_at IS NULL`,
    [email],
  );

  const person = rows[0];
  if (!person) {
    // No decoy and no ambiguity here, unlike the sign-in form: the only person
    // who can run this already has the database.
    console.error(`\nNo active account on ${email}.`);
    process.exit(1);
  }

  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");

  await client.query("BEGIN");
  try {
    await client.query(
      `UPDATE password_resets SET revoked_at = now()
        WHERE staff_id = $1 AND used_at IS NULL AND revoked_at IS NULL`,
      [person.id],
    );
    // issued_by stays NULL: nobody in the shop issued this one, and the row
    // should say so rather than name whoever happened to be at the keyboard.
    await client.query(
      `INSERT INTO password_resets (staff_id, token_hash, expires_at)
       VALUES ($1, $2, now() + interval '1 hour' * $3)`,
      [person.id, hash, RESET_HOURS],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }

  console.log(
    `\n${person.full_name} — ${person.role} at ${person.shop_name}\n` +
      `\n  ${origin.replace(/\/$/, "")}/reset/${token}\n` +
      `\nGood for ${RESET_HOURS} hours, once. Any link issued before this one is now dead.` +
      `\nSend it to the address on the account and nowhere else.\n`,
  );
} catch (error) {
  console.error(`\nFAILED`);
  console.error(`  ${error.message}`);
  if (error.detail) console.error(`  detail: ${error.detail}`);
  if (error.hint) console.error(`  hint: ${error.hint}`);
  process.exitCode = 1;
} finally {
  await client?.end().catch(() => {});
  connector?.close();
}
