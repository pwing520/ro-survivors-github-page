// Fork-only: show the release version in the splash footer instead of the
// upstream bundle build stamp, so it stays aligned after Auto Sync updates.
(() => {
  const apply = async () => {
    try {
      const response = await fetch("./release.json", { cache: "no-store" });
      if (!response.ok) return;
      const { version } = await response.json();
      if (typeof version !== "string" || !version.trim()) return;
      const label = `v${version.trim()}`;
      const element = document.getElementById("sp-version");
      if (!element) return;
      const set = () => {
        if (element.textContent !== label) element.textContent = label;
      };
      set();
      new MutationObserver(set).observe(element, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    } catch {
      // Keep the upstream footer if release.json cannot be read.
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply, { once: true });
  } else {
    apply();
  }
})();
