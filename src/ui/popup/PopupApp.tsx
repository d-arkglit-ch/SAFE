import { useEffect, useState } from "react";
import {
  Play,
  Square,
  Settings,
  Loader2,
  Lock,
  Sun,
  Moon,
  Timer,
} from "lucide-react";
import {
  getAISettings,
  getBlocklists,
  getFocusSession,
  getSessionLogs,
  getThemeMode,
  saveBlocklists,
  saveThemeMode,
  type ThemeMode,
} from "../../services/storage";
import type {
  AISettings,
  BlocklistCategory,
  FocusSession,
  FocusSessionLog,
  RuntimeMessage,
} from "../../types";

const DURATION_PRESETS = [15, 25, 45, 60];

function formatCountdown(endsAt: number, now: number): string {
  const diff = Math.max(0, Math.floor((endsAt - now) / 1000));
  const hrs = Math.floor(diff / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = diff % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(
      2,
      "0"
    )}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function PopupApp() {
  const [goal, setGoal] = useState("");
  const [duration, setDuration] = useState(25);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<FocusSession | null>(null);
  const [blocklists, setBlocklists] = useState<BlocklistCategory[]>([]);
  const [aiSettings, setAiSettings] = useState<AISettings | null>(null);
  const [logs, setLogs] = useState<FocusSessionLog[]>([]);
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    void Promise.all([
      getFocusSession(),
      getBlocklists(),
      getAISettings(),
      getSessionLogs(),
      getThemeMode(),
    ]).then(([s, b, a, l, t]) => {
      setSession(s);
      setBlocklists(b);
      setAiSettings(a);
      setLogs(l);
      setTheme(t);
      document.documentElement.setAttribute("data-theme", t);
    });

    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area !== "local") return;
      if (changes.focusSession) {
        setSession(
          (changes.focusSession.newValue as FocusSession | null) ?? null
        );
      }
      if (changes.blocklists) {
        setBlocklists(
          (changes.blocklists.newValue as BlocklistCategory[]) ?? []
        );
      }
      if (changes.aiSettings) {
        setAiSettings((changes.aiSettings.newValue as AISettings) ?? null);
      }
      if (changes.sessionLogs) {
        setLogs((changes.sessionLogs.newValue as FocusSessionLog[]) ?? []);
      }
      if (changes.themeMode) {
        const nextTheme =
          changes.themeMode.newValue === "dark" ? "dark" : "light";
        setTheme(nextTheme);
        document.documentElement.setAttribute("data-theme", nextTheme);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  useEffect(() => {
    if (!session?.active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [session?.active]);

  const toggleTheme = async () => {
    const next: ThemeMode = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    await saveThemeMode(next);
  };

  const handleStartFocus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goal.trim() || duration < 1) return;
    setLoading(true);
    setError(null);
    try {
      const msg: RuntimeMessage = {
        type: "START_FOCUS",
        goal: goal.trim(),
        durationMinutes: duration,
      };
      const res = (await chrome.runtime.sendMessage(msg)) as {
        ok: boolean;
        session?: FocusSession;
        error?: string;
      };
      if (!res?.ok) {
        setError(res?.error || "Failed to start focus session.");
      } else if (res.session) {
        setSession(res.session);
        setGoal("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleStopFocus = async () => {
    setLoading(true);
    try {
      await chrome.runtime.sendMessage({
        type: "STOP_FOCUS",
      } satisfies RuntimeMessage);
      setSession(null);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleBlocklist = async (id: string) => {
    if (session?.active && aiSettings?.strictMode) return;
    const updated = blocklists.map((b) =>
      b.id === id ? { ...b, enabled: !b.enabled } : b
    );
    setBlocklists(updated);
    await saveBlocklists(updated);
  };

  const isSessionActive = Boolean(session?.active && session.endsAt > now);
  const strictLocked = Boolean(isSessionActive && aiSettings?.strictMode);
  const isDark = theme === "dark";

  const totalXp = logs.reduce(
    (acc, l) => acc + l.durationMinutes * 10 + (l.completed ? 25 : 0),
    0
  );
  const level = Math.floor(totalXp / 250) + 1;

  const totalMs = session ? Math.max(1, session.endsAt - session.startedAt) : 1;
  const remainingMs = session ? Math.max(0, session.endsAt - now) : 0;
  const progress = isSessionActive ? remainingMs / totalMs : 0;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  const glassCard = isDark
    ? "bg-black/40 border-yellow-400/20 text-[#f5f5f0] shadow-lg shadow-black/40"
    : "bg-white/35 border-white/55 text-[#111111] shadow-lg shadow-black/10";

  const glassInner = isDark
    ? "bg-black/30 border-white/10"
    : "bg-white/30 border-white/50";

  return (
    <div
      className="min-h-[480px] bg-cover bg-center bg-no-repeat relative p-4"
      style={{ backgroundImage: "url('/images/calm-bg.jpg')" }}
    >
      {/* Subtle atmospheric overlay */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          isDark ? "bg-black/50" : "bg-[#f3f3ef]/10"
        }`}
      />

      <div className="relative z-10 space-y-3.5">
        {/* Header */}
        <header
          className={`rounded-2xl px-3 py-2.5 backdrop-blur-2xl border flex items-center justify-between ${glassCard}`}
        >
          <div className="flex items-center gap-2.5">
            <img
              src="/icons/icon128.png"
              alt="SAFE Logo"
              className="w-8 h-8 rounded-xl object-contain"
            />
            <div>
              <h1 className="font-editorial text-lg font-semibold leading-tight">
                SAFE
              </h1>
              <p
                className={`text-[11px] ${
                  isDark ? "text-neutral-300" : "text-neutral-700"
                }`}
              >
                {aiSettings?.apiKey
                  ? `${aiSettings.provider.toUpperCase()} · Lv.${level}`
                  : `Local · Lv.${level}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                void chrome.tabs.create({
                  url: chrome.runtime.getURL("pomodoro.html"),
                })
              }
              className={`p-2 rounded-xl backdrop-blur-md border hover:opacity-80 transition ${glassInner}`}
              title="Open Pomodoro & To-Do Studio"
            >
              <Timer className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void toggleTheme()}
              className={`p-2 rounded-xl backdrop-blur-md border hover:opacity-80 transition ${glassInner}`}
              title={
                isDark
                  ? "Switch to Light (Off-White & Black)"
                  : "Switch to Dark (Black & Yellow)"
              }
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-yellow-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => chrome.runtime.openOptionsPage()}
              className={`p-2 rounded-xl backdrop-blur-md border hover:opacity-80 transition ${glassInner}`}
              title="Open Dashboard & Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Active Circular Timer OR Start Form */}
        {isSessionActive && session ? (
          <section
            className={`rounded-2xl p-4 space-y-3 backdrop-blur-2xl border ${glassCard}`}
          >
            <div className="flex items-center justify-between text-[11px] font-medium">
              <span
                className={`px-2.5 py-0.5 rounded-full backdrop-blur-md border ${glassInner}`}
              >
                {session.rules.source === "ai"
                  ? "AI Focus Cycle"
                  : "Focus Cycle"}
              </span>
              <span>+{session.durationMinutes * 10 + 25} XP</span>
            </div>

            <div className="flex flex-col items-center justify-center py-1">
              <div className="relative w-32 h-32 flex items-center justify-center">
                <svg className="w-32 h-32 -rotate-90" viewBox="0 0 128 128">
                  <circle
                    cx="64"
                    cy="64"
                    r={radius}
                    fill="none"
                    stroke={
                      isDark ? "rgba(255,255,255,0.16)" : "rgba(17,17,17,0.14)"
                    }
                    strokeWidth="8"
                  />
                  <circle
                    cx="64"
                    cy="64"
                    r={radius}
                    fill="none"
                    stroke={isDark ? "#facc15" : "#111111"}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className="transition-all duration-700 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono text-2xl font-bold tracking-tight tabular-nums">
                    {formatCountdown(session.endsAt, now)}
                  </span>
                  <span
                    className={`text-[10px] uppercase tracking-widest mt-0.5 ${
                      isDark ? "text-neutral-300" : "text-neutral-700"
                    }`}
                  >
                    Remaining
                  </span>
                </div>
              </div>
            </div>

            <p
              className={`text-xs text-center leading-relaxed px-2 ${
                isDark ? "text-neutral-200" : "text-neutral-800"
              }`}
            >
              {session.rules.goalSummary}
            </p>

            <div className="flex flex-wrap justify-center gap-1.5 max-h-20 overflow-y-auto">
              {session.rules.semanticTags.slice(0, 8).map((tag) => (
                <span
                  key={tag}
                  className={`px-2.5 py-0.5 text-[10px] font-medium rounded-full backdrop-blur-md border ${glassInner}`}
                >
                  {tag}
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={handleStopFocus}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 text-xs font-semibold transition disabled:opacity-50"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              End Focus Cycle
            </button>
          </section>
        ) : (
          <form
            onSubmit={handleStartFocus}
            className={`rounded-2xl p-4 space-y-3 backdrop-blur-2xl border ${glassCard}`}
          >
            <div>
              <label className="block font-editorial text-sm font-medium mb-1.5">
                Focus Mission
              </label>
              <textarea
                rows={2}
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="e.g., Build React TypeScript dashboard and read MDN docs"
                className={`w-full rounded-xl px-3 py-2 text-xs backdrop-blur-md border focus:outline-none resize-none ${glassInner} ${
                  isDark
                    ? "placeholder-neutral-400 focus:border-yellow-400"
                    : "placeholder-neutral-600 focus:border-[#111111]"
                }`}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium">Duration</span>
                <span
                  className={`text-[11px] ${
                    isDark ? "text-neutral-300" : "text-neutral-700"
                  }`}
                >
                  +{duration * 10 + 25} XP
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDuration(preset)}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold backdrop-blur-md border transition ${
                      duration === preset
                        ? isDark
                          ? "bg-yellow-400 border-yellow-400 text-black"
                          : "bg-[#111111] border-[#111111] text-[#f3f3ef]"
                        : `${glassInner} hover:opacity-80`
                    }`}
                  >
                    {preset}m
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={480}
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value) || 25)}
                  className={`w-14 rounded-xl px-2 py-2 text-xs text-center font-semibold backdrop-blur-md border focus:outline-none ${glassInner}`}
                />
              </div>
            </div>

            {error && (
              <div className="text-[11px] text-rose-500 border border-rose-500/30 bg-rose-500/15 rounded-xl px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !goal.trim()}
              className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold transition disabled:opacity-50 ${
                isDark
                  ? "bg-yellow-400 hover:bg-yellow-300 text-black"
                  : "bg-[#111111] hover:opacity-90 text-[#f3f3ef]"
              }`}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating Rules...
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Start Focus
                </>
              )}
            </button>
          </form>
        )}

        {/* Quick Shield Toggles */}
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-editorial text-sm font-semibold">
              Shield Categories
            </h2>
            {strictLocked && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium">
                <Lock className="w-3 h-3" />
                Strict Locked
              </span>
            )}
          </div>

          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
            {blocklists.map((cat) => (
              <button
                key={cat.id}
                type="button"
                disabled={strictLocked}
                onClick={() => void handleToggleBlocklist(cat.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl backdrop-blur-2xl border text-left transition ${glassCard} ${
                  strictLocked
                    ? "opacity-60 cursor-not-allowed"
                    : "hover:opacity-90"
                }`}
              >
                <div>
                  <div className="text-xs font-semibold">{cat.name}</div>
                  <div
                    className={`text-[10px] ${
                      isDark ? "text-neutral-300" : "text-neutral-700"
                    }`}
                  >
                    {cat.domains.length} domains
                  </div>
                </div>
                <div
                  className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                    cat.enabled
                      ? isDark
                        ? "bg-yellow-400"
                        : "bg-[#111111]"
                      : isDark
                      ? "bg-white/20"
                      : "bg-black/20"
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full shadow transition-transform ${
                      cat.enabled
                        ? isDark
                          ? "translate-x-5 bg-black"
                          : "translate-x-5 bg-[#f3f3ef]"
                        : "translate-x-0 bg-white"
                    }`}
                  />
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
