import { api } from "./lib.js";

const params = new URLSearchParams(location.search);
const site = params.get("site") || "";
const $ = (id) => document.getElementById(id);

$("site").textContent = site;
chrome.storage.local.get(["lastConfig"]).then(({ lastConfig }) => {
  if (lastConfig && lastConfig.focus) $("intention").textContent = `You are focusing on: ${lastConfig.focus.intention}`;
});

const CHOICES = [
  ["BOREDOM", "Bored / the task felt hard"],
  ["THOUGHT", "A thought popped up"],
  ["FATIGUE", "Tired"],
  ["SOCIAL_MEDIA", "Habit - automatic"],
  ["NOTIFICATION", "A notification"],
  ["OTHER", "Something else"],
];
for (const [code, text] of CHOICES) {
  const b = document.createElement("button");
  b.textContent = text;
  b.addEventListener("click", async () => {
    try {
      await api("/extension/distractions", {
        method: "POST",
        body: { category: code, actedOn: false, minutesLost: 0, note: `Opened ${site}`.slice(0, 300) },
      });
    } catch (e) { /* capturing is best-effort */ }
    $("chips").hidden = true;
    $("thanks").hidden = false;
  });
  $("chips").appendChild(b);
}

$("back").addEventListener("click", () => {
  if (history.length > 1) history.back();
  else window.close();
});

$("need").addEventListener("click", () => {
  $("override").hidden = false;
  $("reason").focus();
});

$("override").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("error").hidden = true;
  try {
    await api("/extension/overrides", { method: "POST", body: { pattern: site, reason: $("reason").value.trim(), minutes: Number($("minutes").value) } });
    await chrome.runtime.sendMessage({ type: "refresh" });
    location.href = `https://${site}`;
  } catch (err) {
    $("error").textContent = String(err.message || err);
    $("error").hidden = false;
  }
});
