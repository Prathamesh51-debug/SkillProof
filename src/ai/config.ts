import type { LanguageModelCreateOptions } from "firebase/ai";

export const firebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim(),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim(),
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim(),
};
export const siteKey = import.meta.env.VITE_APPCHECK_SITE_KEY?.trim();
export const firebaseConfigured = Object.values(firebaseOptions).every(Boolean);
export const localDebug =
  import.meta.env.DEV &&
  import.meta.env.VITE_APPCHECK_LOCAL_DEBUG === "true" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
export const cloudConfigured =
  firebaseConfigured && Boolean(siteKey || localDebug);
export const cloudModel = "gemini-3.5-flash-lite";
export const textOnly: LanguageModelCreateOptions = {
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};
export async function deviceAvailability(): Promise<string> {
  const local = (
    globalThis as {
      LanguageModel?: {
        availability: (options: LanguageModelCreateOptions) => Promise<string>;
      };
    }
  ).LanguageModel;
  return (await local?.availability(textOnly)) ?? "unavailable";
}
