import { GoogleGenerativeAI } from "@google/generative-ai";

const MODEL_NAME = "gemini-2.0-flash";

let client: GoogleGenerativeAI | null = null;

function getClient(): GoogleGenerativeAI {
  if (!client) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured");
    }
    client = new GoogleGenerativeAI(apiKey);
  }
  return client;
}

export interface GenerateJsonOptions {
  prompt: string;
  repairPrompt?: string;
  temperature?: number;
}

export async function generateJson<T>(options: GenerateJsonOptions): Promise<string> {
  const genAI = getClient();
  const model = genAI.getGenerativeModel({
    model: MODEL_NAME,
    generationConfig: {
      temperature: options.temperature ?? 0.2,
      responseMimeType: "application/json",
    },
  });

  const startTime = Date.now();
  const logMeta = {
    model: MODEL_NAME,
    promptLength: options.prompt.length,
    durationMs: 0,
  };

  try {
    const result = await model.generateContent(options.prompt);
    const text = result.response.text();
    logMeta.durationMs = Date.now() - startTime;

    if (process.env.DEBUG_AI === "true") {
      console.log("[AI] Response:", { ...logMeta, responseLength: text.length });
    } else {
      console.log("[AI] Request completed:", logMeta);
    }

    return text;
  } catch (error) {
    logMeta.durationMs = Date.now() - startTime;
    console.error("[AI] Request failed:", logMeta, error instanceof Error ? error.message : "unknown");
    throw new Error("AI service temporarily unavailable");
  }
}

export async function generateJsonWithRetry<T>(
  options: GenerateJsonOptions & {
    validate: (data: unknown) => T;
  }
): Promise<T> {
  const raw = await generateJson(options);

  try {
    const parsed = JSON.parse(raw);
    return options.validate(parsed);
  } catch {
    if (!options.repairPrompt) {
      throw new Error("AI output validation failed");
    }

    const repairResult = await generateJson({
      prompt: options.repairPrompt.replace("{{INVALID_OUTPUT}}", raw),
      temperature: 0.1,
    });

    const repaired = JSON.parse(repairResult);
    return options.validate(repaired);
  }
}
