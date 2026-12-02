import {
  answerText,
  brandReply,
  HELP_WORDS,
  SMS_CONFIRMATION,
  SMS_HELP,
  SMS_STOP,
  START_WORDS,
  STOP_WORDS,
  TEXT_FALLBACK,
} from "@/lib/agent/text";
import { env } from "@/lib/env";
import {
  flagNeedsHuman,
  hasOptedOut,
  recentTexts,
  recordInboundText,
  recordOutboundText,
  recordTextConsent,
  repliesInLastDay,
  wasAnswered,
} from "@/lib/texts";
import { escapeXml, readVerifiedTwilioForm, twimlResponse } from "@/lib/twilio/signature";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_REPLY = `<?xml version="1.0" encoding="UTF-8"?><Response/>`;

/**
 * Most replies one number can get in a day. A person never reaches it; an
 * auto-responder answering our auto-responder would, and this is what ends
 * that loop.
 */
const DAILY_REPLY_CAP = 40;

function message(body: string): Response {
  return twimlResponse(
    `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(body)}</Message></Response>`,
  );
}

/**
 * Twilio "A message comes in" webhook for the support line. A text gets an
 * answer from the same facts the phone agent has; the reply goes back in the
 * response, so there is no second request to fail.
 *
 * STOP, START and HELP come first and never reach the model. Carriers require
 * them, with the exact wording the program was registered with. When Twilio's
 * own opt-out handling has already replied (it says so with OptOutType), we
 * log the keyword and stay quiet rather than answer twice.
 */
export async function POST(request: Request) {
  const form = await readVerifiedTwilioForm(request);
  if (!form) return new Response("forbidden", { status: 403 });

  const from = form.From;
  const body = (form.Body ?? "").trim();
  const sid = form.MessageSid ?? form.SmsMessageSid ?? null;
  if (!from) return new Response("bad request", { status: 400 });

  const keyword = body.toLowerCase();
  const twilioReplied = Boolean(form.OptOutType);
  const fixed = STOP_WORDS.has(keyword)
    ? { event: "opt_out" as const, reply: SMS_STOP }
    : START_WORDS.has(keyword)
      ? { event: "opt_in" as const, reply: SMS_CONFIRMATION }
      : HELP_WORDS.has(keyword)
        ? { event: null, reply: SMS_HELP }
        : null;

  if (fixed) {
    try {
      const fresh = await recordInboundText({ messageSid: sid, from, body, kind: "keyword" });
      if (fresh && fixed.event) await recordTextConsent(from, fixed.event);
      if (fresh && !twilioReplied) {
        await recordOutboundText({ to: from, body: fixed.reply, kind: "keyword" });
      }
    } catch (err) {
      // The keyword reply is the part a carrier requires; a database hiccup
      // must not stop it.
      console.error("recording a text keyword failed", err);
    }
    return twilioReplied ? twimlResponse(NO_REPLY) : message(fixed.reply);
  }

  // Nothing to answer: a picture with no words, or an empty body.
  if (!body) return twimlResponse(NO_REPLY);

  let history: Awaited<ReturnType<typeof recentTexts>> = [];
  try {
    const fresh = await recordInboundText({ messageSid: sid, from, body });
    // Twilio retries a webhook that did not answer in time. Answer again only
    // if the first attempt never got a reply out.
    if (!fresh && sid && (await wasAnswered(sid))) return twimlResponse(NO_REPLY);

    // They said STOP and have not said START: nothing goes back, not even an
    // answer. The text is kept and flagged so a person can call.
    if (await hasOptedOut(from)) {
      await flagNeedsHuman(sid);
      return twimlResponse(NO_REPLY);
    }
    if ((await repliesInLastDay(from)) >= DAILY_REPLY_CAP) {
      await flagNeedsHuman(sid);
      return twimlResponse(NO_REPLY);
    }
    history = await recentTexts(from);
  } catch (err) {
    console.error("loading the text thread failed", err);
  }
  // No database, or it failed: answer the one message on its own.
  if (history.length === 0) history = [{ direction: "inbound", body } as (typeof history)[number]];

  const answer = await answerText(history, { handoffAvailable: Boolean(env.handoffNumber()) });
  const reply = brandReply(answer?.reply ?? TEXT_FALLBACK);

  try {
    await recordOutboundText({ to: from, body: reply });
    if (!answer || answer.needsHuman) await flagNeedsHuman(sid);
  } catch (err) {
    console.error("recording the text reply failed", err);
  }

  return message(reply);
}
