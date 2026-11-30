export type Theme = "light" | "dark";
const key = "skillproof-theme";
const changed = "skillproof-theme-change";
let preference: Theme | undefined;

function readPreference(): Theme | undefined {
  try {
    const value = localStorage.getItem(key);
    return value === "light" || value === "dark" ? value : undefined;
  } catch {
    return undefined;
  }
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  window.dispatchEvent(new Event(changed));
}

export function initializeTheme() {
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  const refresh = () =>
    apply(preference ?? (system.matches ? "dark" : "light"));
  preference = readPreference();
  refresh();
  system.addEventListener("change", refresh);
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) {
      preference = readPreference();
      refresh();
    }
  });
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function toggleTheme() {
  preference = currentTheme() === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(key, preference);
  } catch {
    // Appearance remains usable for this visit when storage is unavailable.
  }
  apply(preference);
}

export function subscribeTheme(listener: () => void) {
  window.addEventListener(changed, listener);
  return () => window.removeEventListener(changed, listener);
}
