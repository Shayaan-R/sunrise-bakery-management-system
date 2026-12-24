// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

/** Sends anyone without a valid session cookie to the login page. Roles are checked in each page and service. */
export async function middleware(req: NextRequest) {
  const token = req.cookies.get("sbms_session")?.value;
  try {
    if (!token) throw new Error("no session");
    await jwtVerify(token, new TextEncoder().encode(process.env.SESSION_SECRET));
    return NextResponse.next();
  } catch {
    return NextResponse.redirect(new URL("/login", req.url));
  }
}

export const config = { matcher: ["/((?!login|register|_next|favicon.ico|icon.svg).*)"] };
