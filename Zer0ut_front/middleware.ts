import { NextRequest, NextResponse } from "next/server";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/inventory",
  "/warehouses",
  "/ledger",
  "/suppliers",
  "/alerts",
  "/invoices",
  "/forecasts",
  "/purchase-orders",
  "/connectors",
  "/rebalancing",
  "/analytics",
  "/developer",
  "/warehouse",
  "/security",
  "/import",
  "/api-keys",
  "/settings",
];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  const sessionCookie = req.cookies.get("zer0ut_session")?.value;
  if (!sessionCookie) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/inventory/:path*",
    "/warehouses/:path*",
    "/ledger/:path*",
    "/suppliers/:path*",
    "/alerts/:path*",
    "/invoices/:path*",
    "/forecasts/:path*",
    "/purchase-orders/:path*",
    "/connectors/:path*",
    "/rebalancing/:path*",
    "/analytics/:path*",
    "/developer/:path*",
    "/warehouse/:path*",
    "/security/:path*",
    "/import/:path*",
    "/api-keys/:path*",
    "/settings/:path*",
  ],
};
