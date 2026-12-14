# AGENT.md — SAFE Extension Architecture & Maintenance Guide

This file is the single source of truth for maintaining the **SAFE** Chrome Extension (Manifest V3, React, TypeScript, Vite, Tailwind CSS).

## 1. Directory Structure

```text
├── AGENT.md                          # Architecture & maintenance guide (this file)
├── package.json                      # Dependencies & build scripts
├── tsconfig.json                     # Strict TypeScript config (Chrome + Vite types)
├── vite.config.ts                    # Multi-entry Vite + Rollup build config
├── tailwind.config.js                # Tailwind CSS configuration
├── postcss.config.js                 # PostCSS plugins
├── popup.html                        # Extension Popup entry
├── dashboard.html                    # Full-page Dashboard entry
├── blocked.html                      # Redirect target for blocked pages
├── public/
│   ├── manifest.json                 # Manifest V3 configuration
│   ├── icons/                        # Extension icons (16, 48, 128 PNGs)
│   └── rules/
│       └── adult_rules.json          # Static DNR ruleset (Priority 10) + SafeSearch
└── src/
    ├── types/
    │   └── index.ts                  # Shared TypeScript types, DNR ID ranges, message types
    ├── services/
    │   ├── storage.ts                # chrome.storage.local CRUD helpers & defaults
    │   └── aiRuleGenerator.ts        # BYOK AI Rule Engine (Gemini, OpenAI, Custom, Local fallback)
    ├── background/
    │   └── background.ts             # MV3 Service Worker: alarms, DNR dynamic/session rules, messages
    ├── content/
    │   └── tagChecker.ts             # Standalone content script for semantic tag scanning
    ├── styles/
    │   └── index.css                 # Tailwind directives & base styles
    └── ui/
        ├── popup/
        │   ├── main.tsx
        │   └── PopupApp.tsx          # Goal input, timer, live countdown, quick blocklists
        ├── dashboard/
        │   ├── main.tsx
        │   ├── DashboardApp.tsx      # Tab shell (Analytics, Blocklists, BYOK & Strict Mode)
        │   └── components/
        │       ├── AnalyticsTab.tsx  # Focus session history & stats
        │       ├── BlocklistsTab.tsx # Custom blocklist categories CRUD
        │       └── SettingsTab.tsx   # BYOK provider, API key, model ID, Test Key, Strict Mode
        └── blocked/
            ├── main.tsx
            └── BlockedApp.tsx        # Block reason, active goal, remaining timer, allowed tags
```

## 2. Declarative Net Request (DNR) Priority & Rule ID Model

All `chrome.declarativeNetRequest` rules follow a strict priority and ID-range separation so static, dynamic, and session rules never collide:

| Layer | Storage / API | Priority | Rule ID Range | Purpose |
| --- | --- | --- | --- | --- |
| **Permanent Adult Shield** | Static (`public/rules/adult_rules.json`) | `10` | `1 – 999` | Blocks adult domains (`redirect` to `/blocked.html?reason=adult`) + SafeSearch query enforcement (`google`, `bing`, `duckduckgo`). Always enabled. |
| **Global Custom Blocklists** | Dynamic (`updateDynamicRules`) | `10` | `1000 – 9999` | User-editable categories (Social Media, Gaming, etc.) synced from `chrome.storage.local`. Redirects `main_frame` to `/blocked.html?reason=blocklist&category=<name>`. |
| **AI Focus Session Allowlist** | Session (`updateSessionRules`) | `5` | `10000 – 19999` | Active only during a Focus session. Permanent `allow` for `youtube.com` & `google.com`, plus AI-generated `allowedDomains`, `urlKeywords`, and dynamically promoted domains from `tagChecker.ts`. |
| **External Adult List Sync** | Dynamic (`updateDynamicRules`) | `10` | `20000 – 29999` | Optional external hosts/domain list fetched via HTTPS (`src/services/externalBlocklist.ts`), chunked into `requestDomains` rules, and refreshed every 24h via `chrome.alarms`. |

> **Important:** Because Adult Shield and Global Blocklists run at **Priority 10**, they ALWAYS override Priority 5 `allow` rules. Even if an AI rule or `youtube.com` exception exists at Priority 5, Priority 10 blocks take precedence.

## 3. Content Script (`tagChecker.ts`) & Off-Goal Enforcement

- `src/content/tagChecker.ts` MUST remain a standalone bundle with **zero runtime imports** (only `import type` is allowed) so Rollup emits a classic self-contained `dist/tagChecker.js` without ESM `import` statements.
- On `main_frame` load (`document_idle`), `tagChecker.ts` queries `background.ts` (`CHECK_URL_STATUS`).
- If a Focus session is active and the current hostname is NOT already approved by Priority 5 session rules (and not an extension page):
  - `tagChecker.ts` scans `<title>`, `<meta name="description">`, `<meta name="keywords">`, `<h1>–<h3>`, and the first ~3000 characters of visible `document.body.innerText`.
  - If **>= 2** `semanticTags` match (case-insensitive word/phrase match), it sends `PROMOTE_DOMAIN` to `background.ts`, which adds a Priority 5 `allow` session rule for that domain.
  - Otherwise, it sends `BLOCK_OFF_GOAL` (or redirects directly) to `blocked.html?reason=off_goal&url=<encoded>`.

## 4. BYOK AI Rule Engine (`src/services/aiRuleGenerator.ts`)

- API keys are stored strictly in `chrome.storage.local` (`aiSettings.apiKey`) and are only ever transmitted to the user's configured provider endpoint:
  - **Gemini**: `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` using `generationConfig.responseMimeType = "application/json"` and `responseSchema`.
  - **OpenAI**: `https://api.openai.com/v1/chat/completions` using `response_format: { type: "json_schema", json_schema: { name: "focus_rules", strict: true, schema: ... } }`.
  - **Custom OpenAI-Compatible**: User-supplied base URL + `/chat/completions` with `json_schema` (`strict: true`).
- System instructions use XML-structured `<role>` and `<rules>` tags.
- Universal output schema: `{ goalSummary: string, allowedDomains: string[], urlKeywords: string[], semanticTags: string[] }`.
- If no API key is configured (or if `useLocalFallback` is requested), a deterministic local keyword-tokenizer fallback generates domains, keywords, and semantic tags from the user's goal.

## 5. Build & Verification Commands

- Typecheck: `npm run typecheck`
- Production Build: `npm run build` (outputs loadable unpacked extension to `dist/`)
- Load in Chrome: `chrome://extensions` -> Enable Developer Mode -> Load Unpacked -> select `dist/`.
