# SAFE

A **Manifest V3** Chrome Extension (React, TypeScript, Vite, Tailwind CSS) that combines a permanent adult content shield, customizable website blocklists, and a **Bring-Your-Own-Key (BYOK) AI Goal Focus Mode**—with all data stored **100% locally** on your device.

---

## Features

1. **Permanent Adult Content Shield (Priority 10)**
   - Built-in static `chrome.declarativeNetRequest` ruleset (`public/rules/adult_rules.json`) that blocks adult domains and enforces SafeSearch on Google (`safe=active`), Bing (`adlt=strict`), and DuckDuckGo (`kp=1`).
2. **External Adult Blocklist Sync (Priority 10)**
   - Fetch and cache external hosts/domain lists over HTTPS (with presets like StevenBlack Porn Hosts and OISD NSFW Small, or any custom HTTPS URL), chunked into DNR rules and auto-refreshed every 24 hours.
3. **Global Custom Blocklists (Priority 10)**
   - Create, toggle, edit, and delete website categories (e.g., Social Media, Gaming, Entertainment) synced to `chrome.declarativeNetRequest.updateDynamicRules()`.
4. **BYOK AI Goal Focus Mode & Timer (Priority 5)**
   - **Supported Providers:** Google Gemini, OpenAI, or any Custom OpenAI-Compatible endpoint (e.g., OpenRouter, local Ollama/LM Studio).
   - **Local Fallback:** Works offline without an API key using a built-in keyword-tokenizer fallback.
   - **Semantic Page Guard:** During an active focus cycle, `tagChecker.ts` scans unapproved pages for your goal's `semanticTags`. If **2 or more** tags match, the domain is promoted for the session; otherwise, you are redirected to `blocked.html`.
   - **Permanent Exceptions:** `youtube.com` and `google.com` remain accessible during focus sessions (unless blocked by a Priority 10 rule).
5. **Gamified Focus Analytics & Editorial Light/Dark UI**
   - Tracks focus minutes, completion rate, blocked attempts, and XP/Levels.
   - Switch between **Light Mode** (warm off-white & ink black) and **Dark Mode** (obsidian black & yellow) across the Popup, Dashboard, and Blocked page.

---

## Tech Stack

- **Chrome Extension Manifest V3** (`declarativeNetRequest`, `storage`, `alarms`, `tabs`)
- **React 18** + **TypeScript 5**
- **Vite 5** + **Tailwind CSS 3** + **Lucide Icons**

---

## Setup & Build

### Prerequisites
- Node.js 18+
- `pnpm` (or `npm`)

### Install & Build
```powershell
pnpm install
# If pnpm prompts for ignored build scripts, approve esbuild:
pnpm approve-builds

# Typecheck and build into dist/
pnpm run typecheck
pnpm run build
```

*(If using `npm`: `npm install`, `npm run typecheck`, `npm run build`.)*

---

## Load in Chrome

1. Open Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the generated **`dist/`** folder.
4. Pin **SAFE** from the Chrome toolbar puzzle icon.

---

## How to Use

### 1. Configure AI Provider (Optional)
1. Open the extension popup and click the **Settings (gear)** icon to open the **Dashboard**.
2. Go to the **AI & Strict Mode** tab.
3. Select **Google Gemini**, **OpenAI**, or **Custom OpenAI-Compatible** (for OpenRouter, set Custom Base URL to `https://openrouter.ai/api/v1`).
4. Paste your API key, click **Test Key**, and click **Save Settings**.
   - *Leave the API key blank to use the built-in local keyword-tokenizer fallback.*
5. Toggle **Strict Focus Mode** if you want to lock blocklist toggles during active focus sessions.

### 2. Manage Blocklists & External Adult Sync
1. Open the **Blocklists** tab in the Dashboard.
2. Under **External Adult Blocklist Sync**, choose a preset or enter an HTTPS hosts/domain list URL and click **Sync Now**.
3. Add or toggle custom categories and domains below. All Priority 10 rules override Focus allowlists.

### 3. Start a Focus Cycle
1. Click the **SAFE** icon in your Chrome toolbar.
2. Enter your **Focus Mission** (e.g., *"Learn TypeScript and Chrome MV3 APIs"*).
3. Choose a **Duration** (`15m`, `25m`, `45m`, `60m`, or custom) and click **Start Focus**.
4. A live circular countdown tracks your remaining time and active semantic tags. Ending early or completing the cycle automatically clears all session DNR rules and logs your XP in **Analytics**.

---

## DNR Priority Architecture

| Layer | Type | Priority | Rule ID Range |
| --- | --- | --- | --- |
| Permanent Adult Shield + SafeSearch | Static (`public/rules/adult_rules.json`) | `10` | `1 – 999` |
| Global Custom Blocklists | Dynamic (`updateDynamicRules`) | `10` | `1000 – 9999` |
| AI Focus Session Allowlist | Session (`updateSessionRules`) | `5` | `10000 – 19999` |
| External Adult Blocklist Sync | Dynamic (`updateDynamicRules`) | `10` | `20000 – 29999` |

Priority 10 rules **always** take precedence over Priority 5 session allow rules.

---

## Privacy & Security

- **100% Local Storage:** All settings, API keys, blocklists, session logs, and cached domains are stored locally in `chrome.storage.local`. There is no backend server or telemetry.
- **Direct Provider Calls:** Your API key is only sent directly to the AI endpoint you configure (HTTPS enforced for remote custom endpoints).
- **Hardened Messaging:** Privileged background actions reject messages from content scripts and external senders.

See [AGENT.md](AGENT.md) for detailed developer maintenance notes.
