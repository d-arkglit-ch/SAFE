import { useEffect, useState } from "react";
import {
  Plus,
  Trash2,
  X,
  Globe,
  ShieldCheck,
  RefreshCw,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { sanitizeDomain } from "../../../services/aiRuleGenerator";
import { fetchExternalBlocklist } from "../../../services/externalBlocklist";
import {
  DEFAULT_EXTERNAL_ADULT_CONFIG,
  EXTERNAL_ADULT_PRESETS,
  getBlocklists,
  getExternalAdultList,
  saveBlocklists,
  saveExternalAdultList,
} from "../../../services/storage";
import type {
  BlocklistCategory,
  ExternalAdultListConfig,
} from "../../../types";

export function BlocklistsTab() {
  const [categories, setCategories] = useState<BlocklistCategory[]>([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [domainInputs, setDomainInputs] = useState<Record<string, string>>({});
  const [extList, setExtList] = useState<ExternalAdultListConfig>(
    DEFAULT_EXTERNAL_ADULT_CONFIG
  );
  const [syncingExt, setSyncingExt] = useState(false);

  useEffect(() => {
    void getBlocklists().then(setCategories);
    void getExternalAdultList().then(setExtList);
  }, []);

  const persist = async (next: BlocklistCategory[]) => {
    setCategories(next);
    await saveBlocklists(next);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCategoryName.trim();
    if (!name) return;
    const next: BlocklistCategory[] = [
      ...categories,
      {
        id: `cat-${Date.now()}`,
        name,
        enabled: true,
        domains: [],
      },
    ];
    setNewCategoryName("");
    await persist(next);
  };

  const handleToggleCategory = async (id: string) => {
    const next = categories.map((c) =>
      c.id === id ? { ...c, enabled: !c.enabled } : c
    );
    await persist(next);
  };

  const handleDeleteCategory = async (id: string) => {
    const next = categories.filter((c) => c.id !== id);
    await persist(next);
  };

  const handleAddDomain = async (categoryId: string) => {
    const raw = domainInputs[categoryId] ?? "";
    const clean = sanitizeDomain(raw);
    if (!clean) return;

    const next = categories.map((c) => {
      if (c.id !== categoryId) return c;
      if (c.domains.includes(clean)) return c;
      return { ...c, domains: [...c.domains, clean] };
    });

    setDomainInputs((prev) => ({ ...prev, [categoryId]: "" }));
    await persist(next);
  };

  const handleRemoveDomain = async (categoryId: string, domain: string) => {
    const next = categories.map((c) =>
      c.id === categoryId
        ? { ...c, domains: c.domains.filter((d) => d !== domain) }
        : c
    );
    await persist(next);
  };

  const handleToggleExternal = async () => {
    const next = { ...extList, enabled: !extList.enabled };
    setExtList(next);
    await saveExternalAdultList(next);
  };

  const handleSyncExternal = async () => {
    const targetUrl = extList.url.trim();
    if (!targetUrl) return;
    setSyncingExt(true);
    try {
      const domains = await fetchExternalBlocklist(targetUrl);
      const updated: ExternalAdultListConfig = {
        ...extList,
        enabled: true,
        url: targetUrl,
        domains,
        lastSyncedAt: Date.now(),
        lastError: null,
      };
      setExtList(updated);
      await saveExternalAdultList(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const updated: ExternalAdultListConfig = {
        ...extList,
        url: targetUrl,
        lastError: message,
      };
      setExtList(updated);
      await saveExternalAdultList(updated).catch(() => undefined);
    } finally {
      setSyncingExt(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-editorial text-xl font-semibold">
          Shield &amp; Custom Blocklists
        </h2>
        <p className="text-xs text-[var(--text-muted)]">
          Categories enabled here are enforced at DNR Priority 10 and always override Focus allowlists.
        </p>
      </div>

      {/* Permanent Adult Shield Banner */}
      <div className="theme-card rounded-2xl p-4 flex items-center gap-3">
        <div className="p-2 rounded-xl theme-btn-primary shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="text-xs text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--text-primary)]">
            Permanent Adult Content Shield
          </span>{" "}
          is always enabled via static DNR ruleset (Priority 10) with SafeSearch enforcement.
        </div>
      </div>

      {/* External Adult List Sync */}
      <div className="theme-card rounded-2xl p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-editorial text-base font-medium">
              External Adult Blocklist Sync (Priority 10)
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Fetch an external hosts or domain list over HTTPS (auto-refreshes every 24h).
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={extList.enabled}
              onChange={() => void handleToggleExternal()}
              className="h-4 w-4 accent-[var(--accent-bg)] rounded"
            />
            Enabled
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {EXTERNAL_ADULT_PRESETS.map((preset) => (
            <button
              key={preset.url}
              type="button"
              onClick={() =>
                setExtList((prev) => ({ ...prev, url: preset.url }))
              }
              className={`px-3 py-1 rounded-xl text-xs font-medium transition ${
                extList.url === preset.url
                  ? "theme-btn-primary"
                  : "theme-subtle text-[var(--text-secondary)] hover:opacity-80"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="url"
            value={extList.url}
            onChange={(e) =>
              setExtList((prev) => ({ ...prev, url: e.target.value }))
            }
            placeholder="https://example.com/adult-hosts.txt"
            className="flex-1 rounded-xl theme-subtle px-3 py-2 text-xs placeholder-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--ring-stroke)]"
          />
          <button
            type="button"
            onClick={() => void handleSyncExternal()}
            disabled={syncingExt || !extList.url.trim()}
            className="theme-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition disabled:opacity-50"
          >
            {syncingExt ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Sync Now
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span>
            Cached domains:{" "}
            <strong className="text-[var(--text-primary)]">
              {extList.domains.length.toLocaleString()}
            </strong>
          </span>
          <span>
            Last synced:{" "}
            {extList.lastSyncedAt
              ? new Date(extList.lastSyncedAt).toLocaleString()
              : "Never"}
          </span>
        </div>

        {extList.lastError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-500">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{extList.lastError}</span>
          </div>
        )}
      </div>

      {/* Add Category Form */}
      <form onSubmit={handleAddCategory} className="flex gap-2">
        <input
          type="text"
          value={newCategoryName}
          onChange={(e) => setNewCategoryName(e.target.value)}
          placeholder="New category name (e.g., News & Forums)"
          className="flex-1 rounded-xl theme-card px-4 py-2.5 text-sm placeholder-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--ring-stroke)]"
        />
        <button
          type="submit"
          className="theme-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold transition"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </button>
      </form>

      {/* Categories List */}
      <div className="space-y-4">
        {categories.map((cat) => (
          <div key={cat.id} className="theme-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cat.enabled}
                  onChange={() => void handleToggleCategory(cat.id)}
                  className="h-4 w-4 accent-[var(--accent-bg)] rounded"
                />
                <span className="font-editorial text-base font-medium">
                  {cat.name}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  ({cat.domains.length} domains)
                </span>
              </label>
              <button
                type="button"
                onClick={() => void handleDeleteCategory(cat.id)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 transition"
                title="Delete category"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {cat.domains.map((domain) => (
                <span
                  key={domain}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full theme-subtle text-xs text-[var(--text-secondary)]"
                >
                  <Globe className="w-3 h-3 text-[var(--text-muted)]" />
                  {domain}
                  <button
                    type="button"
                    onClick={() => void handleRemoveDomain(cat.id, domain)}
                    className="text-[var(--text-muted)] hover:text-rose-500"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={domainInputs[cat.id] ?? ""}
                onChange={(e) =>
                  setDomainInputs((prev) => ({
                    ...prev,
                    [cat.id]: e.target.value,
                  }))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddDomain(cat.id);
                  }
                }}
                placeholder="Add domain (e.g., reddit.com)"
                className="flex-1 rounded-xl theme-subtle px-3 py-1.5 text-xs placeholder-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--ring-stroke)]"
              />
              <button
                type="button"
                onClick={() => void handleAddDomain(cat.id)}
                className="px-3.5 py-1.5 rounded-xl theme-subtle text-xs font-semibold hover:opacity-80 transition"
              >
                Add Domain
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
