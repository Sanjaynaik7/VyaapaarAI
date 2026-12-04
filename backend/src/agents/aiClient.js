import { GoogleGenerativeAI } from '@google/generative-ai';

let simulatedGeminiFailure = false;

export function setSimulatedGeminiFailure(flag) {
  simulatedGeminiFailure = Boolean(flag);
}

export function getAIConfigStatus() {
  const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
  return {
    hasGeminiKey: hasKey,
    isDemoMode: !hasKey,
    model: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
    simulatedFailureActive: simulatedGeminiFailure,
  };
}

export class AIProviderError extends Error {
  constructor(message, code = 'GEMINI_API_ERROR', recoverable = true) {
    super(message);
    this.name = 'AIProviderError';
    this.code = code;
    this.recoverable = recoverable;
  }
}

/**
 * Calls Google Gemini API with 1 automatic retry.
 * Respects simulatedGeminiFailure for demonstrating error handling and recovery.
 */
export async function generateWithGemini(prompt, { jsonMode = false } = {}) {
  if (simulatedGeminiFailure) {
    throw new AIProviderError(
      'Simulated Gemini API outage: upstream model endpoint returned 503 Service Unavailable.',
      'GEMINI_SIMULATED_FAILURE',
      true
    );
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { text: null, usedGemini: false, isDemoMode: true };
  }

  const modelName = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    ...(jsonMode ? { generationConfig: { responseMimeType: 'application/json' } } : {}),
  });

  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const result = await model.generateContent(prompt);
      const text = result.response.text();
      return { text, usedGemini: true, isDemoMode: false };
    } catch (err) {
      lastErr = err;
      if (attempt === 1) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }

  throw new AIProviderError(
    `Gemini API failed after retry: ${lastErr?.message || 'Unknown error'}`,
    'GEMINI_API_FAILURE',
    true
  );
}
