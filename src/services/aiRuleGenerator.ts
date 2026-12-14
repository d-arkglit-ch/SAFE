import type { AIRulePayload, AIRuleResult, AISettings } from "../types";
import { DEFAULT_MODELS, getAISettings } from "./storage";

const SYSTEM_INSTRUCTIONS = `<role>
You are SAFE's BYOK AI Rule Engine. Your job is to translate a user's focus goal into deterministic network-allowlist rules and semantic page-verification tags.
</role>
<rules>
1. Produce a concise 1-sentence goalSummary describing the user's objective.
2. Provide 5 to 15 relevant allowedDomains as bare hostnames only (e.g. "developer.mozilla.org", "github.com", "stackoverflow.com") — no protocols, no paths, no wildcards. Never include adult sites or generic social media unless strictly required by the goal.
3. Provide 5 to 12 short lowercase urlKeywords that indicate an on-goal URL path or query (e.g. "typescript", "react", "docs", "tutorial").
4. Provide 8 to 16 lowercase semanticTags (single words or short 2-word phrases) that would appear in the title, headings, or body text of an on-goal webpage.
5. Return ONLY valid JSON matching the required schema.
</rules>`;

const UNIVERSAL_JSON_SCHEMA = {
  type: "object",
  properties: {
    goalSummary: {
      type: "string",
      description: "A concise 1-sentence summary of the user's focus goal.",
    },
    allowedDomains: {
      type: "array",
      items: { type: "string" },
      description: "Bare hostnames relevant to the goal, without protocols or paths.",
    },
    urlKeywords: {
      type: "array",
      items: { type: "string" },
      description: "Lowercase URL path/query keywords relevant to the goal.",
    },
    semanticTags: {
      type: "array",
      items: { type: "string" },
      description: "Lowercase topic keywords/phrases for page content matching.",
    },
  },
  required: ["goalSummary", "allowedDomains", "urlKeywords", "semanticTags"],
  additionalProperties: false,
} as const;

const GEMINI_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    goalSummary: {
      type: "STRING",
      description: "A concise 1-sentence summary of the user's focus goal.",
    },
    allowedDomains: {
      type: "ARRAY",
      items: { type: "STRING" },
      description: "Bare hostnames relevant to the goal, without protocols or paths.",
    },
    urlKeywords: {
      type: "ARRAY",
      items: { type: "STRING" },
      description: "Lowercase URL path/query keywords relevant to the goal.",
    },
    semanticTags: {
      type: "ARRAY",
      items: { type: "STRING" },
      description: "Lowercase topic keywords/phrases for page content matching.",
    },
  },
  required: ["goalSummary", "allowedDomains", "urlKeywords", "semanticTags"],
} as const;

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "how",
  "i", "in", "into", "is", "it", "learn", "learning", "make", "my", "need",
  "of", "on", "or", "project", "study", "studying", "the", "this", "to",
  "understand", "want", "with", "work", "working", "write", "writing",
]);

const TOPIC_DOMAIN_HINTS: Record<string, string[]> = {
  react: ["react.dev", "legacy.reactjs.org", "github.com", "stackoverflow.com"],
  typescript: ["typescriptlang.org", "github.com", "stackoverflow.com"],
  javascript: ["developer.mozilla.org", "javascript.info", "github.com"],
  python: ["docs.python.org", "pypi.org", "realpython.com", "github.com"],
  rust: ["doc.rust-lang.org", "crates.io", "github.com"],
  css: ["developer.mozilla.org", "tailwindcss.com", "css-tricks.com"],
  tailwind: ["tailwindcss.com", "github.com"],
  math: ["khanacademy.org", "wolframalpha.com", "brilliant.org", "wikipedia.org"],
  calculus: ["khanacademy.org", "tutorial.math.lamar.edu", "wolframalpha.com"],
  physics: ["khanacademy.org", "physicsclassroom.com", "wikipedia.org"],
  biology: ["khanacademy.org", "ncbi.nlm.nih.gov", "wikipedia.org"],
  chemistry: ["pubchem.ncbi.nlm.nih.gov", "khanacademy.org", "wikipedia.org"],
  research: ["scholar.google.com", "arxiv.org", "semanticscholar.org", "wikipedia.org"],
  paper: ["scholar.google.com", "arxiv.org", "semanticscholar.org"],
  design: ["figma.com", "dribbble.com", "developer.mozilla.org"],
  aws: ["docs.aws.amazon.com", "aws.amazon.com", "stackoverflow.com"],
  docker: ["docs.docker.com", "hub.docker.com", "github.com"],
  sql: ["postgresql.org", "dev.mysql.com", "sqlite.org", "stackoverflow.com"],
};

