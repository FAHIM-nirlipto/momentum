import { settings } from "./lib.js";

const $ = (id) => document.getElementById(id);

async function render() {
  const s = await settings();
  $("serverUrl").value = s.serverUrl;
  $("token").value = s.token;
  const { lastConfig, lastError, lastSync, blockedNow } = await chrome.storage.local.get(["lastConfig", "lastError", "lastSync", "blockedNow"]);
  const status = $("status");
  status.textContent = "";
  const p = document.createElement("p");
  if (!s.token) {
    p.textContent = "Not connected yet. Add your server URL and extension token below.";
  } else if (lastError) {
    p.textContent = lastError === "BAD_TOKEN" ? "The token was rejected (revoked or mistyped)." : `Could not reach the server: ${lastError}`;
    p.className = "warn";
  } else if (lastConfig) {
    p.textContent = lastConfig.focus
      ? `${lastConfig.focus.status === "PAUSED" ? "Paused" : "Focusing"}: ${lastConfig.focus.intention}`
      : lastConfig.scheduleActive ? "A focus schedule is active." : "No focus session running.";
  }
  status.appendChild(p);
  if (lastSync) {
    const t = document.createElement("p");
    t.className = "hint";
    t.textContent = `Last sync ${new Date(lastSync).toLocaleTimeString()}${lastConfig && lastConfig.usageTracking ? " · usage tracking ON (listed sites only)" : ""}`;
    status.appendChild(t);
  }
  const ul = $("blocked");
  ul.textContent = "";
  for (const site of blockedNow || []) {
    const li = document.createElement("li");
    li.textContent = site;
    ul.appendChild(li);
  }
  if (!(blockedNow || []).length) {
    const li = document.createElement("li");
    li.className = "hint";
    li.textContent = "Nothing is blocked right now.";
    ul.appendChild(li);
  }
}

$("save").addEventListener("click", async () => {
  const serverUrl = $("serverUrl").value.trim().replace(/\/$/, "") || "http://localhost:8096";
  const token = $("token").value.trim();
  await chrome.storage.local.set({ serverUrl, token });
  $("save").textContent = "Connecting...";
  await chrome.runtime.sendMessage({ type: "refresh" });
  $("save").textContent = "Save & connect";
  render();
});

render();
