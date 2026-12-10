import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { config, geminiApiKey } from "./config.js";

const MIN_INTERVAL_MS = 4500;
let lastCall = 0;
let chain: Promise<void> = Promise.resolve();

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function chatModel(): ChatGoogleGenerativeAI {
  return new ChatGoogleGenerativeAI({
    apiKey: geminiApiKey(),
    model: config.chatModel,
    temperature: 0,
    maxRetries: 0,
  });
}

export async function invokeChat(
  messages: { role: "system" | "user"; content: string }[],
): Promise<string> {
  const run = chain.then(async () => {
    const wait = MIN_INTERVAL_MS - (Date.now() - lastCall);
    if (wait > 0) await delay(wait);
    let lastError: unknown;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      try {
        lastCall = Date.now();
        const response = await chatModel().invoke(messages);
        return String(response.content);
      } catch (error) {
        lastError = error;
        const message = error instanceof Error ? error.message : String(error);
        const retryIn = message.match(/retry in ([\d.]+)s/i);
        const waitMs = retryIn
          ? Math.ceil(Number(retryIn[1]) * 1000) + 750
          : Math.min(45_000, 4000 * 2 ** attempt);
        process.stderr.write(
          `chat retry ${attempt + 1}: ${message.slice(0, 160)}\nwaiting ${waitMs}ms\n`,
        );
        await delay(waitMs);
      }
    }
    throw lastError;
  });
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
