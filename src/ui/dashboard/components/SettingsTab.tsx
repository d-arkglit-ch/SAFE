import { useEffect, useState } from "react";
import {
  Key,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  Save,
  Shield,
} from "lucide-react";
import { testAIConnection } from "../../../services/aiRuleGenerator";
import {
  DEFAULT_AI_SETTINGS,
  DEFAULT_MODELS,
  getAISettings,
  saveAISettings,
} from "../../../services/storage";
import type { AIProvider, AISettings } from "../../../types";

export function SettingsTab() {
  const [settings, setSettings] = useState<AISettings>(DEFAULT_AI_SETTINGS);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    void getAISettings().then(setSettings);
  }, []);

  const handleProviderChange = (provider: AIProvider) => {
    setSettings((prev) => ({
      ...prev,
      provider,
      modelId: DEFAULT_MODELS[provider],
    }));
    setTestResult(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await saveAISettings(settings);
    setSaving(false);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleTestKey = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testAIConnection(settings);
    setTestResult({ ok: res.ok, message: res.message });
    setTesting(false);
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div>
        <h2 className="font-editorial text-xl font-semibold">
          BYOK AI &amp; Strict Mode Settings
        </h2>
        <p className="text-xs text-[var(--text-muted)]">
          Your API key is stored locally in{" "}
          <code className="font-mono">chrome.storage.local</code> and is only
          sent to your chosen provider&apos;s official endpoint.
        </p>
      </div>

      <div className="theme-card rounded-2xl p-5 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
            AI Provider
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                { id: "gemini", label: "Google Gemini" },
                { id: "openai", label: "OpenAI" },
                { id: "custom", label: "Custom OpenAI-Compatible" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleProviderChange(opt.id)}
                className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold transition text-left ${
                  settings.provider === opt.id
                    ? "theme-btn-primary"
                    : "theme-subtle text-[var(--text-secondary)] hover:opacity-80"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {settings.provider === "custom" && (
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Custom Base URL (OpenAI-Compatible)
            </label>
            <input
              type="url"
              value={settings.customBaseUrl}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  customBaseUrl: e.target.value,
                }))
              }
              placeholder="https://openrouter.ai/api/v1"
              className="w-full rounded-xl theme-subtle px-3.5 py-2 text-sm placeholder-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--ring-stroke)]"
              required
            />
          </div>
        )}

        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
            <Key className="w-3.5 h-3.5" />
            API Key (leave blank for Local Keyword-Tokenizer Fallback)
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? "text" : "password"}
                value={settings.apiKey}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, apiKey: e.target.value }))
                }
                placeholder="Paste your provider API key..."
                className="w-full rounded-xl theme-subtle pl-3.5 pr-10 py-2 text-sm placeholder-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--ring-stroke)]"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {showKey ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleTestKey()}
              disabled={testing}
              className="px-4 py-2 rounded-xl theme-subtle text-xs font-semibold hover:opacity-80 transition disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Test Key
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
            Model ID
          </label>
          <input
            type="text"
            value={settings.modelId}
            onChange={(e) =>
              setSettings((prev) => ({ ...prev, modelId: e.target.value }))
            }
            placeholder={DEFAULT_MODELS[settings.provider]}
            className="w-full rounded-xl theme-subtle px-3.5 py-2 text-sm placeholder-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--ring-stroke)]"
          />
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
            Default for {settings.provider}:{" "}
            <code className="font-mono">{DEFAULT_MODELS[settings.provider]}</code>
          </p>
        </div>

        {testResult && (
          <div
            className={`flex items-start gap-2 rounded-xl p-3 text-xs border ${
              testResult.ok
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                : "border-rose-500/40 bg-rose-500/10 text-rose-500"
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{testResult.message}</span>
          </div>
        )}
      </div>

      {/* Strict Mode */}
      <div className="theme-card rounded-2xl p-5 flex items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-editorial text-base font-medium">
            <Shield className="w-4 h-4" />
            Strict Focus Mode
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Locks quick blocklist toggles while a focus cycle is active so you
            cannot weaken Priority 10 shields mid-cycle.
          </p>
        </div>
        <input
          type="checkbox"
          checked={settings.strictMode}
          onChange={(e) =>
            setSettings((prev) => ({ ...prev, strictMode: e.target.checked }))
          }
          className="h-5 w-5 accent-[var(--accent-bg)] rounded shrink-0"
        />
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="theme-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          Save Settings
        </button>
        {savedNotice && (
          <span className="text-xs font-medium text-[var(--text-secondary)] inline-flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4" />
            Settings saved locally
          </span>
        )}
      </div>
    </form>
  );
}
