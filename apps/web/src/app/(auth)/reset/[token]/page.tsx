import type { Metadata } from "next";
import Link from "next/link";

import { hashToken } from "@/lib/auth";
import { query } from "@/lib/db";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = {
  title: "Set a new password",
  robots: { index: false, follow: false },
};

export default async function ResetPage(props: PageProps<"/reset/[token]">) {
  const { token } = await props.params;

  /*
    Read-only here. The link is only spent by the action behind the form, so
    opening this page — or a link checker walking it, or the browser
    prefetching it — never burns the reset.
  */
  const rows = await query<{
    full_name: string;
    email: string;
    shop_name: string;
  }>(
    `SELECT s.full_name, s.email, sh.name AS shop_name
       FROM password_resets r
       JOIN staff s ON s.id = r.staff_id
       JOIN shops sh ON sh.id = s.shop_id
      WHERE r.token_hash = $1
        AND r.used_at IS NULL
        AND r.revoked_at IS NULL
        AND r.expires_at > now()
        AND s.disabled_at IS NULL`,
    [hashToken(token)],
  );

  const reset = rows[0];

  if (!reset) {
    return (
      <div className="card p-6 sm:p-8">
        <h1 className="t-h3 text-[1.5rem]">That link is no good</h1>
        <p className="mt-2 text-[0.9375rem] text-ink-2">
          Reset links last two hours, work once, and are cancelled the moment a
          newer one is made. Ask whoever runs the shop&rsquo;s ZOL account for a
          fresh one.
        </p>
        <p className="mt-6 border-t border-line pt-5 text-[0.875rem] text-ink-2">
          Remembered it after all?{" "}
          <Link
            href="/signin"
            className="font-semibold text-emerald-deep underline underline-offset-2"
          >
            Sign in
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div className="card p-6 sm:p-8">
      <h1 className="t-h3 text-[1.5rem]">Set a new password</h1>
      <p className="mt-1.5 text-[0.9375rem] text-ink-2">
        For <span className="t-data text-ink">{reset.email}</span> at{" "}
        {reset.shop_name}. Picking one signs you in and signs out anything else
        that was still signed in as you.
      </p>

      <div className="mt-6">
        <ResetForm token={token} />
      </div>
    </div>
  );
}
