import type {
  AIProvider,
  AISettings,
  BlocklistCategory,
  ExternalAdultListConfig,
  FocusSession,
  FocusSessionLog,
  TodoItem,
} from "../types";

export const EXTERNAL_ADULT_PRESETS = [
  {
    label: "StevenBlack Porn Hosts",
    url: "https://raw.githubusercontent.com/StevenBlack/hosts/master/alternates/porn-only/hosts",
  },
  {
    label: "OISD NSFW Small",
    url: "https://small.oisd.nl/nsfw",
  },
] as const;

export const DEFAULT_EXTERNAL_ADULT_CONFIG: ExternalAdultListConfig = {
  enabled: false,
  url: EXTERNAL_ADULT_PRESETS[0].url,
  domains: [],
  lastSyncedAt: null,
  lastError: null,
};

export const DEFAULT_MODELS: Record<AIProvider, string> = {
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  custom: "gpt-4o-mini",
};

export const DEFAULT_AI_SETTINGS: AISettings = {
  provider: "gemini",
  apiKey: "",
  modelId: DEFAULT_MODELS.gemini,
  customBaseUrl: "https://api.openai.com/v1",
  strictMode: true,
};

export const DEFAULT_BLOCKLISTS: BlocklistCategory[] = [
  {
    id: "social-media",
    name: "Social Media",
    enabled: true,
    domains: [
      "facebook.com",
      "instagram.com",
      "twitter.com",
      "x.com",
      "tiktok.com",
      "reddit.com",
      "snapchat.com",
      "threads.net",
    ],
  },
  {
    id: "gaming",
    name: "Gaming",
    enabled: true,
    domains: [
      "twitch.tv",
      "steampowered.com",
      "store.steampowered.com",
      "epicgames.com",
      "roblox.com",
      "chess.com",
      "itch.io",
    ],
  },
  {
    id: "entertainment",
    name: "Entertainment & Streaming",
    enabled: false,
    domains: [
      "netflix.com",
      "hulu.com",
      "disneyplus.com",
      "primevideo.com",
      "9gag.com",
      "imgur.com",
    ],
  },
];

export async function getAISettings(): Promise<AISettings> {
  const res = await chrome.storage.local.get("aiSettings");
  return {
    ...DEFAULT_AI_SETTINGS,
    ...(res.aiSettings as Partial<AISettings> | undefined),
  };
}

export async function saveAISettings(settings: AISettings): Promise<void> {
  await chrome.storage.local.set({ aiSettings: settings });
}

export async function getBlocklists(): Promise<BlocklistCategory[]> {
  const res = await chrome.storage.local.get("blocklists");
  if (!Array.isArray(res.blocklists)) {
    await chrome.storage.local.set({ blocklists: DEFAULT_BLOCKLISTS });
    return DEFAULT_BLOCKLISTS;
  }
  return res.blocklists as BlocklistCategory[];
}

export async function saveBlocklists(
  blocklists: BlocklistCategory[]
): Promise<void> {
  await chrome.storage.local.set({ blocklists });
}

export async function getFocusSession(): Promise<FocusSession | null> {
  const res = await chrome.storage.local.get("focusSession");
  return (res.focusSession as FocusSession | null | undefined) ?? null;
}

export async function saveFocusSession(
  session: FocusSession | null
): Promise<void> {
  await chrome.storage.local.set({ focusSession: session });
}

export async function getSessionLogs(): Promise<FocusSessionLog[]> {
  const res = await chrome.storage.local.get("sessionLogs");
  return Array.isArray(res.sessionLogs)
    ? (res.sessionLogs as FocusSessionLog[])
    : [];
}

export async function appendSessionLog(log: FocusSessionLog): Promise<void> {
  const logs = await getSessionLogs();
  const updated = [log, ...logs].slice(0, 100);
  await chrome.storage.local.set({ sessionLogs: updated });
}

export async function clearSessionLogs(): Promise<void> {
  await chrome.storage.local.set({ sessionLogs: [] });
}

export async function getExternalAdultList(): Promise<ExternalAdultListConfig> {
  const res = await chrome.storage.local.get("externalAdultList");
  return {
    ...DEFAULT_EXTERNAL_ADULT_CONFIG,
    ...(res.externalAdultList as Partial<ExternalAdultListConfig> | undefined),
  };
}

export async function saveExternalAdultList(
  config: ExternalAdultListConfig
): Promise<void> {
  await chrome.storage.local.set({ externalAdultList: config });
}

export type ThemeMode = "light" | "dark";

export async function getThemeMode(): Promise<ThemeMode> {
  const res = await chrome.storage.local.get("themeMode");
  return res.themeMode === "dark" ? "dark" : "light";
}

export async function saveThemeMode(mode: ThemeMode): Promise<void> {
  await chrome.storage.local.set({ themeMode: mode });
}

export async function getTodos(): Promise<TodoItem[]> {
  const res = await chrome.storage.local.get("todos");
  return Array.isArray(res.todos) ? (res.todos as TodoItem[]) : [];
}

export async function saveTodos(todos: TodoItem[]): Promise<void> {
  await chrome.storage.local.set({ todos });
}
