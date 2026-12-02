import type { Metadata } from "next";
import Link from "next/link";

import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Forgot your password",
  robots: { index: false, follow: false },
};

/**
 * Deliberately not a form.
 *
 * The usual "enter your email and we'll send you a link" needs an email
 * sender, and ZOL has none — not an oversight but the same carrier-reputation
 * problem as the SMS side, which is why invites are hand-delivered links too.
 * A form here could only ever accept an address and quietly do nothing, and
 * somebody locked out of their own shop would sit refreshing their inbox.
 *
 * So this page says what actually gets them back in. When there is a sending
 * domain, this becomes the form and the rest of the flow behind it — the
 * table, the expiry, the consume-once link — is already built.
 */
export default function ForgotPage() {
  return (
    <div className="card p-6 sm:p-8">
      <h1 className="t-h3 text-[1.5rem]">Forgot your password</h1>
      <p className="mt-1.5 text-[0.9375rem] text-ink-2">
        ZOL doesn&rsquo;t send email yet, so there&rsquo;s no link to mail you.
        Somebody at your shop can make you one in about ten seconds.
      </p>

      <ol className="mt-5 flex flex-col gap-3 border-t border-line pt-5 text-[0.9375rem] text-ink-2">
        <li>
          <span className="font-semibold text-ink">Ask an owner at your shop.</span>{" "}
          Anyone with the owner role can do this.
        </li>
        <li>
          They open <span className="t-data text-ink">Team</span> &rarr;{" "}
          <span className="t-data text-ink">People</span>, find your name, and
          hit <span className="font-semibold text-ink">Reset password</span>.
        </li>
        <li>
          They hand you the link it shows. It works once, expires in two hours,
          and you pick the new password yourself &mdash; they never see it.
        </li>
      </ol>

      <p className="mt-5 border-t border-line pt-5 text-[0.875rem] text-ink-2">
        <span className="font-semibold text-ink">
          You&rsquo;re the only owner, and it&rsquo;s you who is locked out?
        </span>{" "}
        Then there&rsquo;s nobody at the shop who can issue it. Email{" "}
        <a
          href={`mailto:${site.contactEmail}`}
          className="font-semibold text-emerald-deep underline underline-offset-2"
        >
          {site.contactEmail}
        </a>{" "}
        from the address on the account and we&rsquo;ll send a link back.
      </p>

      <p className="mt-6 border-t border-line pt-5 text-[0.875rem] text-ink-2">
        Got it sorted?{" "}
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
