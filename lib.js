globalThis.Restyle ??= (() => {
  const PREFIX = "site:";
  const ALL = "all";
  const DARK = ["off", "on", "system", "flip"];
  const CASES = ["none", "lowercase", "uppercase", "capitalize"];
  const CODE = "restyle1:";
  const RANGES = {
    brightness: [50, 150, 100],
    contrast: [50, 150, 100],
    saturation: [0, 200, 100],
    hue: [0, 360, 0],
    warmth: [0, 100, 0],
  };
  const TONES = Object.keys(RANGES);
  const LOOK = ["dark", "textCase", "font", ...TONES];
  const PRESETS = {
    Normal: {},
    Dim: { brightness: 80, contrast: 95 },
    Warm: { warmth: 35, brightness: 95 },
    Gray: { saturation: 0 },
    Bold: { contrast: 120, saturation: 130 },
  };
  const MEDIA = "img, video, canvas, iframe, embed, object";
  const KEEP_FONT =
    'i, svg, svg *, pre, pre *, code, kbd, samp, [class*="icon" i], [class*="symbol" i], [class^="fa-"], [class*=" fa-"], [aria-hidden="true"]';

  const siteKey = (hostname) => hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");

  const candidates = (hostname) => {
    const key = siteKey(hostname);
    if (/^[\d.]+$/.test(key) || key.includes(":")) return [key];
    const parts = key.split(".");
    return parts.map((_, i) => parts.slice(i).join("."));
  };

  const pick = (hostname, stored) => {
    const [own, ...parents] = candidates(hostname);
    if (stored[PREFIX + own]) return own;
    return parents.find((key) => stored[PREFIX + key]?.subdomains) ?? null;
  };

  const number = (value, [min, max, fallback]) => {
    const n = Number(value);
    return value === null || value === "" || !Number.isFinite(n) ? fallback : Math.min(max, Math.max(min, n));
  };

  const normalise = (raw) => {
    const r = raw && typeof raw === "object" ? raw : {};
    const out = {
      enabled: r.enabled !== false,
      subdomains: r.subdomains === true,
      dark: DARK.includes(r.dark) ? r.dark : r.flip === true ? "flip" : "off",
      textCase: CASES.includes(r.textCase) ? r.textCase : "none",
      font: typeof r.font === "string" ? r.font.replace(/["'\\{};<>]/g, "").trim().slice(0, 80) : "",
      zaps: Array.isArray(r.zaps) ? [...new Set(r.zaps.filter((z) => typeof z === "string" && z && !/[{}]|\/\*/.test(z)))] : [],
      css: typeof r.css === "string" ? r.css : "",
      own: Array.isArray(r.own) ? LOOK.filter((name) => r.own.includes(name)) : [],
    };
    for (const name of Object.keys(RANGES)) out[name] = number(r[name] ?? null, RANGES[name]);
    return out;
  };

  const isDefault = (raw) => JSON.stringify(normalise(raw)) === JSON.stringify(normalise({}));

  const inherits = (site, name) => site[name] === normalise({})[name] && !site.own.includes(name);

  const effective = (everywhere, own) => {
    const all = normalise(everywhere);
    const site = normalise(own);
    if (!all.enabled) return site;
    return { ...site, ...Object.fromEntries(LOOK.filter((name) => inherits(site, name)).map((name) => [name, all[name]])) };
  };

  const inherited = (everywhere, own) => {
    const all = normalise(everywhere);
    const site = normalise(own);
    if (!all.enabled) return normalise({});
    return normalise({ css: all.css, ...Object.fromEntries(LOOK.filter((name) => inherits(site, name)).map((name) => [name, all[name]])) });
  };

  const choose = (everywhere, own, patch) => {
    const all = normalise(everywhere);
    const blank = normalise({});
    const site = { ...own, ...patch };
    const kept = new Set(own.own);
    for (const name of LOOK) {
      if (!(name in patch)) continue;
      if (all.enabled && patch[name] === blank[name] && all[name] !== blank[name]) kept.add(name);
      else kept.delete(name);
    }
    return { ...site, own: [...kept] };
  };

  const combine = (everywhere, own) => {
    const all = normalise(everywhere);
    const site = normalise(own);
    const blank = normalise({});
    if (!site.enabled) return { ...blank, enabled: false };
    if (!all.enabled) return site;
    const out = effective(all, site);
    out.css = [all.css, site.css].filter(Boolean).join("\n");
    return out;
  };

  const preset = (name) => Object.fromEntries(TONES.map((tone) => [tone, PRESETS[name][tone] ?? RANGES[tone][2]]));

  const encode = (raw) => {
    const { enabled, subdomains, own, ...look } = normalise(raw);
    const blank = normalise({});
    const kept = Object.fromEntries(Object.entries(look).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(blank[k])));
    const bytes = new TextEncoder().encode(JSON.stringify(kept));
    return CODE + btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };

  const decode = (text) => {
    const code = text.trim();
    if (!code.startsWith(CODE)) return null;
    try {
      const raw = atob(code.slice(CODE.length).replace(/-/g, "+").replace(/_/g, "/"));
      const look = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
      return look && typeof look === "object" && !Array.isArray(look) ? normalise(look) : null;
    } catch {
      return null;
    }
  };

  const describe = (raw) => {
    const s = normalise(raw);
    const parts = [];
    if (s.dark !== "off") parts.push("dark mode");
    if (TONES.some((tone) => s[tone] !== RANGES[tone][2])) parts.push("colors");
    if (s.font) parts.push(s.font);
    if (s.textCase !== "none") parts.push(s.textCase);
    if (s.zaps.length) parts.push(`${s.zaps.length} hidden`);
    if (s.css) parts.push("custom CSS");
    if (s.own.length) parts.push("skips some All sites styles");
    return parts.join(", ") || "No changes";
  };

  const fontStack = (font) =>
    /^(system-ui|sans-serif|serif|monospace)$/i.test(font) ? font.toLowerCase() : `"${font}", system-ui, sans-serif`;

  const buildCss = (raw, flip = normalise(raw).dark !== "off") => {
    const s = normalise(raw);
    if (!s.enabled) return "";
    const rules = [];
    const tone = [];
    if (s.brightness !== 100) tone.push(`brightness(${s.brightness}%)`);
    if (s.contrast !== 100) tone.push(`contrast(${s.contrast}%)`);
    if (s.saturation !== 100) tone.push(`saturate(${s.saturation}%)`);
    if (s.warmth !== 0) tone.push(`sepia(${s.warmth}%)`);
    if (s.hue % 360 !== 0) tone.push(`hue-rotate(${s.hue}deg)`);
    const FLIP = "invert(1) hue-rotate(180deg)";
    const UNFLIP = "hue-rotate(180deg) invert(1)";
    const all = [...(flip ? [FLIP] : []), ...tone].join(" ");
    if (all) {
      const top = ":is(:fullscreen, dialog:modal, :popover-open):not([data-site-restyle])";
      rules.push(`html, ${top} { filter: ${all} !important; }`);
    }
    if (flip) {
      rules.push(`html[data-site-restyle-blank] { background-color: Canvas !important; }`);
      rules.push(`:is(${MEDIA}) { filter: ${UNFLIP} !important; }`);
      rules.push(`:is(${MEDIA}):fullscreen:not([data-site-restyle]) { filter: ${tone.join(" ") || "none"} !important; }`);
    }
    if (s.font) {
      rules.push(`:not(:is(${KEEP_FONT})):not([data-site-restyle]) { font-family: ${fontStack(s.font)} !important; }`);
    }
    if (s.textCase !== "none") {
      rules.push(`:not(:is(${KEEP_FONT}, input, textarea)):not([data-site-restyle]) { text-transform: ${s.textCase} !important; }`);
    }
    for (const zap of s.zaps) rules.push(`${zap} { display: none !important; }`);
    return rules.join("\n");
  };

  return { PREFIX, ALL, RANGES, TONES, PRESETS, combine, effective, inherited, choose, preset, encode, decode, describe, siteKey, candidates, pick, normalise, isDefault, buildCss };
})();
