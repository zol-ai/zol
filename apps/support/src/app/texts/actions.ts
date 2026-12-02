"use server";

import { revalidatePath } from "next/cache";
import { clearNeedsHuman } from "@/lib/texts";

/** A person has dealt with this thread; take it off the waiting list. */
export async function markHandled(formData: FormData): Promise<void> {
  const number = String(formData.get("number") ?? "");
  if (!/^\+[1-9][0-9]{7,14}$/.test(number)) return;
  await clearNeedsHuman(number);
  revalidatePath("/texts");
  revalidatePath(`/texts/${encodeURIComponent(number)}`);
}
