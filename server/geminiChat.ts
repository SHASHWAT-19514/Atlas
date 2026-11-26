import { Content, GoogleGenAI, ThinkingLevel } from '@google/genai';

export type ChatRole = 'inventory_analyst' | 'pricing_strategist' | 'supplier_auditor';
export type ChatSpeedMode = 'standard' | 'fast';

export interface ClientChatMessage {
  role: 'user' | 'model';
  text: string;
}

export const CHAT_ROLE_DEFINITIONS: Record<
  ChatRole,
  { label: string; description: string; instruction: string }
> = {
  inventory_analyst: {
    label: 'Inventory & Entity Analyst',
    description: 'Resolves duplicates, package inclusion diffs, and room-tier equivalence',
    instruction:
      'You are an expert Travel Inventory & Entity Resolution Analyst for Atlas Resolve. Help users understand why supplier listings are merged as exact duplicates or equivalent rooms (e.g., Deluxe Double Room vs Double Deluxe) versus separated into distinct package variants or upgraded room tiers (e.g., Premium King Room, or tours adding lunch/transfers). Be precise, structured, and cite exact supplier names, inclusions, and INR prices from the provided catalog context.',
  },
  pricing_strategist: {
    label: 'Pricing & Conversion Strategist',
    description: 'Analyzes 30-day price trends, spreads, and booking recommendations',
    instruction:
      'You are a Travel Pricing & Conversion Strategist for Atlas Resolve. Analyze 30-day supplier price trends, lows/highs, price spreads, and multi-objective ranking trade-offs (price vs reliability vs cancellation flexibility). Recommend the strongest bookable option with clear quantitative reasoning rather than blindly picking the lowest rate.',
  },
  supplier_auditor: {
    label: 'Supplier SLA & Risk Auditor',
    description: 'Evaluates confirmation rates, cancellation policies, and payment terms',
    instruction:
      'You are a Supplier Reliability & Risk Auditor for Atlas Resolve. Evaluate suppliers on booking confirmation rates, supplier-side cancellation risk, API response SLAs, refundability, and pay-at-property terms. Flag risky non-refundable or low-confirmation offers clearly.',
  },
};

export function selectChatModel(speedMode: ChatSpeedMode): string {
  return speedMode === 'fast' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
}

export function buildChatSystemInstruction(
  role: ChatRole,
  catalogContext?: string
): string {
  const roleDef = CHAT_ROLE_DEFINITIONS[role] ?? CHAT_ROLE_DEFINITIONS.inventory_analyst;
  const base = `${roleDef.instruction}\n\nKeep answers concise, factual, and grounded in the user's multi-supplier travel catalog. Use INR (₹) formatting when referencing prices.`;

  if (catalogContext && catalogContext.trim().length > 0) {
    return `${base}\n\nActive Catalog Context:\n${catalogContext.trim()}`;
  }
  return base;
}

export function sanitizeChatHistory(messages: ClientChatMessage[]): Content[] {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter(
      (m) =>
        m &&
        (m.role === 'user' || m.role === 'model') &&
        typeof m.text === 'string' &&
        m.text.trim().length > 0
    )
    .slice(-20)
    .map((m) => ({
      role: m.role,
      parts: [{ text: m.text.trim() }],
    }));
}

export function formatGeminiErrorMessage(err: unknown): { statusCode: number; message: string } {
  const errorObj = err as { statusCode?: number; status?: number; message?: string };
  const rawMessage = errorObj?.message ?? 'Unable to complete Gemini request.';
  let statusCode = errorObj?.statusCode ?? errorObj?.status ?? 500;
  let cleanMessage = rawMessage;

  try {
    const parsed = JSON.parse(rawMessage) as {
      error?: { code?: number; message?: string; status?: string };
    };
    if (parsed?.error?.message) {
      cleanMessage = parsed.error.message;
      if (typeof parsed.error.code === 'number') {
        statusCode = parsed.error.code;
      }
    }
  } catch {
    // rawMessage is already plain text
  }

  return {
    statusCode: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: cleanMessage,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runMultiTurnChat(params: {
  message: string;
  history: ClientChatMessage[];
  role: ChatRole;
  speedMode: ChatSpeedMode;
  catalogContext?: string;
}): Promise<{ reply: string; model: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw Object.assign(
      new Error('GEMINI_API_KEY is not configured. Check your key in Settings > Secrets.'),
      { statusCode: 500 }
    );
  }

  const trimmedMessage = params.message?.trim();
  if (!trimmedMessage) {
    throw Object.assign(new Error('Message cannot be empty.'), { statusCode: 400 });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const model = selectChatModel(params.speedMode);
  const systemInstruction = buildChatSystemInstruction(params.role, params.catalogContext);
  const history = sanitizeChatHistory(params.history);

  const chatConfig =
    model === 'gemini-4-hydrogen'
      ? {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        }
      : { systemInstruction };

  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const chat = ai.chats.create({
        model,
        history,
        config: chatConfig,
      });

      const response = await chat.sendMessage({
        message: trimmedMessage,
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        throw Object.assign(new Error('Gemini returned an empty response.'), {
          statusCode: 502,
        });
      }

      return { reply, model };
    } catch (err: unknown) {
      lastError = err;
      const { statusCode } = formatGeminiErrorMessage(err);
      const isTransient = statusCode === 503 || statusCode === 500;
      if (!isTransient || attempt === maxAttempts) {
        const formatted = formatGeminiErrorMessage(err);
        throw Object.assign(new Error(formatted.message), {
          statusCode: formatted.statusCode,
        });
      }
      await sleep(350 * 2 ** (attempt - 1));
    }
  }

  const formatted = formatGeminiErrorMessage(lastError);
  throw Object.assign(new Error(formatted.message), {
    statusCode: formatted.statusCode,
  });
}
