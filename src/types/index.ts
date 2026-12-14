export type AIProvider = "gemini" | "openai" | "custom";

export interface AISettings {
  provider: AIProvider;
  apiKey: string;
  modelId: string;
  customBaseUrl: string;
  strictMode: boolean;
}

export interface BlocklistCategory {
  id: string;
  name: string;
  enabled: boolean;
  domains: string[];
}

export interface ExternalAdultListConfig {
  enabled: boolean;
  url: string;
  domains: string[];
  lastSyncedAt: number | null;
  lastError: string | null;
}

export interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
  createdAt: number;
}

export interface AIRulePayload {
  goalSummary: string;
  allowedDomains: string[];
  urlKeywords: string[];
  semanticTags: string[];
}

export interface AIRuleResult extends AIRulePayload {
  source: "ai" | "local_fallback";
}

export interface FocusSession {
  active: boolean;
  goal: string;
  durationMinutes: number;
  startedAt: number;
  endsAt: number;
  rules: AIRuleResult;
  promotedDomains: string[];
  blockedAttempts: number;
}

export interface FocusSessionLog {
  id: string;
  goal: string;
  goalSummary: string;
  startedAt: number;
  endedAt: number;
  durationMinutes: number;
  completed: boolean;
  blockedAttempts: number;
  promotedDomainsCount: number;
  source: "ai" | "local_fallback";
}

export interface StorageSchema {
  aiSettings: AISettings;
  blocklists: BlocklistCategory[];
  focusSession: FocusSession | null;
  sessionLogs: FocusSessionLog[];
}

export type RuntimeMessage =
  | { type: "START_FOCUS"; goal: string; durationMinutes: number }
  | { type: "STOP_FOCUS" }
  | { type: "SYNC_BLOCKLISTS" }
  | { type: "SYNC_EXTERNAL_ADULT_LIST"; url?: string }
  | { type: "GET_SESSION_STATE" }
  | { type: "CHECK_URL_STATUS"; url: string; hostname: string }
  | { type: "PROMOTE_DOMAIN"; hostname: string; matchedTags: string[] }
  | { type: "BLOCK_OFF_GOAL"; url: string; hostname: string };

export interface UrlStatusResponse {
  sessionActive: boolean;
  isApproved: boolean;
  semanticTags: string[];
  strictMode: boolean;
}

export const DNR_RANGES = {
  ADULT_MIN: 1,
  ADULT_MAX: 999,
  BLOCKLIST_MIN: 1000,
  BLOCKLIST_MAX: 9999,
  SESSION_MIN: 10000,
  SESSION_MAX: 19999,
  EXTERNAL_ADULT_MIN: 20000,
  EXTERNAL_ADULT_MAX: 29999,
} as const;

export const PERMANENT_ALLOW_DOMAINS = ["youtube.com", "google.com"] as const;
