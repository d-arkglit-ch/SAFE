import { generateFocusRules, sanitizeDomain } from "../services/aiRuleGenerator";
import { fetchExternalBlocklist } from "../services/externalBlocklist";
import {
  appendSessionLog,
  getAISettings,
  getBlocklists,
  getExternalAdultList,
  getFocusSession,
  saveExternalAdultList,
  saveFocusSession,
} from "../services/storage";
import {
  DNR_RANGES,
  PERMANENT_ALLOW_DOMAINS,
  type FocusSession,
  type RuntimeMessage,
  type UrlStatusResponse,
} from "../types";

const FOCUS_ALARM_NAME = "focus_session_end";
const EXTERNAL_LIST_ALARM_NAME = "external_adult_list_refresh";
const EXTERNAL_CHUNK_SIZE = 2500;

// Serialize all DNR updates so concurrent triggers (e.g. onInstalled + storage.onChanged)
// never race on rule IDs.
let dnrQueue: Promise<void> = Promise.resolve();
function enqueueDNR(task: () => Promise<void>): Promise<void> {
  const next = dnrQueue.then(task, task);
  dnrQueue = next.catch(() => undefined);
  return next;
}

function domainMatchesList(hostname: string, domains: readonly string[]): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  return domains.some((d) => {
    const clean = d.toLowerCase().replace(/^www\./, "");
    return host === clean || host.endsWith(`.${clean}`);
  });
}

export function syncBlocklistsToDNR(): Promise<void> {
  return enqueueDNR(async () => {
    const blocklists = await getBlocklists();
    const existing = await chrome.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existing
      .map((r) => r.id)
      .filter(
        (id) => id >= DNR_RANGES.BLOCKLIST_MIN && id <= DNR_RANGES.BLOCKLIST_MAX
      );

    const addRules: chrome.declarativeNetRequest.Rule[] = [];
    let nextId: number = DNR_RANGES.BLOCKLIST_MIN;

    for (const category of blocklists) {
      if (!category.enabled) continue;
      const domains = Array.from(
        new Set(
          category.domains
            .map(sanitizeDomain)
            .filter((d): d is string => d !== null)
        )
      );
      if (domains.length === 0) continue;
      if (nextId + 1 > DNR_RANGES.BLOCKLIST_MAX) break;

      addRules.push({
        id: nextId++,
        priority: 10,
        action: {
          type: chrome.declarativeNetRequest.RuleActionType.REDIRECT,
          redirect: {
            extensionPath: `/blocked.html?reason=blocklist&category=${encodeURIComponent(
              category.name
            )}`,
          },
        },
        condition: {
          requestDomains: domains,
          resourceTypes: [chrome.declarativeNetRequest.ResourceType.MAIN_FRAME],
        },
      });

      addRules.push({
        id: nextId++,
        priority: 10,
        action: {
          type: chrome.declarativeNetRequest.RuleActionType.BLOCK,
        },
        condition: {
          requestDomains: domains,
          resourceTypes: [
            chrome.declarativeNetRequest.ResourceType.SUB_FRAME,
            chrome.declarativeNetRequest.ResourceType.XMLHTTPREQUEST,
            chrome.declarativeNetRequest.ResourceType.MEDIA,
          ],
        },
      });
    }

    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds,
      addRules,
    });
  });
}

export function syncExternalAdultListToDNR(): Promise<void> {
  return enqueueDNR(async () => {
    const config = await getExternalAdultList();
    const existing = await chrome.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existing
      .map((r) => r.id)
      .filter(
        (id) =>
          id >= DNR_RANGES.EXTERNAL_ADULT_MIN &&
          id <= DNR_RANGES.EXTERNAL_ADULT_MAX
      );

    const addRules: chrome.declarativeNetRequest.Rule[] = [];
    let nextId: number = DNR_RANGES.EXTERNAL_ADULT_MIN;

    if (config.enabled && config.domains.length > 0) {
      for (
        let i = 0;
        i < config.domains.length;
        i += EXTERNAL_CHUNK_SIZE
      ) {
        if (nextId > DNR_RANGES.EXTERNAL_ADULT_MAX) break;
        const chunk = config.domains.slice(i, i + EXTERNAL_CHUNK_SIZE);

        addRules.push({
          id: nextId++,
          priority: 10,
          action: {
            type: chrome.declarativeNetRequest.RuleActionType.REDIRECT,
            redirect: {
              extensionPath: "/blocked.html?reason=adult",
            },
          },
          condition: {
            requestDomains: chunk,
            resourceTypes: [
              chrome.declarativeNetRequest.ResourceType.MAIN_FRAME,
            ],
          },
        });
      }
    }

    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds,
      addRules,
    });
  });
}

