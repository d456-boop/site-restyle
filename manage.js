const { PREFIX, ALL, normalise, isDefault, describe } = globalThis.Restyle;
const $ = (id) => document.getElementById(id);
const isEntry = (name) => name === ALL || /^site:[a-z0-9.\-:[\]_]+$/.test(name);

const entries = async () =>
  Object.entries(await chrome.storage.local.get())
    .filter(([name]) => isEntry(name))
    .sort(([a], [b]) => (a === ALL ? -1 : b === ALL ? 1 : a.localeCompare(b)));

const render = async () => {
  const list = await entries();
  $("empty").hidden = list.length > 0;
  $("export").disabled = list.length === 0;
  $("sites").replaceChildren(
    ...list.map(([name, raw]) => {
      const site = normalise(raw);
      const label = name === ALL ? "All sites" : name.slice(PREFIX.length);
      const item = document.createElement("li");
      const who = document.createElement("div");
      const title = document.createElement("strong");
      const detail = document.createElement("span");
      const toggle = document.createElement("label");
      const box = document.createElement("input");
      const remove = document.createElement("button");
      who.className = "who";
      title.textContent = label;
      detail.textContent = describe(site) + (site.subdomains ? ", with subdomains" : "");
      who.append(title, detail);
      toggle.className = "switch";
      box.type = "checkbox";
      box.checked = site.enabled;
      box.setAttribute("aria-label", `Use on ${label}`);
      box.addEventListener("change", () => chrome.storage.local.set({ [name]: { ...site, enabled: box.checked } }));
      toggle.append(box, "On");
      remove.className = "quiet";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${label}`);
      remove.addEventListener("click", async () => {
        await chrome.storage.local.remove(name);
        const undo = document.createElement("button");
        undo.className = "quiet";
        undo.textContent = "Undo";
        undo.addEventListener("click", async () => {
          await chrome.storage.local.set({ [name]: raw });
          $("status").textContent = `${label} is back.`;
        });
        $("status").replaceChildren(`Removed ${label}. `, undo);
      });
      item.append(who, toggle, remove);
      return item;
    }),
  );
};

$("export").addEventListener("click", async () => {
  const sites = Object.fromEntries(await entries());
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify({ siteRestyle: 1, sites }, null, 2)], { type: "application/json" }));
  link.download = "site-restyle-backup.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
});
$("import").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async () => {
  const [file] = $("file").files;
  $("file").value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data?.siteRestyle !== 1 || !data.sites || typeof data.sites !== "object") throw new Error("format");
    const good = Object.entries(data.sites).filter(([name, raw]) => isEntry(name) && !isDefault(raw));
    await chrome.storage.local.set(Object.fromEntries(good.map(([name, raw]) => [name, normalise(raw)])));
    $("status").textContent = `Restored ${good.length} ${good.length === 1 ? "entry" : "entries"}. Sites that weren't in the backup are unchanged.`;
  } catch {
    $("status").textContent = "That file isn't a Site Restyle backup. Nothing was changed.";
  }
});
chrome.storage.onChanged.addListener((_changes, area) => area === "local" && render());
render();
