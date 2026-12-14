import { sanitizeDomain } from "./aiRuleGenerator";

const MAX_EXTERNAL_DOMAINS = 15000;
const FETCH_TIMEOUT_MS = 15000;
const IGNORED_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "local",
  "broadcasthost",
  "ip6-localhost",
  "ip6-loopback",
  "ip6-allnodes",
  "ip6-allrouters",
  "0.0.0.0",
]);

function isIpAddress(value: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(value) || value.includes(":");
}

/**
 * Parses hosts files (`0.0.0.0 example.com`), AdBlock lists (`||example.com^`),
 * or plain domain-per-line lists into deduplicated bare hostnames.
 */
export function parseExternalBlocklistText(rawText: string): string[] {
  const domains = new Set<string>();
  let start = 0;
  const len = rawText.length;

  while (start < len && domains.size < MAX_EXTERNAL_DOMAINS) {
    let end = rawText.indexOf("\n", start);
    if (end === -1) end = len;

    const rawLine = rawText.slice(start, end);
    start = end + 1;

    const hashIdx = rawLine.indexOf("#");
    const bangIdx = rawLine.indexOf("!");
    let cutIdx = rawLine.length;
    if (hashIdx !== -1 && hashIdx < cutIdx) cutIdx = hashIdx;
    if (bangIdx !== -1 && bangIdx < cutIdx) cutIdx = bangIdx;

    const line = rawLine.slice(0, cutIdx).trim();
    if (!line) continue;

    // Handle AdBlock format: ||domain.com^
    if (line.startsWith("||")) {
      const candidate = line.slice(2).split("^")[0].split("/")[0].trim();
      const clean = sanitizeDomain(candidate);
      if (clean && !IGNORED_HOSTS.has(clean) && !isIpAddress(clean)) {
        domains.add(clean);
      }
      continue;
    }

    // Handle hosts format ("0.0.0.0 domain.com") or plain ("domain.com")
    const parts = line.split(/\s+/);
    const candidate =
      parts.length >= 2 && isIpAddress(parts[0]) ? parts[1] : parts[0];

    if (!candidate) continue;
    const clean = sanitizeDomain(candidate);
    if (clean && !IGNORED_HOSTS.has(clean) && !isIpAddress(clean)) {
      domains.add(clean);
    }
  }

  return Array.from(domains);
}

export async function fetchExternalBlocklist(url: string): Promise<string[]> {
  const trimmed = url.trim();
  if (!/^https:\/\//i.test(trimmed)) {
    throw new Error("External blocklist URL must use HTTPS.");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(trimmed, {
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Request timed out after 15s. Try another list URL.");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    throw new Error(
      `Failed to fetch list (${response.status} ${response.statusText})`
    );
  }

  const text = await response.text();
  const domains = parseExternalBlocklistText(text);
  if (domains.length === 0) {
    throw new Error("No valid domains were found in the fetched list.");
  }
  return domains;
}
