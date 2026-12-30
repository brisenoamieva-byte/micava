/**
 * Kimi web search for price, consensus, and label enrichment.
 * Moonshot retired builtin `$web_search` on /v1/chat/completions.
 * We search with POST /v1/tools/search, then ask the model for JSON once.
 * This account is limited to a few chat requests per minute, so chat calls
 * run one at a time.
 */

import {
  addKimiUsage,
  KIMI_API_TEMPERATURE,
  parseKimiUsage,
  type KimiTokenUsage,
} from "@/lib/kimi-usage";

const KIMI_BASE = "https://api.moonshot.ai/v1";

type KimiMessage = {
  role: string;
  content?: string | null | unknown;
};

type KimiChatResponse = {
  choices?: Array<{ message?: KimiMessage }>;
  error?: { message?: string };
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
};

let chatQueue: Promise<void> = Promise.resolve();

function enqueueChat<T>(task: () => Promise<T>): Promise<T> {
  const run = chatQueue.then(task, task);
  chatQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function publicSearchError(status: number, message: string | undefined): string {
  if (status === 429 || /rate limit/i.test(message ?? "")) {
    return "La búsqueda está saturada. Espera un momento.";
  }
  return "No se pudo completar la búsqueda.";
}

async function kimiRequest(
  apiKey: string,
  body: Record<string, unknown>
): Promise<KimiChatResponse> {
  return enqueueChat(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(`${KIMI_BASE}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const rawText = await res.text();
      let payload: KimiChatResponse;
      try {
        payload = JSON.parse(rawText) as KimiChatResponse;
      } catch {
        throw new Error("La respuesta no se pudo leer.");
      }
      if (res.ok) return payload;
      if (res.status === 429 && attempt < 2) {
        await sleep(21_000);
        continue;
      }
      throw new Error(publicSearchError(res.status, payload.error?.message));
    }
    throw new Error("La búsqueda está saturada. Espera un momento.");
  });
}

function messageText(message: KimiMessage | undefined): string | null {
  if (!message) return null;
  const content =
    typeof message.content === "string" ? message.content.trim() : "";
  return content || null;
}

async function runWebSearch(apiKey: string, query: string): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${KIMI_BASE}/tools/search`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text_query: query,
        limit: 5,
        timeout_seconds: 20,
      }),
    });
    const rawText = await res.text();
    if (res.status === 429 && attempt < 2) {
      await sleep(21_000);
      continue;
    }
    if (!res.ok) {
      return JSON.stringify({
        error: `search_failed_${res.status}`,
        search_results: [],
      });
    }
    try {
      const payload = JSON.parse(rawText) as {
        search_results?: Array<{
          title?: string;
          url?: string;
          site_name?: string;
          snippet?: string;
          date?: string;
        }>;
      };
      const results = (payload.search_results ?? []).slice(0, 5).map((hit) => ({
        title: hit.title ?? "",
        url: hit.url ?? "",
        site: hit.site_name ?? "",
        snippet: hit.snippet ?? "",
        date: hit.date ?? "",
      }));
      return JSON.stringify({ search_results: results });
    } catch {
      return JSON.stringify({ error: "search_unreadable", search_results: [] });
    }
  }
  return JSON.stringify({ error: "search_failed_429", search_results: [] });
}

export type WebHit = { title: string; url: string; snippet: string };

/** Search results as data. Null when the search failed, which is not "nothing found". */
export async function searchWebHits(apiKey: string, query: string): Promise<WebHit[] | null> {
  try {
    const raw = JSON.parse(await runWebSearch(apiKey, query.trim().slice(0, 300))) as {
      search_results: WebHit[];
      error?: string;
    };
    return raw.error ? null : raw.search_results;
  } catch {
    return null;
  }
}

export type KimiWebSearchResult = {
  content: string | null;
  usage: KimiTokenUsage | null;
  /** Set when the loop failed or exhausted without final text. */
  error?: string | null;
};

/**
 * Searches the web, then returns the model's final text.
 * Callers pass searchQuery so the lookup stays tied to this bottle.
 */
export async function kimiChatWithWebSearch(options: {
  apiKey: string;
  model: string;
  system: string;
  user: string;
  maxRounds?: number;
  maxTokens?: number;
  /** Query used for the public web search behind this answer. */
  searchQuery?: string;
  /** More queries whose results go into the same single model call. */
  extraSearchQueries?: string[];
}): Promise<KimiWebSearchResult> {
  const {
    apiKey,
    model,
    system,
    user,
    maxTokens = 2048,
    searchQuery,
    extraSearchQueries = [],
  } = options;

  const queries = [
    ...new Set(
      [searchQuery?.trim() || user, ...extraSearchQueries]
        .map((q) => q.trim().slice(0, 300))
        .filter(Boolean)
    ),
  ];
  let usage: KimiTokenUsage | null = null;

  try {
    const searches = await Promise.all(
      queries.map(async (query) => {
        const json = await runWebSearch(apiKey, query);
        return `Resultados de búsqueda web para «${query}»:\n${json}`;
      })
    );
    const payload = await kimiRequest(apiKey, {
      model,
      thinking: { type: "disabled" },
      temperature: KIMI_API_TEMPERATURE,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: `${user}

${searches.join("\n\n")}

Usa solo estos resultados. Responde AHORA con el JSON final pedido. Si no alcanzan para un dato fiable, usa null. No inventes. Sin markdown.`,
        },
      ],
    });
    usage = addKimiUsage(usage, parseKimiUsage(payload));
    const content = messageText(payload.choices?.[0]?.message);
    if (content) return { content, usage, error: null };
    return {
      content: null,
      usage,
      error: "La búsqueda se cerró sin un resultado.",
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Error en la búsqueda.";
    return { content: null, usage, error: msg };
  }
}
