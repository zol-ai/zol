import { headers } from "next/headers";

import { issuePasswordReset, revokeInvite } from "@/app/actions/auth";
import { PageHead } from "@/components/app/shell";
import { Notice, Tag } from "@/components/app/ui";
import { requireRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { CopyLink } from "./copy-link";
import { InviteForm } from "./invite-form";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Team" };

const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  advisor: "Advisor",
  tech: "Tech",
};

export default async function TeamPage(props: PageProps<"/app/team">) {
  const user = await requireRole("owner");
  const { invited, reset, saved } = await props.searchParams;

  const [staff, invites, liveResets] = await Promise.all([
    query<{
      id: string;
      full_name: string;
      email: string;
      role: string;
      specialties: string[];
      phone: string | null;
      last_login_at: string | null;
      password_hash: string | null;
    }>(
      `SELECT id, full_name, email, role, specialties, phone, last_login_at, password_hash
         FROM staff
        WHERE shop_id = $1 AND disabled_at IS NULL
        ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'advisor' THEN 1 ELSE 2 END,
                 full_name`,
      [user.shopId],
    ),
    query<{
      id: string;
      full_name: string;
      email: string;
      role: string;
      expires_at: string;
    }>(
      `SELECT id, full_name, email, role, expires_at
         FROM staff_invites
        WHERE shop_id = $1 AND accepted_at IS NULL AND revoked_at IS NULL
          AND expires_at > now()
        ORDER BY created_at DESC`,
      [user.shopId],
    ),
    // Who already has a link out. The token itself is unrecoverable, so this
    // can only say that one exists — which is the question an owner actually
    // has: did I already send this person one, or did they never get it?
    query<{ staff_id: string }>(
      `SELECT r.staff_id
         FROM password_resets r
         JOIN staff s ON s.id = r.staff_id
        WHERE s.shop_id = $1
          AND r.used_at IS NULL AND r.revoked_at IS NULL
          AND r.expires_at > now()`,
      [user.shopId],
    ),
  ]);

  const awaitingReset = new Set(liveResets.map((row) => row.staff_id));

  /*
    The host the owner is actually looking at — not ZOL_PUBLIC_URL, which
    exists to reconstruct the exact string Twilio signed and has nothing to do
    with where a person is browsing. An invite made on a preview deployment
    should point at that preview, and if the shop reaches production through
    a domain we haven't been told about, the link still works.
  */
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const protocol = h.get("x-forwarded-proto") ?? "https";
  const origin = `${protocol}://${host}`;

  return (
    <>
      <PageHead eyebrow="Your shop" title="Team" />

      {typeof invited === "string" && (
        <div className="mb-6">
          <CopyLink
            title="Invite ready — copy it now"
            note="Send it to them however you normally would. It works once, and expires in two weeks. This is the only time it’s shown."
            label="Invite link"
            url={`${origin}/invite/${invited}`}
          />
        </div>
      )}

      {typeof reset === "string" && (
        <div className="mb-6">
          <CopyLink
            title="Reset link ready — copy it now"
            note="Hand it over now: it works once and expires in two hours. They set a new password and are signed in; everything else signed in as them is signed out. This is the only time it’s shown."
            label="Password reset link"
            url={`${origin}/reset/${reset}`}
          />
        </div>
      )}

      {saved === "profile" && (
        <Notice tone="zol" className="mb-6">
          Saved.
        </Notice>
      )}

      <section className="card p-5 sm:p-6">
        <h2 className="t-h3 text-[1.125rem]">Invite someone</h2>
        <p className="mt-1 text-[0.9375rem] text-ink-2">
          They set their own password. You get a link to hand over — no email is
          sent.
        </p>
        <div className="mt-4">
          <InviteForm />
        </div>
      </section>

      {invites.length > 0 && (
        <section className="card mt-6 p-5 sm:p-6">
          <h2 className="t-h3 text-[1.125rem]">Waiting to join</h2>
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[0.9375rem] font-semibold text-ink">
                    {invite.full_name}
                    <span className="ml-2 tag tag-neutral">
                      {ROLE_LABEL[invite.role] ?? invite.role}
                    </span>
                  </p>
                  <p className="t-data text-[0.8125rem] text-ink-3">
                    {invite.email} · expires {formatDate(invite.expires_at, user.timezone)}
                  </p>
                </div>
                <form action={revokeInvite}>
                  <input type="hidden" name="id" value={invite.id} />
                  <button className="btn btn-ghost btn-sm" type="submit">
                    Revoke
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card mt-6 p-5 sm:p-6">
        <h2 className="t-h3 text-[1.125rem]">People</h2>
        <p className="mt-1 text-[0.9375rem] text-ink-2">
          Specialties are what ZOL matches a complaint against when it picks a technician for
          a booking. The phone is how the shop reaches them, not something a customer sees.
        </p>
        <p className="mt-1.5 text-[0.9375rem] text-ink-2">
          Locked out? <span className="font-semibold text-ink">Reset password</span> makes a
          link to hand them, the same as an invite. No email is sent, and you never see or
          set their password.
        </p>
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {staff.map((person) => (
            <li key={person.id} className="py-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.9375rem] font-semibold text-ink">
                    {person.full_name}
                    <span className="ml-2 tag tag-neutral">
                      {ROLE_LABEL[person.role] ?? person.role}
                    </span>
                    {person.id === user.staffId && (
                      <span className="ml-1.5 text-[0.8125rem] font-normal text-ink-3">
                        you
                      </span>
                    )}
                  </p>
                  <p className="t-data text-[0.8125rem] text-ink-3">
                    {person.email}
                    {person.phone && ` · ${formatPhone(person.phone)}`}
                  </p>
                </div>
                <div className="flex flex-none items-center gap-3">
                  <p className="text-[0.8125rem] text-ink-3">
                    {person.last_login_at
                      ? `last in ${formatDate(person.last_login_at, user.timezone)}`
                      : person.password_hash
                        ? "never signed in"
                        : "no password set"}
                    {awaitingReset.has(person.id) && " · reset link out"}
                  </p>
                  {/*
                    Offered for everybody, yourself included. Settings can
                    change your password but asks for the current one, which is
                    precisely what somebody who needs this doesn't have — so an
                    owner still signed in on the counter tablet, who has
                    forgotten the password itself, gets out of it here.
                  */}
                  <form action={issuePasswordReset}>
                    <input type="hidden" name="staff_id" value={person.id} />
                    <button className="btn btn-ghost btn-sm" type="submit">
                      {awaitingReset.has(person.id)
                        ? "New reset link"
                        : "Reset password"}
                    </button>
                  </form>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {person.specialties.length > 0 ? (
                  person.specialties.map((item) => (
                    <Tag key={item} tone="neutral">
                      {item}
                    </Tag>
                  ))
                ) : (
                  <span className="text-[0.8125rem] text-ink-3">No specialties recorded.</span>
                )}
              </div>

              <details className="mt-2">
                <summary className="cursor-pointer list-none text-[0.8125rem] font-semibold text-emerald-deep [&::-webkit-details-marker]:hidden">
                  Edit specialties and phone
                </summary>
                <div className="mt-3 max-w-xl">
                  <ProfileForm staff={person} returnTo="/app/team?saved=profile" />
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
