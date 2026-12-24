// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import { redirect } from "next/navigation";
import { requireUser, HOME } from "@/lib/auth";

/** The site root sends each signed-in user to the first page for their role. */
export default async function RootPage() {
  const user = await requireUser();
  redirect(HOME[user.role]);
}
