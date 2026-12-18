import crypto from "crypto";
import { NextRequest } from "next/server";
import { db } from "./db";
import { UnauthorizedError } from "./errors";

export function generateApiKey(): { rawKey: string; keyHash: string; prefix: string } {
  const randomPart = crypto.randomBytes(24).toString("hex");
  const rawKey = `z0_live_${randomPart}`;
  const keyHash = hashApiKey(rawKey);
  const prefix = rawKey.slice(0, 14);
  return { rawKey, keyHash, prefix };
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export async function requireApiKey(request: NextRequest): Promise<{
  organizationId: string;
  apiKeyId: string;
}> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new UnauthorizedError("Missing or invalid Authorization: Bearer <api_key> header");
  }

  const rawKey = authHeader.slice("Bearer ".length).trim();
  if (!rawKey) {
    throw new UnauthorizedError("Empty API key");
  }

  const keyHash = hashApiKey(rawKey);
  const apiKey = await db.apiKey.findUnique({
    where: { keyHash },
    select: { id: true, organizationId: true, revokedAt: true },
  });

  if (!apiKey || apiKey.revokedAt) {
    throw new UnauthorizedError("Invalid or revoked API key");
  }

  // Fire-and-forget lastUsedAt update; failure should not block API request
  db.apiKey
    .update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date() },
    })
    .catch(() => {});

  return {
    organizationId: apiKey.organizationId,
    apiKeyId: apiKey.id,
  };
}
