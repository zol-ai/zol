import Link from "next/link";
import { formatPhone } from "@/lib/phone";
import { listThreads } from "@/lib/texts";

export const dynamic = "force-dynamic";

export default async function TextsPage() {
  const threads = await listThreads();

  if (threads === null) {
    return (
      <main className="mx-auto max-w-4xl p-8">
        <h1 className="text-2xl font-semibold">Zol Support · Texts</h1>
        <p className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-4 text-amber-900">
          <code>DATABASE_URL</code> is not set. Texts are still answered, but nothing is kept.
        </p>
      </main>
    );
  }

  const waiting = threads.filter((t) => t.needs_human).length;

  return (
    <main className="mx-auto max-w-6xl p-8">
      <header className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold">Zol Support · Texts</h1>
        <span className="text-sm text-neutral-500">
          {waiting > 0 ? `${waiting} waiting on a person` : "nobody waiting on a person"}
        </span>
      </header>

      <section className="mt-6 overflow-hidden rounded-lg border border-neutral-200">
        <table className="w-full text-sm">
          <thead className="bg-neutral-50 text-left text-neutral-600">
            <tr>
              <th className="px-4 py-2 font-medium">Last message</th>
              <th className="px-4 py-2 font-medium">From</th>
              <th className="px-4 py-2 font-medium">Messages</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium">Latest</th>
            </tr>
          </thead>
          <tbody>
            {threads.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-neutral-500">
                  No texts yet. Point the Twilio number&apos;s messaging webhook at{" "}
                  <code>/api/twilio/sms</code> and send it one.
                </td>
              </tr>
            )}
            {threads.map((t) => (
              <tr key={t.peer_number} className="border-t border-neutral-100 hover:bg-neutral-50">
                <td className="whitespace-nowrap px-4 py-2">
                  <Link
                    href={`/texts/${encodeURIComponent(t.peer_number)}`}
                    className="text-blue-700 hover:underline"
                  >
                    {new Date(t.last_at).toLocaleString()}
                  </Link>
                </td>
                <td className="whitespace-nowrap px-4 py-2">{formatPhone(t.peer_number)}</td>
                <td className="px-4 py-2">{t.messages}</td>
                <td className="whitespace-nowrap px-4 py-2">
                  {t.needs_human ? (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                      needs a person
                    </span>
                  ) : (
                    <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
                      answered
                    </span>
                  )}
                </td>
                <td className="max-w-md truncate px-4 py-2 text-neutral-700">
                  {t.last_direction === "outbound" ? "Zol: " : ""}
                  {t.last_body}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
