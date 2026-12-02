-- =============================================================================
-- 0015 — password resets
--
-- Until now a forgotten password was the end of the account. Sign-in is the
-- only door, `staff.password_hash` is the only key, and nothing in the product
-- could mint a new one — the person was locked out until somebody ran an UPDATE
-- by hand against production.
--
-- Why this is a table and not an email link: ZOL still sends no email. 0001
-- said so about invites and it is just as true here, so a reset follows the
-- invite's shape exactly — an owner issues it, the link is shown once, and it
-- gets handed over however that shop already talks. The same storage rule
-- applies: the row holds the SHA-256, never the token, so a dump of this table
-- cannot be replayed into anybody's account.
--
-- When email does exist, none of this changes. The delivery of the link is the
-- only part that moves; the table, the expiry and the consume-once semantics
-- are already what an emailed reset would need.
-- =============================================================================

CREATE TABLE IF NOT EXISTS password_resets (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id   uuid NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  -- hex SHA-256 of the token in the link.
  token_hash text NOT NULL UNIQUE,
  -- Who issued it. NULL when it came from scripts/reset-password.mjs, which
  -- runs from a laptop with no session behind it — the way back in for a sole
  -- owner, who by definition has no other owner to ask.
  issued_by  uuid REFERENCES staff(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  -- Consumed. Set in the same transaction that writes the new password, so a
  -- link cannot be spent twice even if two tabs submit it at once.
  used_at    timestamptz,
  -- Superseded or withdrawn. Issuing a fresh link revokes the outstanding one,
  -- so at most one live link exists per person and handing over the wrong one
  -- out of a text thread fails closed.
  revoked_at timestamptz
);

-- The reset page looks up by token_hash, which the UNIQUE above already
-- indexes. This one serves the revoke-then-issue step and the "is there a live
-- link out for this person" read on the team page.
CREATE INDEX IF NOT EXISTS password_resets_staff
  ON password_resets (staff_id, created_at DESC);
