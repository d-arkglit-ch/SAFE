import type { RuntimeMessage, UrlStatusResponse } from "../types";

function collectPageText(): string {
  const parts: string[] = [];

  if (document.title) {
    parts.push(document.title);
  }

  const metaDescription = document
    .querySelector('meta[name="description"]')
    ?.getAttribute("content");
  if (metaDescription) parts.push(metaDescription);

  const metaKeywords = document
    .querySelector('meta[name="keywords"]')
    ?.getAttribute("content");
  if (metaKeywords) parts.push(metaKeywords);

  const headings = document.querySelectorAll("h1, h2, h3");
  headings.forEach((el) => {
    const text = el.textContent?.trim();
    if (text) parts.push(text);
  });

  const bodyText = document.body?.innerText?.slice(0, 3000) ?? "";
  if (bodyText) parts.push(bodyText);

  return parts.join(" ").toLowerCase();
}

function findMatchingTags(pageText: string, semanticTags: string[]): string[] {
  const matched: string[] = [];
  for (const tag of semanticTags) {
    const clean = tag.trim().toLowerCase();
    if (clean.length < 2) continue;
    if (pageText.includes(clean)) {
      matched.push(clean);
    }
  }
  return matched;
}

async function runTagCheck(): Promise<void> {
  if (window.self !== window.top) return;
  if (!/^https?:$/i.test(window.location.protocol)) return;

  const checkMsg: RuntimeMessage = {
    type: "CHECK_URL_STATUS",
    url: window.location.href,
    hostname: window.location.hostname,
  };

  let status: UrlStatusResponse | undefined;
  try {
    status = (await chrome.runtime.sendMessage(checkMsg)) as
      | UrlStatusResponse
      | undefined;
  } catch {
    return;
  }

  if (!status || !status.sessionActive || status.isApproved) {
    return;
  }

  const pageText = collectPageText();
  const matchedTags = findMatchingTags(pageText, status.semanticTags);

  if (matchedTags.length >= 2) {
    const promoteMsg: RuntimeMessage = {
      type: "PROMOTE_DOMAIN",
      hostname: window.location.hostname,
      matchedTags,
    };
    await chrome.runtime.sendMessage(promoteMsg).catch(() => undefined);
  } else {
    const blockMsg: RuntimeMessage = {
      type: "BLOCK_OFF_GOAL",
      url: window.location.href,
      hostname: window.location.hostname,
    };
    const res = (await chrome.runtime
      .sendMessage(blockMsg)
      .catch(() => undefined)) as { redirectUrl?: string } | undefined;
    if (res?.redirectUrl) {
      window.location.replace(res.redirectUrl);
    }
  }
}

void runTagCheck();
