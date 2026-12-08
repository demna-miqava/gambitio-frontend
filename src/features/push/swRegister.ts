/**
 * Registers Gambitio's service worker on startup in production builds so
 * offline caching (Stockfish WASM, sounds, app shell) warms up automatically
 * without waiting for push notifications to be enabled.
 */
export const registerOfflineServiceWorker = () => {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  // Avoid intercepting Vite HMR in local dev unless already registered for push
  if (import.meta.env.DEV) return;
  const register = () => {
    void navigator.serviceWorker.register("/sw.js").catch(() => {});
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
};
