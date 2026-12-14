import { useEffect, useState } from "react";
import { BarChart3, Ban, Sliders, Sun, Moon, Timer } from "lucide-react";
import {
  getThemeMode,
  saveThemeMode,
  type ThemeMode,
} from "../../services/storage";
import { AnalyticsTab } from "./components/AnalyticsTab";
import { BlocklistsTab } from "./components/BlocklistsTab";
import { SettingsTab } from "./components/SettingsTab";

type TabId = "analytics" | "blocklists" | "settings";

const TABS: Array<{ id: TabId; label: string; icon: typeof BarChart3 }> = [
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "blocklists", label: "Blocklists", icon: Ban },
  { id: "settings", label: "AI & Strict Mode", icon: Sliders },
];

export function DashboardApp() {
  const [activeTab, setActiveTab] = useState<TabId>("analytics");
  const [theme, setTheme] = useState<ThemeMode>("light");

  useEffect(() => {
    void getThemeMode().then((t) => {
      setTheme(t);
      document.documentElement.setAttribute("data-theme", t);
    });

    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area === "local" && changes.themeMode) {
        const nextTheme =
          changes.themeMode.newValue === "dark" ? "dark" : "light";
        setTheme(nextTheme);
        document.documentElement.setAttribute("data-theme", nextTheme);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  const toggleTheme = async () => {
    const next: ThemeMode = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    await saveThemeMode(next);
  };

  return (
    <div className="min-h-screen theme-canvas">
      <div className="max-w-4xl mx-auto px-6 py-8 space-y-8">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
          <div className="flex items-center gap-3.5">
            <img
              src="/icons/icon128.png"
              alt="SAFE Logo"
              className="w-10 h-10 rounded-xl object-contain"
            />
            <div>
              <h1 className="font-editorial text-2xl font-semibold tracking-tight">
                SAFE
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Manifest V3 · Priority 10 Shields · Local-First AI Rule Engine
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Segmented Pill Nav */}
            <nav className="inline-flex flex-wrap gap-1 p-1 rounded-2xl theme-card">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                      active
                        ? "theme-btn-primary"
                        : "text-[var(--text-secondary)] hover:opacity-80"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() =>
                void chrome.tabs.create({
                  url: chrome.runtime.getURL("pomodoro.html"),
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl theme-card hover:opacity-80 text-xs font-semibold transition"
              title="Open Pomodoro & To-Do Studio"
            >
              <Timer className="w-4 h-4" />
              Pomodoro
            </button>

            <button
              type="button"
              onClick={() => void toggleTheme()}
              className="p-2.5 rounded-xl theme-card hover:opacity-80 transition"
              title={
                theme === "light"
                  ? "Switch to Dark (Black & Yellow)"
                  : "Switch to Light (Off-White & Black)"
              }
            >
              {theme === "light" ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4 text-yellow-400" />
              )}
            </button>
          </div>
        </header>

        {/* Active Tab Content */}
        <main>
          {activeTab === "analytics" && <AnalyticsTab />}
          {activeTab === "blocklists" && <BlocklistsTab />}
          {activeTab === "settings" && <SettingsTab />}
        </main>
      </div>
    </div>
  );
}
