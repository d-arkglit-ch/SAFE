import { useEffect, useState } from "react";
import { ShieldAlert, Clock, Target, Tags, ArrowLeft } from "lucide-react";
import {
  getFocusSession,
  getThemeMode,
  type ThemeMode,
} from "../../services/storage";
import type { FocusSession } from "../../types";

function formatRemaining(endsAt: number, now: number): string {
  const diff = Math.max(0, Math.floor((endsAt - now) / 1000));
  const mins = Math.floor(diff / 60);
  const secs = diff % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function BlockedApp() {
  const params = new URLSearchParams(window.location.search);
  const reason = params.get("reason") ?? "off_goal";
  const category = params.get("category");
  const blockedUrl = params.get("url");

  const [session, setSession] = useState<FocusSession | null>(null);
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    void getThemeMode().then((t) => {
      setTheme(t);
      document.documentElement.setAttribute("data-theme", t);
    });
    void getFocusSession().then(setSession);
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const reasonCopy = (() => {
    if (reason === "adult") {
      return {
        badge: "Priority 10 Adult Shield",
        title: "Take a breath. Stay on your path.",
        description:
          "This domain is blocked by SAFE's Priority 10 adult safety ruleset.",
      };
    }
    if (reason === "blocklist") {
      return {
        badge: category ? `Shield: ${category}` : "Priority 10 Shield",
        title: `Blocked by Custom Blocklist${category ? `: ${category}` : ""}`,
        description:
          "This site is in an active Priority 10 custom blocklist category.",
      };
    }
    return {
      badge: "Off-Goal Guard",
      title: "Off-Goal Page Intercepted",
      description:
        "This page did not match enough active semantic tags (>= 2 required) for your current focus cycle.",
    };
  })();

  const isSessionActive = Boolean(session?.active && session.endsAt > now);
  const isDark = theme === "dark";

  return (
    <div
      className="min-h-screen w-full bg-cover bg-center bg-no-repeat flex items-center justify-center p-6 relative"
      style={{ backgroundImage: "url('/images/calm-bg.jpg')" }}
    >
      {/* Soft ambient overlay for legibility */}
      <div
        className={`absolute inset-0 transition-colors ${
          isDark
            ? "bg-black/55 backdrop-blur-[2px]"
            : "bg-[#f3f3ef]/20 backdrop-blur-[1px]"
        }`}
      />

      {/* Frosted Glassmorphism Card */}
      <div
        className={`relative max-w-lg w-full rounded-3xl p-7 space-y-6 backdrop-blur-2xl shadow-2xl border transition-colors ${
          isDark
            ? "bg-black/50 border-yellow-400/25 text-[#f5f5f0] shadow-black/60"
            : "bg-white/55 border-white/60 text-[#111111] shadow-black/15"
        }`}
      >
        <div className="flex items-start gap-4">
          <div
            className={`p-3 rounded-2xl shrink-0 ${
              isDark
                ? "bg-yellow-400 text-black"
                : "bg-[#111111] text-[#f3f3ef]"
            }`}
          >
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold backdrop-blur-md border ${
                isDark
                  ? "bg-yellow-400/15 border-yellow-400/30 text-yellow-300"
                  : "bg-black/10 border-black/10 text-[#111111]"
              }`}
            >
              {reasonCopy.badge}
            </span>
            <h1 className="font-editorial text-2xl font-semibold leading-snug">
              {reasonCopy.title}
            </h1>
            <p
              className={`text-xs leading-relaxed ${
                isDark ? "text-neutral-300" : "text-neutral-700"
              }`}
            >
              {reasonCopy.description}
            </p>
            {blockedUrl && (
              <p
                className={`text-[11px] break-all pt-1 ${
                  isDark ? "text-neutral-400" : "text-neutral-600"
                }`}
              >
                URL: {blockedUrl}
              </p>
            )}
          </div>
        </div>

        {isSessionActive && session ? (
          <div
            className={`rounded-2xl p-4 space-y-4 backdrop-blur-md border ${
              isDark
                ? "bg-black/35 border-white/10"
                : "bg-white/45 border-white/50"
            }`}
          >
            <div className="flex items-center justify-between">
              <div
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  isDark ? "text-neutral-200" : "text-neutral-800"
                }`}
              >
                <Target className="w-4 h-4" />
                Active Focus Mission
              </div>
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-mono text-xs font-bold ${
                  isDark
                    ? "bg-yellow-400 text-black"
                    : "bg-[#111111] text-[#f3f3ef]"
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {formatRemaining(session.endsAt, now)}
              </div>
            </div>

            <p className="text-sm leading-relaxed">{session.rules.goalSummary}</p>

            <div>
              <div
                className={`flex items-center gap-1.5 text-[11px] font-semibold mb-2 ${
                  isDark ? "text-neutral-400" : "text-neutral-600"
                }`}
              >
                <Tags className="w-3.5 h-3.5" />
                Allowed Semantic Tags
              </div>
              <div className="flex flex-wrap gap-1.5">
                {session.rules.semanticTags.map((tag) => (
                  <span
                    key={tag}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                      isDark
                        ? "bg-white/10 border-white/15 text-neutral-200"
                        : "bg-white/60 border-black/10 text-neutral-800"
                    }`}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`rounded-2xl p-4 text-xs backdrop-blur-md border ${
              isDark
                ? "bg-black/35 border-white/10 text-neutral-300"
                : "bg-white/45 border-white/50 text-neutral-700"
            }`}
          >
            No active focus cycle timer is currently running.
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.history.back()}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold backdrop-blur-md border transition ${
              isDark
                ? "bg-white/10 hover:bg-white/15 border-white/15 text-white"
                : "bg-white/60 hover:bg-white/80 border-black/10 text-[#111111]"
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Go Back
          </button>
          <button
            type="button"
            onClick={() => chrome.runtime.openOptionsPage()}
            className={`px-5 py-2.5 rounded-xl text-xs font-semibold transition ${
              isDark
                ? "bg-yellow-400 hover:bg-yellow-300 text-black"
                : "bg-[#111111] hover:opacity-90 text-[#f3f3ef]"
            }`}
          >
            Open Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