async function refreshExternalAdultList(overrideUrl?: string): Promise<{
  ok: boolean;
  count: number;
  error?: string;
}> {
  const current = await getExternalAdultList();
  const targetUrl = (overrideUrl ?? current.url).trim();
  try {
    const domains = await fetchExternalBlocklist(targetUrl);
    await saveExternalAdultList({
      ...current,
      enabled: true,
      url: targetUrl,
      domains,
      lastSyncedAt: Date.now(),
      lastError: null,
    });
    await chrome.alarms.create(EXTERNAL_LIST_ALARM_NAME, {
      periodInMinutes: 60 * 24,
    });
    // Note: saveExternalAdultList triggers chrome.storage.onChanged -> syncExternalAdultListToDNR()
    return { ok: true, count: domains.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await saveExternalAdultList({
      ...current,
      url: targetUrl,
      lastError: message,
    });
    return { ok: false, count: current.domains.length, error: message };
  }
}

function clearSessionRules(): Promise<void> {
  return enqueueDNR(async () => {
    const existing = await chrome.declarativeNetRequest.getSessionRules();
    if (existing.length === 0) return;
    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: existing.map((r) => r.id),
    });
  });
}

function applySessionRules(session: FocusSession): Promise<void> {
  return enqueueDNR(async () => {
    const existing = await chrome.declarativeNetRequest.getSessionRules();
    const removeRuleIds = existing.map((r) => r.id);

    const allowDomains = Array.from(
      new Set([
        ...PERMANENT_ALLOW_DOMAINS,
        ...session.rules.allowedDomains,
        ...session.promotedDomains,
      ])
    ).filter(Boolean);

    const addRules: chrome.declarativeNetRequest.Rule[] = [];
    let nextId: number = DNR_RANGES.SESSION_MIN;

    if (allowDomains.length > 0) {
      addRules.push({
        id: nextId++,
        priority: 5,
        action: {
          type: chrome.declarativeNetRequest.RuleActionType.ALLOW,
        },
        condition: {
          requestDomains: allowDomains,
          resourceTypes: [
            chrome.declarativeNetRequest.ResourceType.MAIN_FRAME,
            chrome.declarativeNetRequest.ResourceType.SUB_FRAME,
          ],
        },
      });
    }

    for (const kw of session.rules.urlKeywords) {
      if (nextId > DNR_RANGES.SESSION_MAX) break;
      const cleanKw = kw
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, "");
      if (cleanKw.length < 2) continue;

      addRules.push({
        id: nextId++,
        priority: 5,
        action: {
          type: chrome.declarativeNetRequest.RuleActionType.ALLOW,
        },
        condition: {
          urlFilter: `*${cleanKw}*`,
          resourceTypes: [chrome.declarativeNetRequest.ResourceType.MAIN_FRAME],
        },
      });
    }

    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds,
      addRules,
    });
  });
}

async function finalizeSession(completed: boolean): Promise<void> {
  const session = await getFocusSession();
  await chrome.alarms.clear(FOCUS_ALARM_NAME);
  await clearSessionRules();

  if (session) {
    await appendSessionLog({
      id: `log-${session.startedAt}`,
      goal: session.goal,
      goalSummary: session.rules.goalSummary,
      startedAt: session.startedAt,
      endedAt: Date.now(),
      durationMinutes: session.durationMinutes,
      completed,
      blockedAttempts: session.blockedAttempts,
      promotedDomainsCount: session.promotedDomains.length,
      source: session.rules.source,
    });
  }

  await saveFocusSession(null);
}

async function restoreStateOnBoot(): Promise<void> {
  await syncBlocklistsToDNR();
  await syncExternalAdultListToDNR();

  const extConfig = await getExternalAdultList();
  if (extConfig.enabled) {
    await chrome.alarms.create(EXTERNAL_LIST_ALARM_NAME, {
      periodInMinutes: 60 * 24,
    });
  }

  const session = await getFocusSession();
  if (!session || !session.active) {
    await clearSessionRules();
    return;
  }

  if (session.endsAt <= Date.now()) {
    await finalizeSession(true);
    return;
  }

  await applySessionRules(session);
  await chrome.alarms.create(FOCUS_ALARM_NAME, { when: session.endsAt });
}

chrome.runtime.onInstalled.addListener(() => {
  void restoreStateOnBoot();
});

