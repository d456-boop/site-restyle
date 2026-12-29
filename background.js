importScripts("lib.js");
const { PREFIX, candidates, pick, siteKey, normalise, isDefault } = globalThis.Restyle;

chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" });

const toggle = async (address) => {
  const url = new URL(address);
  if (!/^https?:$/.test(url.protocol)) return;
  const stored = await chrome.storage.local.get(candidates(url.hostname).map((name) => PREFIX + name));
  const key = pick(url.hostname, stored) ?? siteKey(url.hostname);
  const site = normalise(stored[PREFIX + key]);
  site.enabled = !site.enabled;
  if (isDefault(site)) await chrome.storage.local.remove(PREFIX + key);
  else await chrome.storage.local.set({ [PREFIX + key]: site });
};
globalThis.toggleSite = toggle;

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "toggle-site" && tab?.url) toggle(tab.url);
});
