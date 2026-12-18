import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { Role } from "@prisma/client";
import { db } from "./db";
import { ForbiddenError, UnauthorizedError } from "./errors";

export const SESSION_COOKIE_NAME = "zer0ut_session";

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  organizationId: string;
  organizationName: string;
  role: Role;
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("JWT_SECRET must be set and at least 16 characters");
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    const userId = (payload.sub as string | undefined) ?? (payload.userId as string | undefined);
    if (!userId || !payload.organizationId || !payload.role) {
      return null;
    }
    return {
      userId,
      email: (payload.email as string) ?? "",
      name: (payload.name as string) ?? "",
      organizationId: payload.organizationId as string,
      organizationName: (payload.organizationName as string) ?? "",
      role: payload.role as Role,
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await signSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const parsed = await verifySessionToken(token);
  if (!parsed) return null;

  const membership = await db.organizationMembership.findUnique({
    where: {
      userId_organizationId: {
        userId: parsed.userId,
        organizationId: parsed.organizationId,
      },
    },
    include: {
      user: { select: { email: true, name: true } },
      organization: { select: { name: true } },
    },
  });

  if (!membership) return null;

  return {
    userId: membership.userId,
    email: membership.user.email,
    name: membership.user.name,
    organizationId: membership.organizationId,
    organizationName: membership.organization.name,
    role: membership.role,
  };
}

export async function requireSession(allowedRoles?: Role[]): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new UnauthorizedError("Please sign in to continue");
  }
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    throw new ForbiddenError(
      `Action requires one of the following roles: ${allowedRoles.join(", ")}`
    );
  }
  return session;
}