chrome.runtime.onStartup.addListener(() => {
  void restoreStateOnBoot();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === FOCUS_ALARM_NAME) {
    void finalizeSession(true);
  } else if (alarm.name === EXTERNAL_LIST_ALARM_NAME) {
    void refreshExternalAdultList();
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (changes.blocklists) {
    void syncBlocklistsToDNR();
  }
  if (changes.externalAdultList) {
    void syncExternalAdultListToDNR();
  }
});

chrome.runtime.onMessage.addListener(
  (
    message: RuntimeMessage,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void
  ) => {
    if (sender.id !== chrome.runtime.id) {
      return false;
    }

    const isPrivilegedAction =
      message.type === "START_FOCUS" ||
      message.type === "STOP_FOCUS" ||
      message.type === "SYNC_BLOCKLISTS" ||
      message.type === "SYNC_EXTERNAL_ADULT_LIST";

    // Reject privileged control messages if they ever originate from a content script tab
    if (isPrivilegedAction && sender.tab) {
      sendResponse({ ok: false, error: "Unauthorized sender." });
      return false;
    }

    void (async () => {
      try {
        switch (message.type) {
          case "START_FOCUS": {
            const rules = await generateFocusRules(message.goal);
            const startedAt = Date.now();
            const endsAt = startedAt + message.durationMinutes * 60_000;
            const session: FocusSession = {
              active: true,
              goal: message.goal.trim(),
              durationMinutes: message.durationMinutes,
              startedAt,
              endsAt,
              rules,
              promotedDomains: [],
              blockedAttempts: 0,
            };
            await saveFocusSession(session);
            await applySessionRules(session);
            await chrome.alarms.create(FOCUS_ALARM_NAME, { when: endsAt });
            sendResponse({ ok: true, session });
            break;
          }

          case "STOP_FOCUS": {
            await finalizeSession(false);
            sendResponse({ ok: true });
            break;
          }

          case "SYNC_BLOCKLISTS": {
            await syncBlocklistsToDNR();
            sendResponse({ ok: true });
            break;
          }

          case "SYNC_EXTERNAL_ADULT_LIST": {
            const result = await refreshExternalAdultList(message.url);
            sendResponse(result);
            break;
          }

          case "GET_SESSION_STATE": {
            const session = await getFocusSession();
            sendResponse({ session });
            break;
          }

          case "CHECK_URL_STATUS": {
            const session = await getFocusSession();
            if (!session || !session.active || session.endsAt <= Date.now()) {
              const res: UrlStatusResponse = {
                sessionActive: false,
                isApproved: true,
                semanticTags: [],
                strictMode: false,
              };
              sendResponse(res);
              break;
            }

            const settings = await getAISettings();
            const lowerUrl = message.url.toLowerCase();
            const approvedByDomain =
              domainMatchesList(message.hostname, PERMANENT_ALLOW_DOMAINS) ||
              domainMatchesList(message.hostname, session.rules.allowedDomains) ||
              domainMatchesList(message.hostname, session.promotedDomains);

            const approvedByKeyword = session.rules.urlKeywords.some((kw) =>
              lowerUrl.includes(kw.toLowerCase())
            );

            const res: UrlStatusResponse = {
              sessionActive: true,
              isApproved: approvedByDomain || approvedByKeyword,
              semanticTags: session.rules.semanticTags,
              strictMode: settings.strictMode,
            };
            sendResponse(res);
            break;
          }

          case "PROMOTE_DOMAIN": {
            const session = await getFocusSession();
            if (!session || !session.active) {
              sendResponse({ ok: false });
              break;
            }
            const cleanHost = sanitizeDomain(message.hostname);
            if (cleanHost && !session.promotedDomains.includes(cleanHost)) {
              session.promotedDomains.push(cleanHost);
              await saveFocusSession(session);
              await applySessionRules(session);
            }
            sendResponse({ ok: true });
            break;
          }

          case "BLOCK_OFF_GOAL": {
            const session = await getFocusSession();
            if (session && session.active) {
              session.blockedAttempts += 1;
              await saveFocusSession(session);
            }
            const targetUrl = chrome.runtime.getURL(
              `blocked.html?reason=off_goal&url=${encodeURIComponent(message.url)}`
            );
            if (sender.tab?.id !== undefined) {
              await chrome.tabs.update(sender.tab.id, { url: targetUrl });
            }
            sendResponse({ ok: true, redirectUrl: targetUrl });
            break;
          }
        }
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();

    return true;
  }
);
