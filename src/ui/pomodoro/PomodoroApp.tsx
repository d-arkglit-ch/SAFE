import { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Plus,
  Trash2,
  Check,
  Sun,
  Moon,
  Settings,
  CheckCircle2,
} from "lucide-react";
import {
  getThemeMode,
  getTodos,
  saveThemeMode,
  saveTodos,
  type ThemeMode,
} from "../../services/storage";
import type { TodoItem } from "../../types";

type PomodoroMode = "focus" | "short_break" | "long_break";

const MODE_CONFIG: Record<PomodoroMode, { label: string; minutes: number }> = {
  focus: { label: "Focus", minutes: 25 },
  short_break: { label: "Short Break", minutes: 5 },
  long_break: { label: "Long Break", minutes: 15 },
};

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function playGentleChime(): void {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.25);
  } catch {
    // Ignore audio errors if blocked by browser autoplay policy
  }
}

export function PomodoroApp() {
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [mode, setMode] = useState<PomodoroMode>("focus");
  const [secondsLeft, setSecondsLeft] = useState(
    MODE_CONFIG.focus.minutes * 60
  );
  const [running, setRunning] = useState(false);
  const [completedCycles, setCompletedCycles] = useState(0);

  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [todoInput, setTodoInput] = useState("");
  const [activeTodoId, setActiveTodoId] = useState<string | null>(null);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    void getThemeMode().then((t) => {
      setTheme(t);
      document.documentElement.setAttribute("data-theme", t);
    });
    void getTodos().then(setTodos);

    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area !== "local") return;
      if (changes.themeMode) {
        const nextTheme =
          changes.themeMode.newValue === "dark" ? "dark" : "light";
        setTheme(nextTheme);
        document.documentElement.setAttribute("data-theme", nextTheme);
      }
      if (changes.todos) {
        setTodos((changes.todos.newValue as TodoItem[]) ?? []);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  useEffect(() => {
    if (!running) {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    intervalRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playGentleChime();
          if (mode === "focus") {
            setCompletedCycles((c) => c + 1);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [running, mode]);

  const toggleTheme = async () => {
    const next: ThemeMode = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    await saveThemeMode(next);
  };

  const switchMode = (nextMode: PomodoroMode) => {
    setRunning(false);
    setMode(nextMode);
    setSecondsLeft(MODE_CONFIG[nextMode].minutes * 60);
  };

  const resetTimer = () => {
    setRunning(false);
    setSecondsLeft(MODE_CONFIG[mode].minutes * 60);
  };

  const persistTodos = async (next: TodoItem[]) => {
    setTodos(next);
    await saveTodos(next);
  };

  const handleAddTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = todoInput.trim();
    if (!text) return;
    const item: TodoItem = {
      id: `todo-${Date.now()}`,
      text,
      completed: false,
      createdAt: Date.now(),
    };
    setTodoInput("");
    if (!activeTodoId) setActiveTodoId(item.id);
    await persistTodos([item, ...todos]);
  };

  const handleToggleTodo = async (id: string) => {
    const next = todos.map((t) =>
      t.id === id ? { ...t, completed: !t.completed } : t
    );
    await persistTodos(next);
  };

  const handleDeleteTodo = async (id: string) => {
    if (activeTodoId === id) setActiveTodoId(null);
    await persistTodos(todos.filter((t) => t.id !== id));
  };

  const handleClearCompleted = async () => {
    await persistTodos(todos.filter((t) => !t.completed));
  };

  const isDark = theme === "dark";
  const totalSeconds = MODE_CONFIG[mode].minutes * 60;
  const progress = totalSeconds > 0 ? secondsLeft / totalSeconds : 0;
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  const activeTask = todos.find((t) => t.id === activeTodoId && !t.completed);
  const completedCount = todos.filter((t) => t.completed).length;

  const glassPanel = isDark
    ? "bg-black/35 border-yellow-400/20 text-[#f5f5f0] shadow-black/50"
    : "bg-white/30 border-white/50 text-[#111111] shadow-black/10";

  const glassInner = isDark
    ? "bg-black/25 border-white/10"
    : "bg-white/25 border-white/45";

  return (
    <div
      className="min-h-screen w-full bg-cover bg-center bg-no-repeat relative flex flex-col"
      style={{ backgroundImage: "url('/images/calm-bg.jpg')" }}
    >
      {/* Subtle atmospheric overlay */}
      <div
        className={`absolute inset-0 pointer-events-none transition-colors ${
          isDark ? "bg-black/45" : "bg-[#f3f3ef]/10"
        }`}
      />

      <div className="relative z-10 max-w-5xl w-full mx-auto px-6 py-6 flex-1 flex flex-col gap-6">
        {/* Top Bar */}
        <header
          className={`rounded-2xl px-5 py-3 backdrop-blur-2xl border shadow-lg flex items-center justify-between ${glassPanel}`}
        >
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon128.png"
              alt="SAFE Logo"
              className="w-8 h-8 rounded-xl object-contain"
            />
            <div>
              <h1 className="font-editorial text-lg font-semibold leading-tight">
                SAFE · Calm Studio
              </h1>
              <p
                className={`text-[11px] ${
                  isDark ? "text-neutral-300" : "text-neutral-700"
                }`}
              >
                Pomodoro Timer &amp; Focus Checklist · {completedCycles} cycles
                completed
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleTheme()}
              className={`p-2 rounded-xl backdrop-blur-md border transition ${glassInner} hover:opacity-80`}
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
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold backdrop-blur-md border transition ${glassInner} hover:opacity-80`}
            >
              <Settings className="w-3.5 h-3.5" />
              Dashboard
            </button>
          </div>
        </header>

        {/* Main Two-Column Glass Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start flex-1">
          {/* Pomodoro Timer Card */}
          <section
            className={`lg:col-span-6 rounded-3xl p-7 backdrop-blur-2xl border shadow-2xl flex flex-col items-center space-y-6 ${glassPanel}`}
          >
            {/* Mode Switcher */}
            <div
              className={`inline-flex p-1 rounded-2xl backdrop-blur-md border ${glassInner}`}
            >
              {(["focus", "short_break", "long_break"] as const).map((m) => {
                const active = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => switchMode(m)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                      active
                        ? isDark
                          ? "bg-yellow-400 text-black shadow"
                          : "bg-[#111111] text-[#f3f3ef] shadow"
                        : isDark
                        ? "text-neutral-200 hover:bg-white/10"
                        : "text-neutral-800 hover:bg-white/30"
                    }`}
                  >
                    {MODE_CONFIG[m].label}
                  </button>
                );
              })}
            </div>

            {/* Circular Timer */}
            <div className="relative w-52 h-52 flex items-center justify-center">
              <svg className="w-52 h-52 -rotate-90" viewBox="0 0 196 196">
                <circle
                  cx="98"
                  cy="98"
                  r={radius}
                  fill="none"
                  stroke={
                    isDark ? "rgba(255,255,255,0.14)" : "rgba(17,17,17,0.12)"
                  }
                  strokeWidth="8"
                />
                <circle
                  cx="98"
                  cy="98"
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
                <span className="font-mono text-4xl font-bold tracking-tight tabular-nums">
                  {formatClock(secondsLeft)}
                </span>
                <span
                  className={`text-[11px] uppercase tracking-widest mt-1 font-medium ${
                    isDark ? "text-neutral-300" : "text-neutral-700"
                  }`}
                >
                  {MODE_CONFIG[mode].label}
                </span>
              </div>
            </div>

            {/* Pinned Task Indicator */}
            <div
              className={`w-full rounded-2xl px-4 py-2.5 text-center backdrop-blur-md border text-xs ${glassInner}`}
            >
              {activeTask ? (
                <span>
                  Working on:{" "}
                  <strong className="font-semibold">{activeTask.text}</strong>
                </span>
              ) : (
                <span className={isDark ? "text-neutral-300" : "text-neutral-700"}>
                  Select a task from your list to focus on
                </span>
              )}
            </div>

            {/* Timer Controls */}
            <div className="flex items-center gap-3 w-full">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className={`flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-2xl text-sm font-semibold transition shadow-lg ${
                  isDark
                    ? "bg-yellow-400 hover:bg-yellow-300 text-black"
                    : "bg-[#111111] hover:opacity-90 text-[#f3f3ef]"
                }`}
              >
                {running ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    Start
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={resetTimer}
                className={`p-3 rounded-2xl backdrop-blur-md border transition ${glassInner} hover:opacity-80`}
                title="Reset Timer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </section>

          {/* To-Do List Card */}
          <section
            className={`lg:col-span-6 rounded-3xl p-7 backdrop-blur-2xl border shadow-2xl space-y-5 ${glassPanel}`}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-editorial text-xl font-semibold">
                  Session To-Do List
                </h2>
                <p
                  className={`text-xs ${
                    isDark ? "text-neutral-300" : "text-neutral-700"
                  }`}
                >
                  {completedCount} of {todos.length} completed
                </p>
              </div>
              {completedCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearCompleted()}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold backdrop-blur-md border transition ${glassInner} hover:opacity-80`}
                >
                  Clear Done
                </button>
              )}
            </div>

            <form onSubmit={handleAddTodo} className="flex gap-2">
              <input
                type="text"
                value={todoInput}
                onChange={(e) => setTodoInput(e.target.value)}
                placeholder="Add a task for this focus block..."
                className={`flex-1 rounded-2xl px-4 py-2.5 text-sm backdrop-blur-md border focus:outline-none ${glassInner} ${
                  isDark
                    ? "placeholder-neutral-400 focus:border-yellow-400"
                    : "placeholder-neutral-600 focus:border-[#111111]"
                }`}
              />
              <button
                type="submit"
                disabled={!todoInput.trim()}
                className={`px-4 py-2.5 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50 ${
                  isDark
                    ? "bg-yellow-400 hover:bg-yellow-300 text-black"
                    : "bg-[#111111] hover:opacity-90 text-[#f3f3ef]"
                }`}
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </form>

            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {todos.length === 0 ? (
                <div
                  className={`rounded-2xl p-8 text-center text-xs backdrop-blur-md border ${glassInner} ${
                    isDark ? "text-neutral-300" : "text-neutral-700"
                  }`}
                >
                  <CheckCircle2 className="w-6 h-6 mx-auto mb-2 opacity-70" />
                  Your list is clear. Add a task above to begin.
                </div>
              ) : (
                todos.map((item) => {
                  const isActive = activeTodoId === item.id && !item.completed;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl px-3.5 py-2.5 backdrop-blur-md border flex items-center justify-between gap-3 transition ${
                        isActive
                          ? isDark
                            ? "bg-yellow-400/15 border-yellow-400/50"
                            : "bg-white/50 border-[#111111]/40"
                          : glassInner
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => void handleToggleTodo(item.id)}
                          className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 transition ${
                            item.completed
                              ? isDark
                                ? "bg-yellow-400 border-yellow-400 text-black"
                                : "bg-[#111111] border-[#111111] text-[#f3f3ef]"
                              : isDark
                              ? "border-white/30 hover:border-yellow-400"
                              : "border-black/30 hover:border-black"
                          }`}
                        >
                          {item.completed && <Check className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            !item.completed && setActiveTodoId(item.id)
                          }
                          className={`text-left text-sm truncate flex-1 ${
                            item.completed ? "line-through opacity-55" : ""
                          }`}
                          title={
                            item.completed
                              ? undefined
                              : "Click to set as active task"
                          }
                        >
                          {item.text}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleDeleteTodo(item.id)}
                        className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:text-rose-500 transition shrink-0"
                        title="Delete task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
