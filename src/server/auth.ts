import { createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import type { Result } from "../domain/model";

export interface Env {
  DB: D1Database;
  FRONTEND: Fetcher;
  MEDIA: R2Bucket;
  APP_ENV: string;
  ALLOWED_ORIGINS: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  LEARNER_EMAIL: string;
  JEV_MODEL: string;
  TYPESAFE_API_KEY?: string;
}
const learnerIdSchema = z.email().brand<"LearnerId">();
export type Learner =
  | { kind: "local"; id: "local-learner" }
  | { kind: "access"; id: z.infer<typeof learnerIdSchema> };
const jwks = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

export async function authenticate(
  request: Request,
  env: Env,
): Promise<Result<Learner, "unauthorized" | "server-not-configured">> {
  if (
    env.APP_ENV === "local" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(new URL(request.url).hostname)
  )
    return { ok: true, value: { kind: "local", id: "local-learner" } };
  if (
    env.APP_ENV !== "production" ||
    !env.ACCESS_TEAM_DOMAIN ||
    !env.ACCESS_AUD ||
    !env.LEARNER_EMAIL
  )
    return { ok: false, error: "server-not-configured" };
  const domain = z
    .string()
    .regex(/^[a-z0-9-]+\.cloudflareaccess\.com$/)
    .safeParse(env.ACCESS_TEAM_DOMAIN);
  if (!domain.success) return { ok: false, error: "server-not-configured" };
  const token =
    request.headers.get("Cf-Access-Jwt-Assertion") ??
    bearerToken(request) ??
    accessCookie(request);
  if (!token) return { ok: false, error: "unauthorized" };
  try {
    const issuer = `https://${domain.data}`;
    let keySet = jwks.get(issuer);
    if (!keySet) {
      keySet = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
      jwks.set(issuer, keySet);
    }
    const result = await jwtVerify(token, keySet, {
      issuer,
      audience: env.ACCESS_AUD,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "iat", "sub"],
    });
    const identity = learnerIdSchema.safeParse(result.payload.email);
    if (
      !identity.success ||
      identity.data.toLowerCase() !== env.LEARNER_EMAIL.toLowerCase()
    )
      return { ok: false, error: "unauthorized" };
    return { ok: true, value: { kind: "access", id: identity.data } };
  } catch {
    return { ok: false, error: "unauthorized" };
  }
}
function bearerToken(request: Request): string | null {
  const header = request.headers.get("Authorization");
  return header?.startsWith("Bearer ") ? header.slice(7) : null;
}
function accessCookie(request: Request): string | null {
  const cookies = request.headers.get("Cookie")?.split(";") ?? [];
  for (const cookie of cookies) {
    const trimmed = cookie.trim();
    if (trimmed.startsWith("CF_Authorization="))
      return trimmed.slice("CF_Authorization=".length);
  }
  return null;
}
export function allowedOrigins(env: Env): string[] {
  return env.ALLOWED_ORIGINS.split(",").map(trim).filter(nonempty);
}
function trim(value: string): string {
  return value.trim();
}
function nonempty(value: string): boolean {
  return value.length > 0;
}
