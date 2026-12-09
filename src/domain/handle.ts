// Player handles: short, unique, URL-safe names used in /players/<handle>.
// Pure functions; the database enforces uniqueness (case-insensitive).

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 30;
export const HANDLE_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

/** Route segments and words that must never be a handle. */
export const RESERVED_HANDLES = new Set([
  "admin", "api", "app", "claim", "deleted", "duos", "groups", "guest", "help", "join",
  "login", "logout", "matches", "me", "new", "players", "rankings", "settings",
  "static", "support", "system",
]);

export type HandleProblem = "too_short" | "too_long" | "invalid_characters" | "reserved";

/** Turn any display name into a handle candidate: "Jörgen van Tol" -> "jorgen-van-tol". */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[æ]/g, "ae")
    .replace(/[ø]/g, "o")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, HANDLE_MAX)
    .replace(/-+$/g, "");
}

/** Normalize what a user typed in the handle field before validating it. */
export function normalizeHandle(input: string): string {
  return input.trim().toLowerCase();
}

export function validateHandle(handle: string): HandleProblem | null {
  if (handle.length < HANDLE_MIN) return "too_short";
  if (handle.length > HANDLE_MAX) return "too_long";
  if (!HANDLE_PATTERN.test(handle) || handle.includes("--")) return "invalid_characters";
  if (RESERVED_HANDLES.has(handle)) return "reserved";
  return null;
}

/**
 * Pick a free handle for a new player, based on their name (or email local
 * part as a fallback). `isTaken` is checked for each candidate in order:
 * base, base-2, base-3, ...
 */
export function* handleCandidates(name: string, fallback = "player"): Generator<string> {
  let base = slugify(name);
  if (base.length < HANDLE_MIN || RESERVED_HANDLES.has(base)) {
    const alt = slugify(fallback);
    base = alt.length >= HANDLE_MIN && !RESERVED_HANDLES.has(alt) ? alt : "player";
  }
  yield base;
  for (let n = 2; ; n++) {
    const suffix = `-${n}`;
    yield `${base.slice(0, HANDLE_MAX - suffix.length).replace(/-+$/g, "")}${suffix}`;
  }
}

export function pickHandle(name: string, isTaken: (handle: string) => boolean, fallback?: string): string {
  for (const candidate of handleCandidates(name, fallback)) {
    if (!isTaken(candidate)) return candidate;
  }
  /* c8 ignore next */
  throw new Error("unreachable");
}
