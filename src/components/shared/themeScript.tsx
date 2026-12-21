import { preferencesStorageKey } from "@/stores/preferences";

/**
 * Runs before first paint so the persisted theme is applied without a flash.
 * It reads the same storage entry the preferences store writes. Dark is the
 * default whenever nothing is stored.
 */
const script = `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  preferencesStorageKey,
)})||"null");var t=(s&&s.state&&s.state.theme)||"dark";if(t==="system"){t=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"}if(t==="light"){document.documentElement.classList.add("light")}document.documentElement.dataset.theme=t}catch(e){}})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
