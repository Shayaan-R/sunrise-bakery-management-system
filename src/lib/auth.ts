import "server-only";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { readSession } from "./session";
import { can, type Permission } from "./permissions";
import { AuthError } from "./errors";

/** Returns the logged-in, active user or null. Re-checks the database so deactivated accounts lose access immediately. */
export async function getCurrentUser() {
  const session = await readSession();
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, username: true, fullName: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) return null;
  return user;
}

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** For pages: redirect to login if not signed in, or to an access-denied page if the role lacks the permission. */
export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user.role, permission)) redirect("/denied");
  return user;
}

/** For server actions: throw instead of redirecting so the action can return a clear error message. */
export async function authorize(permission: Permission): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Your session has expired. Please sign in again.");
  if (!can(user.role, permission)) throw new AuthError("You are not authorised to perform this action.");
  return user;
}