export function sanitizeDomain(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .split("?")[0]
    .split("#")[0]
    .trim();

  if (!cleaned || !cleaned.includes(".") || /\s/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function normalizePayload(payload: AIRulePayload): AIRulePayload {
  const domains = Array.from(
    new Set(
      (payload.allowedDomains ?? [])
        .map(sanitizeDomain)
        .filter((d): d is string => d !== null)
    )
  ).slice(0, 20);

  const urlKeywords = Array.from(
    new Set(
      (payload.urlKeywords ?? [])
        .map((k) => k.trim().toLowerCase())
        .filter((k) => k.length >= 2 && !/\s/.test(k))
    )
  ).slice(0, 15);

  const semanticTags = Array.from(
    new Set(
      (payload.semanticTags ?? [])
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length >= 2)
    )
  ).slice(0, 20);

  return {
    goalSummary:
      payload.goalSummary?.trim() || "Stay focused on the active goal.",
    allowedDomains: domains,
    urlKeywords,
    semanticTags,
  };
}

export function generateLocalFallbackRules(goal: string): AIRuleResult {
  const tokens = goal
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  const uniqueTokens = Array.from(new Set(tokens));
  const domainSet = new Set<string>([
    "wikipedia.org",
    "github.com",
    "stackoverflow.com",
    "developer.mozilla.org",
  ]);

  for (const token of uniqueTokens) {
    const hints = TOPIC_DOMAIN_HINTS[token];
    if (hints) {
      for (const domain of hints) domainSet.add(domain);
    }
  }

  const semanticTags = Array.from(
    new Set([...uniqueTokens, "documentation", "guide", "tutorial", "reference"])
  ).slice(0, 14);

  const urlKeywords = uniqueTokens.slice(0, 10);

  return {
    goalSummary: `Focus on: ${goal.trim()}`,
    allowedDomains: Array.from(domainSet),
    urlKeywords: urlKeywords.length > 0 ? urlKeywords : ["docs", "guide"],
    semanticTags,
    source: "local_fallback",
  };
}

async function callGemini(
  goal: string,
  settings: AISettings
): Promise<AIRulePayload> {
  const model = settings.modelId.trim() || DEFAULT_MODELS.gemini;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": settings.apiKey.trim(),
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTIONS }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: `Focus Goal: ${goal}` }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: GEMINI_RESPONSE_SCHEMA,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new Error(`Gemini API error (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Gemini returned an empty response.");
  }
  return JSON.parse(rawText) as AIRulePayload;
}

async function callOpenAICompatible(
  goal: string,
  settings: AISettings
): Promise<AIRulePayload> {
  const model =
    settings.modelId.trim() ||
    (settings.provider === "custom"
      ? DEFAULT_MODELS.custom
      : DEFAULT_MODELS.openai);

  const baseUrl =
    settings.provider === "custom"
      ? settings.customBaseUrl.trim().replace(/\/+$/, "")
      : "https://api.openai.com/v1";

  if (!baseUrl) {
    throw new Error("Custom OpenAI-compatible base URL is required.");
  }

  const isHttps = /^https:\/\//i.test(baseUrl);
  const isLocalHttp = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(
    baseUrl
  );
  if (!isHttps && !isLocalHttp) {
    throw new Error(
      "Custom Base URL must use HTTPS (or http://localhost / http://127.0.0.1 for local models)."
    );
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM_INSTRUCTIONS },
        { role: "user", content: `Focus Goal: ${goal}` },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "focus_rules",
          strict: true,
          schema: UNIVERSAL_JSON_SCHEMA,
        },
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new Error(
      `OpenAI-compatible API error (${response.status}): ${errText}`
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const rawText = data.choices?.[0]?.message?.content;
  if (!rawText) {
    throw new Error("Provider returned an empty response.");
  }
  return JSON.parse(rawText) as AIRulePayload;
}

export async function generateFocusRules(
  goal: string,
  overrideSettings?: AISettings
): Promise<AIRuleResult> {
  const settings = overrideSettings ?? (await getAISettings());
  const trimmedKey = settings.apiKey.trim();

  if (!trimmedKey) {
    return generateLocalFallbackRules(goal);
  }

  const payload =
    settings.provider === "gemini"
      ? await callGemini(goal, settings)
      : await callOpenAICompatible(goal, settings);

  return {
    ...normalizePayload(payload),
    source: "ai",
  };
}

export async function testAIConnection(
  settings: AISettings
): Promise<{ ok: boolean; message: string; sample?: AIRuleResult }> {
  if (!settings.apiKey.trim()) {
    return {
      ok: false,
      message: "Please enter an API key before testing.",
    };
  }
  try {
    const sample = await generateFocusRules(
      "Learn TypeScript and Chrome Manifest V3 APIs",
      settings
    );
    return {
      ok: true,
      message: `Connected! Generated ${sample.allowedDomains.length} domains and ${sample.semanticTags.length} semantic tags.`,
      sample,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}
