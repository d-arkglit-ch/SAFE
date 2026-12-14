import { useEffect, useState } from "react";
import {
  BarChart3,
  Clock,
  ShieldAlert,
  CheckCircle2,
  Trash2,
  Trophy,
} from "lucide-react";
import { clearSessionLogs, getSessionLogs } from "../../../services/storage";
import type { FocusSessionLog } from "../../../types";

export function AnalyticsTab() {
  const [logs, setLogs] = useState<FocusSessionLog[]>([]);

  useEffect(() => {
    void getSessionLogs().then(setLogs);
  }, []);

  const totalMinutes = logs.reduce((acc, l) => acc + l.durationMinutes, 0);
  const completedCount = logs.filter((l) => l.completed).length;
  const totalBlocked = logs.reduce((acc, l) => acc + l.blockedAttempts, 0);
  const completionRate =
    logs.length > 0 ? Math.round((completedCount / logs.length) * 100) : 100;

  const totalXp = logs.reduce(
    (acc, l) => acc + l.durationMinutes * 10 + (l.completed ? 25 : 0),
    0
  );
  const level = Math.floor(totalXp / 250) + 1;
  const levelProgressPct = Math.round(((totalXp % 250) / 250) * 100);

  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - completionRate / 100);

  const handleClear = async () => {
    await clearSessionLogs();
    setLogs([]);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-editorial text-xl font-semibold">
            Focus Analytics
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Track your focus cycle score, XP progression, and blocked distractions.
          </p>
        </div>
        {logs.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl theme-card text-xs font-medium text-[var(--text-secondary)] hover:opacity-80 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear History
          </button>
        )}
      </div>

      {/* Hero Card */}
      <div className="theme-card rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="var(--ring-track)"
                strokeWidth="8"
              />
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="var(--ring-stroke)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-bold">{completionRate}%</span>
              <span className="text-[9px] uppercase tracking-widest text-[var(--text-muted)]">
                Score
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full theme-btn-primary text-xs font-semibold">
                Level {level}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] font-medium">
                <Trophy className="w-3.5 h-3.5" />
                {totalXp.toLocaleString()} XP
              </span>
            </div>
            <div className="w-56 h-2 rounded-full theme-subtle overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent-bg)] transition-all"
                style={{ width: `${levelProgressPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              {250 - (totalXp % 250)} XP until Level {level + 1}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 w-full sm:w-auto">
          <div className="rounded-xl theme-subtle px-4 py-3 text-center">
            <Clock className="w-4 h-4 mx-auto mb-1 text-[var(--text-secondary)]" />
            <div className="text-base font-bold">{totalMinutes}m</div>
            <div className="text-[10px] text-[var(--text-muted)]">Focus Time</div>
          </div>
          <div className="rounded-xl theme-subtle px-4 py-3 text-center">
            <CheckCircle2 className="w-4 h-4 mx-auto mb-1 text-[var(--text-secondary)]" />
            <div className="text-base font-bold">
              {completedCount}/{logs.length}
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">Cycles</div>
          </div>
          <div className="rounded-xl theme-subtle px-4 py-3 text-center">
            <ShieldAlert className="w-4 h-4 mx-auto mb-1 text-[var(--text-secondary)]" />
            <div className="text-base font-bold">{totalBlocked}</div>
            <div className="text-[10px] text-[var(--text-muted)]">Blocked</div>
          </div>
        </div>
      </div>

      {/* History List */}
      <div className="theme-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[var(--text-secondary)]" />
          <h3 className="font-editorial text-base font-medium">
            Recent Focus Cycles
          </h3>
        </div>
        {logs.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--text-muted)]">
            No focus cycles recorded yet. Start a session from the extension popup.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {logs.map((log) => (
              <div
                key={log.id}
                className="p-4 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{log.goal}</span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold theme-subtle text-[var(--text-secondary)]">
                      {log.completed ? "Completed" : "Ended Early"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] theme-subtle text-[var(--text-muted)]">
                      {log.source === "ai" ? "AI Rules" : "Local Fallback"}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {log.goalSummary}
                  </p>
                </div>
                <div className="text-xs text-[var(--text-secondary)] sm:text-right shrink-0">
                  <div className="font-semibold">
                    {log.durationMinutes} min · +
                    {log.durationMinutes * 10 + (log.completed ? 25 : 0)} XP
                  </div>
                  <div className="text-[var(--text-muted)]">
                    {log.blockedAttempts} blocked · {log.promotedDomainsCount}{" "}
                    promoted
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {new Date(log.startedAt).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
