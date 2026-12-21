// Turns anything that was thrown into one useful, safe log line.
//
// Why: console.error(error) prints some errors as nothing useful. The Neon
// driver, for example, rejects with a WebSocket ErrorEvent whose message and
// underlying error are prototype getters, so Node prints a bare
// "ErrorEvent { type: 'error' }". describeError() reads those fields, plus an
// Error's name, message, code and cause chain.
//
// Safety: the result is redacted before it is returned. Values of the
// secret environment variables, credentials in URLs (postgres://user:pass@),
// bearer tokens, Vercel Blob tokens, token-like query parameters and IP
// addresses are replaced, so a log line never carries a secret, a
// connection string or a raw IP. Use it in every console.error:
//
//   console.error("[area] What failed.", describeError(error));

const SECRET_ENV_VARS = [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "AUTH_SECRET",
  "AUTH_GITHUB_SECRET",
  "BLOB_READ_WRITE_TOKEN",
  "CRON_SECRET",
  "RESEND_API_KEY",
] as const;

const MAX_LENGTH = 1000;
const MAX_DEPTH = 3;

const REDACTIONS: [RegExp, string][] = [
  // Credentials in any URL: scheme://user:password@host → scheme://[redacted]@host
  [/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, "$1[redacted]@"],
  // Authorization header values.
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/g, "$1 [redacted]"],
  // Vercel Blob read-write tokens, Neon passwords, Resend keys.
  [/\bvercel_blob_rw_[A-Za-z0-9_]+/g, "[redacted-token]"],
  [/\bnpg_[A-Za-z0-9]+/g, "[redacted-token]"],
  [/\bre_[A-Za-z0-9]{16,}/g, "[redacted-token]"],
  // Token-like query parameters (signed URLs, client tokens).
  [/([?&](?:token|sig|signature|key|secret|password|access_token|clientToken)=)[^&\s"']+/gi, "$1[redacted]"],
  // IPv4 addresses (a port after one stays, which is harmless).
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[ip]"],
  // IPv6 addresses, full eight-group form (compressed forms below).
  [/\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b/gi, "[ip]"],
];

// Compressed IPv6 ("::1", "fe80::1", "2001:db8::"). Applied separately so a
// bare "::" (as in "Foo::bar") is left alone.
const COMPRESSED_IPV6 = /(?:\b[0-9a-f]{1,4}(?::[0-9a-f]{1,4})*)?::(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4})*\b)?/gi;

/** Removes secrets, credentials and IP addresses from a string. */
export function redact(text: string, env: Partial<Record<string, string>> = process.env): string {
  let out = text;
  // Exact values first, so a secret is caught even if no pattern matches it.
  // Very short values are skipped: replacing "1" everywhere would wreck the line.
  for (const name of SECRET_ENV_VARS) {
    const value = env[name];
    if (value && value.length >= 8) out = out.split(value).join(`[${name}]`);
  }
  for (const [pattern, replacement] of REDACTIONS) out = out.replace(pattern, replacement);
  out = out.replace(COMPRESSED_IPV6, (match) => (match === "::" ? match : "[ip]"));
  return out;
}

function readProp(value: object, key: string): unknown {
  try {
    return (value as Record<string, unknown>)[key];
  } catch {
    return undefined; // a throwing getter must not break logging
  }
}

function describe(value: unknown, depth: number): string {
  if (value === null || value === undefined) return String(value);
  if (typeof value === "string") return value;
  if (typeof value !== "object") return String(value);
  if (depth > MAX_DEPTH) return "[…]";

  // An Event (e.g. the WebSocket ErrorEvent from the Neon driver). Its
  // `error` and `message` are getters, so console.error doesn't show them.
  const type = readProp(value, "type");
  if (!(value instanceof Error) && typeof type === "string" && ("error" in value || "message" in value || "target" in value)) {
    const inner = readProp(value, "error");
    const message = readProp(value, "message");
    const name = value.constructor?.name || "Event";
    if (inner !== undefined && inner !== null) return `${name}(${type}): ${describe(inner, depth + 1)}`;
    if (typeof message === "string" && message) return `${name}(${type}): ${message}`;
    return `${name}(${type}) with no further detail`;
  }

  if (value instanceof Error) {
    let line = `${value.name}: ${value.message}`;
    const code = readProp(value, "code");
    if (typeof code === "string" || typeof code === "number") line += ` [code ${code}]`;
    if (value instanceof AggregateError && value.errors.length > 0) {
      line += ` (errors: ${value.errors.slice(0, 3).map((e) => describe(e, depth + 1)).join("; ")})`;
    }
    const cause = readProp(value, "cause");
    if (cause !== undefined) line += ` (cause: ${describe(cause, depth + 1)})`;
    return line;
  }

  try {
    return JSON.stringify(value) ?? Object.prototype.toString.call(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}

/** One redacted line describing any thrown value. Never throws. */
export function describeError(value: unknown): string {
  let text: string;
  try {
    text = describe(value, 0);
  } catch {
    text = "[unprintable error]";
  }
  const safe = redact(text);
  return safe.length > MAX_LENGTH ? `${safe.slice(0, MAX_LENGTH)}…` : safe;
}
