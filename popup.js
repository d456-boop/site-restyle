const { PREFIX, ALL, RANGES, TONES, PRESETS, candidates, pick, siteKey, normalise, isDefault, preset, encode, decode, describe, effective, inherited, choose } = globalThis.Restyle;
const $ = (id) => document.getElementById(id);
const sliders = TONES;
const selects = ["dark", "textCase"];
let tab;
let hostname;
let key;
let site;
let everywhere = false;
let other;

const save = () => {
  const name = everywhere ? ALL : PREFIX + key;
  return isDefault(site) ? chrome.storage.local.remove(name) : chrome.storage.local.set({ [name]: normalise(site) });
};

const change = (patch) => {
  site = everywhere ? { ...site, ...patch } : choose(other, site, patch);
  render();
  return save();
};

const render = () => {
  const shown = everywhere ? site : effective(other, site);
  const added = everywhere ? "" : describe(inherited(other, site));
  $("site").textContent = everywhere ? "All sites" : key;
  $("scope-site").setAttribute("aria-pressed", String(!everywhere));
  $("scope-all").setAttribute("aria-pressed", String(everywhere));
  for (const el of document.querySelectorAll(".site-only")) el.hidden = everywhere;
  $("note").textContent = everywhere
    ? "Used on every site. A site's own settings win."
    : added !== "No changes"
      ? `From All sites: ${added}.`
      : "";
  $("reset").textContent = everywhere ? "Reset all sites style" : "Reset site";
  $("editor").classList.toggle("off", !site.enabled);
  for (const id of ["enabled", "subdomains"]) $(id).checked = site[id];
  for (const id of sliders) {
    $(id).value = shown[id];
    $(id).nextElementSibling.textContent = id === "hue" ? `${shown[id]}°` : `${shown[id]}%`;
  }
  for (const id of selects) $(id).value = shown[id];
  for (const button of $("presets").children) {
    const look = preset(button.textContent);
    button.setAttribute("aria-pressed", String(TONES.every((tone) => shown[tone] === look[tone])));
  }
  for (const id of ["font", "css"]) if (document.activeElement !== $(id)) $(id).value = shown[id];
  $("reset").disabled = isDefault(site);
  $("zaps").replaceChildren(
    ...site.zaps.map((zap) => {
      const item = document.createElement("li");
      const name = document.createElement("code");
      const button = document.createElement("button");
      name.textContent = zap;
      name.title = zap;
      button.textContent = "Show";
      button.className = "quiet";
      button.setAttribute("aria-label", `Show ${zap} again`);
      button.addEventListener("click", () => change({ zaps: site.zaps.filter((other) => other !== zap) }));
      item.append(name, button);
      return item;
    }),
  );
};

const ensureContentScript = () =>
  chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["lib.js", "content.js"] });

const load = async () => {
  const stored = await chrome.storage.local.get([ALL, ...candidates(hostname).map((name) => PREFIX + name)]);
  key = pick(hostname, stored) ?? siteKey(hostname);
  const mine = normalise(stored[PREFIX + key]);
  const all = normalise(stored[ALL]);
  [site, other] = everywhere ? [all, mine] : [mine, all];
  const shown = everywhere ? site : effective(other, site);
  $("css").value = site.css;
  $("font").value = shown.font;
  $("advanced").open = Boolean(site.css);
  $("fine").open = !Object.keys(PRESETS).some((name) => TONES.every((tone) => shown[tone] === preset(name)[tone]));
  $("share-note").textContent = "";
  render();
};

const start = async () => {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const url = new URL(tab.url);
    if (!/^https?:$/.test(url.protocol)) throw new Error("unsupported");
    await ensureContentScript();
    hostname = url.hostname;
  } catch {
    $("unavailable").hidden = false;
    return;
  }
  for (const id of sliders) [$(id).min, $(id).max] = RANGES[id];
  for (const id of ["enabled", "subdomains"]) $(id).addEventListener("change", () => change({ [id]: $(id).checked }));
  for (const id of sliders) $(id).addEventListener("input", () => change({ [id]: Number($(id).value) }));
  for (const id of ["font", "css"]) $(id).addEventListener("input", () => change({ [id]: $(id).value }));
  for (const id of selects) $(id).addEventListener("change", () => change({ [id]: $(id).value }));
  $("presets").append(
    ...Object.keys(PRESETS).map((name) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = name;
      button.addEventListener("click", () => change(preset(name)));
      return button;
    }),
  );
  for (const [id, value] of [["scope-site", false], ["scope-all", true]]) {
    $(id).addEventListener("click", () => {
      everywhere = value;
      load();
    });
  }
  $("copy").addEventListener("click", async () => {
    await navigator.clipboard.writeText(encode(everywhere ? site : effective(other, site)));
    $("share-note").textContent = "Copied. Paste it to anyone who has Site Restyle.";
  });
  let trusted = "";
  $("paste").addEventListener("submit", (event) => {
    event.preventDefault();
    const text = $("code").value.trim();
    const look = decode(text);
    if (!look) {
      $("share-note").textContent = "That isn't a Site Restyle code. It should start with restyle1:";
      return;
    }
    if (look.css && trusted !== text) {
      trusted = text;
      $("share-note").textContent = "This code includes custom CSS, which can load things from other sites. Click Apply again if you trust who sent it.";
      return;
    }
    if (everywhere) look.zaps = [];
    $("css").value = look.css;
    $("font").value = look.font;
    $("code").value = "";
    $("share-note").textContent = "Applied.";
    change({ ...look, enabled: true, subdomains: site.subdomains });
  });
  $("manage").addEventListener("click", () => chrome.runtime.openOptionsPage());
  $("reset").addEventListener("click", () => {
    $("css").value = "";
    $("font").value = "";
    site = normalise({});
    render();
    save();
    $("font").value = everywhere ? "" : effective(other, site).font;
  });
  $("pick").addEventListener("click", async () => {
    await chrome.tabs.sendMessage(tab.id, { type: "pick" });
    window.close();
  });
  await load();
  $("editor").hidden = false;
};

start();
