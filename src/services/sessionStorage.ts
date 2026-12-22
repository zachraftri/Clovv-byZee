export const useMockData = import.meta.env.VITE_USE_MOCK === "true";

export function readSessionValue(key: string) {
  if (!useMockData) return null;
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSessionValue(key: string, value: string) {
  if (!useMockData) return;
  try {
    sessionStorage.setItem(key, value);
  } catch {
    return;
  }
}

export function removeSessionValue(key: string) {
  if (!useMockData) return;
  try {
    sessionStorage.removeItem(key);
  } catch {
    return;
  }
}
