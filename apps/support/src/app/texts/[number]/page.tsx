import Link from "next/link";
import { notFound } from "next/navigation";
import { formatPhone } from "@/lib/phone";
import { getThread } from "@/lib/texts";
import { markHandled } from "../actions";

export const dynamic = "force-dynamic";

export default async function TextThreadPage({
  params,
}: {
  params: Promise<{ number: string }>;
}) {
  const number = decodeURIComponent((await params).number);
  const messages = await getThread(number);
  if (!messages || messages.length === 0) notFound();
  const waiting = messages.some((m) => m.needs_human);

  return (
    <main className="mx-auto max-w-3xl p-8">
      <Link href="/texts" className="text-sm text-blue-700 hover:underline">
        ← All texts
      </Link>

      <div className="mt-4 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{formatPhone(number)}</h1>
        {waiting && (
          <form action={markHandled}>
            <input type="hidden" name="number" value={number} />
            <button
              type="submit"
              className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
            >
              Mark as handled
            </button>
          </form>
        )}
      </div>
      {waiting && (
        <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          This person is waiting on someone from the team. Call or text them back, then mark it
          handled.
        </p>
      )}

      <ol className="mt-6 space-y-3">
        {messages.map((m) => (
          <li
            key={m.id}
            className={`flex ${m.direction === "outbound" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                m.direction === "outbound"
                  ? "bg-neutral-900 text-white"
                  : m.needs_human
                    ? "border border-amber-300 bg-amber-50 text-neutral-900"
                    : "bg-neutral-100 text-neutral-900"
              }`}
            >
              <div className="whitespace-pre-wrap">{m.body}</div>
              <div
                className={`mt-1 text-xs ${
                  m.direction === "outbound" ? "text-neutral-400" : "text-neutral-500"
                }`}
              >
                {m.direction === "outbound" ? "Zol" : "Them"} · {new Date(m.at).toLocaleString()}
                {m.kind === "keyword" ? " · keyword" : ""}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </main>
  );
}
