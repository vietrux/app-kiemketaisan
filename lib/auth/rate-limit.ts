// Simple in-memory rate limiter for login attempts.
// Keyed by IP. Single-instance only (fine for self-hosted).

const WINDOW_MS = 15 * 60 * 1000 // 15 minutes
const MAX_ATTEMPTS = 6
const LOCKOUT_MS = 15 * 60 * 1000

type Entry = {
  attempts: number[] // timestamps of failed attempts within window
  lockedUntil: number
}

const store = new Map<string, Entry>()

function getEntry(ip: string): Entry {
  const e = store.get(ip)
  if (e) return e
  const fresh: Entry = { attempts: [], lockedUntil: 0 }
  store.set(ip, fresh)
  return fresh
}

function prune(entry: Entry) {
  const cutoff = Date.now() - WINDOW_MS
  entry.attempts = entry.attempts.filter((t) => t >= cutoff)
}

export function isLocked(ip: string): { locked: boolean; retryAfterMs: number } {
  const e = getEntry(ip)
  const now = Date.now()
  if (e.lockedUntil > now) {
    return { locked: true, retryAfterMs: e.lockedUntil - now }
  }
  return { locked: false, retryAfterMs: 0 }
}

export function recordFailure(ip: string): { locked: boolean; remaining: number } {
  const e = getEntry(ip)
  prune(e)
  e.attempts.push(Date.now())
  if (e.attempts.length >= MAX_ATTEMPTS) {
    e.lockedUntil = Date.now() + LOCKOUT_MS
    e.attempts = []
    return { locked: true, remaining: 0 }
  }
  return { locked: false, remaining: MAX_ATTEMPTS - e.attempts.length }
}

export function recordSuccess(ip: string) {
  store.delete(ip)
}
