import { NextResponse, type NextRequest } from "next/server";
import { isAuthorized } from "@/lib/site-auth";

export function middleware(request: NextRequest) {
  const password = process.env.SITE_PASSWORD;
  if (!password) return NextResponse.next();
  if (isAuthorized(request.headers.get("authorization"), password)) return NextResponse.next();
  return new NextResponse("Password required.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Stemcraft", charset="UTF-8"',
      "cache-control": "no-store",
    },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
