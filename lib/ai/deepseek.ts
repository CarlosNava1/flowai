 import OpenAI from "openai";

const apiKey =
  process.env.DEEPSEEK_API_KEY ?? "test-key";

export const deepseek = new OpenAI({
  apiKey,
  baseURL: "https://api.deepseek.com",
});

export const DEEPSEEK_MODEL =
  "deepseek-v4-flash";