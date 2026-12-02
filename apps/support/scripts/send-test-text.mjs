// Sends a signed, Twilio-shaped text to a running instance and prints the
// reply, without involving Twilio or a real phone.
//   node --env-file=.env.local scripts/send-test-text.mjs "who founded zol?" [+15550001111]
// Signs with TWILIO_AUTH_TOKEN against PUBLIC_BASE_URL, exactly as the
// webhook verifies, so it also proves the signature check.
import { randomUUID } from "node:crypto";
import twilio from "twilio";

const body = process.argv[2];
const from = process.argv[3] ?? "+15550001111";
const base = (process.env.PUBLIC_BASE_URL ?? "").replace(/\/$/, "");
const token = process.env.TWILIO_AUTH_TOKEN;
if (body === undefined || !base || !token) {
  console.error('usage: node --env-file=.env.local scripts/send-test-text.mjs "<text>" [from]');
  process.exit(1);
}

const url = `${base}/api/twilio/sms`;
const params = {
  MessageSid: process.env.TEST_MESSAGE_SID ?? `SM${randomUUID().replace(/-/g, "")}`,
  From: from,
  To: process.env.TWILIO_PHONE_NUMBER ?? "+15550000000",
  Body: body,
};
const res = await fetch(url, {
  method: "POST",
  headers: {
    "Content-Type": "application/x-www-form-urlencoded",
    "X-Twilio-Signature": twilio.getExpectedTwilioSignature(token, url, params),
  },
  body: new URLSearchParams(params),
});
const xml = await res.text();
const reply = /<Message>([\s\S]*?)<\/Message>/.exec(xml)?.[1];
console.log(`${res.status} ${reply ? reply.replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&") : "(no reply)"}`);
