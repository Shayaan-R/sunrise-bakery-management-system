import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { AuthError, RuleError } from "./errors";

export { RuleError };

export type ActionResult = { ok: boolean; message: string; id?: number | string };

/** Wraps a server action so every failure becomes a clear message and nothing is partially saved. */
export async function run(fn: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof RuleError || e instanceof AuthError) return { ok: false, message: e.message };
    if (e instanceof ZodError) return { ok: false, message: e.issues.map((i) => i.message).join(" ") };
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      // MySQL reports the index name, e.g. "products_code_key" → "code".
      const raw = String((e.meta?.target as string | string[] | undefined) ?? "value");
      const field = raw.replace(/_key$/, "").split("_").slice(1).join(" ") || "value";
      return { ok: false, message: `That ${field} is already in use. Please enter a unique value.` };
    }
    // Set-up problems: explain what to fix instead of a generic message.
    if (e instanceof Prisma.PrismaClientInitializationError) {
      console.error(e);
      return { ok: false, message: "Cannot connect to the database. Check that MySQL is running and that DATABASE_URL in your .env file has the right username, password and database name, then restart the app." };
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && (e.code === "P2021" || e.code === "P2022")) {
      return { ok: false, message: "The database tables have not been created yet. Stop the app, run `npm run setup`, then start it again." };
    }
    if (e instanceof Error && e.message.includes("SESSION_SECRET")) {
      return { ok: false, message: "SESSION_SECRET in your .env file is missing or shorter than 32 characters. Set it to any long random text and restart the app." };
    }
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
    console.error(e);
    return { ok: false, message: "Something went wrong and no changes were saved. Please try again." };
  }
}
