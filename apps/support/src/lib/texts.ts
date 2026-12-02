import { getPool, requirePool } from "./db";

export type TextRow = {
  id: string;
  message_sid: string | null;
  peer_number: string;
  direction: "inbound" | "outbound";
  body: string;
  kind: "message" | "keyword";
  needs_human: boolean;
  at: Date;
};

export type ThreadSummary = {
  peer_number: string;
  last_at: Date;
  last_body: string;
  last_direction: "inbound" | "outbound";
  messages: number;
  needs_human: boolean;
};

/**
 * Store an inbound text. False when this MessageSid is already stored, which
 * is Twilio re-delivering a webhook. Without a database every text is fresh.
 */
export async function recordInboundText(input: {
  messageSid: string | null;
  from: string;
  body: string;
  kind?: TextRow["kind"];
}): Promise<boolean> {
  const pool = getPool();
  if (!pool) return true;
  const { rowCount } = await pool.query(
    `insert into text_messages (message_sid, peer_number, direction, body, kind)
     values ($1, $2, 'inbound', $3, $4)
     on conflict (message_sid) do nothing`,
    [input.messageSid, input.from, input.body, input.kind ?? "message"],
  );
  return (rowCount ?? 0) > 0;
}

export async function recordOutboundText(input: {
  to: string;
  body: string;
  kind?: TextRow["kind"];
}): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  await pool.query(
    `insert into text_messages (peer_number, direction, body, kind)
     values ($1, 'outbound', $2, $3)`,
    [input.to, input.body, input.kind ?? "message"],
  );
}

/** Whether a reply went out after this inbound text was stored. */
export async function wasAnswered(messageSid: string): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const { rows } = await pool.query<{ ok: boolean }>(
    `select exists (
       select 1 from text_messages o
         join text_messages i on i.message_sid = $1
        where o.peer_number = i.peer_number and o.direction = 'outbound' and o.id > i.id
     ) as ok`,
    [messageSid],
  );
  return rows[0]?.ok ?? false;
}

/** Flag the inbound text that needs a person, so it shows on the dashboard. */
export async function flagNeedsHuman(messageSid: string | null): Promise<void> {
  const pool = getPool();
  if (!pool || !messageSid) return;
  await pool.query(`update text_messages set needs_human = true where message_sid = $1`, [messageSid]);
}

export async function clearNeedsHuman(peerNumber: string): Promise<void> {
  await requirePool().query(
    `update text_messages set needs_human = false where peer_number = $1 and needs_human`,
    [peerNumber],
  );
}

/**
 * The recent conversation with one number, oldest first, for the model.
 * Keyword exchanges are left out: they are not conversation. A week is the
 * window; an older thread starts fresh.
 */
export async function recentTexts(peerNumber: string, limit = 20): Promise<TextRow[]> {
  const pool = getPool();
  if (!pool) return [];
  const { rows } = await pool.query<TextRow>(
    `select * from (
       select * from text_messages
        where peer_number = $1 and kind = 'message' and at > now() - interval '7 days'
        order by at desc, id desc limit $2
     ) recent order by at, id`,
    [peerNumber, limit],
  );
  return rows;
}

/** Replies sent to one number in the last day, for the runaway-loop cap. */
export async function repliesInLastDay(peerNumber: string): Promise<number> {
  const pool = getPool();
  if (!pool) return 0;
  const { rows } = await pool.query<{ n: string }>(
    `select count(*)::text as n from text_messages
      where peer_number = $1 and direction = 'outbound' and at > now() - interval '1 day'`,
    [peerNumber],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function recordTextConsent(phone: string, event: "opt_in" | "opt_out"): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  await pool.query(`insert into text_consent_events (phone, event) values ($1, $2)`, [phone, event]);
}

/** Whether this number's latest keyword by text was STOP. */
export async function hasOptedOut(phone: string): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const { rows } = await pool.query<{ event: string }>(
    `select event from text_consent_events where phone = $1 order by at desc, id desc limit 1`,
    [phone],
  );
  return rows[0]?.event === "opt_out";
}

export async function listThreads(limit = 100): Promise<ThreadSummary[] | null> {
  const pool = getPool();
  if (!pool) return null;
  const { rows } = await pool.query<ThreadSummary & { messages: string }>(
    `select distinct on (m.peer_number)
            m.peer_number, m.at as last_at, m.body as last_body, m.direction as last_direction,
            count(*) over (partition by m.peer_number)::text as messages,
            bool_or(m.needs_human) over (partition by m.peer_number) as needs_human
       from text_messages m
      order by m.peer_number, m.at desc, m.id desc`,
  );
  return rows
    .map((r) => ({ ...r, messages: Number(r.messages) }))
    .sort((a, b) => new Date(b.last_at).getTime() - new Date(a.last_at).getTime())
    .slice(0, limit);
}

export async function getThread(peerNumber: string): Promise<TextRow[] | null> {
  const pool = getPool();
  if (!pool) return null;
  const { rows } = await pool.query<TextRow>(
    `select * from text_messages where peer_number = $1 order by at, id`,
    [peerNumber],
  );
  return rows;
}
