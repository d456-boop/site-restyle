(() => {
  if (globalThis.__siteRestyleLoaded) return;
  globalThis.__siteRestyleLoaded = true;

  const { PREFIX, ALL, candidates, pick, siteKey, normalise, combine, buildCss } = globalThis.Restyle;
  const host = location.hostname;
  const DARK_NOTE = `isdark:${siteKey(host)}`;
  const keys = [ALL, ...candidates(host).map((key) => PREFIX + key)];
  const systemDark = matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  const sheets = { rules: null, custom: null };
  let flipped = false;
  let current = null;
  let siteIsDark = false;

  const setSheet = (name, css) => {
    if (!css) {
      sheets[name]?.remove();
      sheets[name] = null;
      return;
    }
    if (!sheets[name]?.isConnected) {
      sheets[name] = document.createElement("style");
      sheets[name].dataset.siteRestyle = name;
      root.append(sheets[name]);
    }
    if (sheets[name].textContent !== css) sheets[name].textContent = css;
  };

  const markBlank = () => {
    root.removeAttribute("data-site-restyle-blank");
    if (!flipped) return;
    const clear = (el) => {
      if (!el) return true;
      const style = getComputedStyle(el);
      return /^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor) && style.backgroundImage === "none";
    };
    if (clear(root) && clear(document.body)) root.setAttribute("data-site-restyle-blank", "");
  };

  const parse = (color) => {
    const n = color.match(/[\d.]+/g)?.map(Number) ?? [];
    const scale = color.startsWith("color(srgb") ? 255 : 1;
    if (!/^(rgba?|color\(srgb)/.test(color) || n.length < 3) return null;
    return { light: ((0.299 * n[0] + 0.587 * n[1] + 0.114 * n[2]) * scale) / 255, alpha: n[3] ?? 1 };
  };

  const canvasIsDark = () => {
    const scheme = getComputedStyle(root).colorScheme;
    const declared = scheme === "normal" ? document.querySelector('meta[name="color-scheme"]')?.content ?? "" : scheme;
    return declared.includes("dark") && (!declared.includes("light") || systemDark.matches);
  };

  const looksDark = () => {
    const page = [document.body, root].filter(Boolean);
    const spots = [[0.5, 0.15], [0.5, 0.5], [0.5, 0.85], [0.08, 0.5], [0.92, 0.5]];
    const votes = spots.map(([x, y]) => {
      const stack = document.elementsFromPoint(innerWidth * x, innerHeight * y).filter((el) => !page.includes(el) && !el.matches("img, video, canvas, iframe, [data-site-restyle]"));
      for (const el of [...stack, ...page]) {
        const color = parse(getComputedStyle(el).backgroundColor);
        if (color && color.alpha > 0.5) {
          if (el === root && root.hasAttribute("data-site-restyle-blank")) break;
          return color.light < 0.4;
        }
      }
      return canvasIsDark();
    });
    return votes.filter(Boolean).length >= 3;
  };

  const wantsFlip = () => {
    if (!current?.enabled || current.dark === "off") return false;
    if (current.dark === "flip") return true;
    return !siteIsDark && (current.dark === "on" || systemDark.matches);
  };

  const apply = () => {
    flipped = wantsFlip();
    setSheet("rules", buildCss(current, flipped));
    setSheet("custom", current.enabled ? current.css : "");
    markBlank();
  };

  const remember = () => {
    if (!["on", "system"].includes(current.dark)) return;
    if (siteIsDark) chrome.storage.session.set({ [DARK_NOTE]: true }).catch(() => {});
    else chrome.storage.session.remove(DARK_NOTE).catch(() => {});
  };

  let first = true;

  const refresh = async () => {
    const stored = await chrome.storage.local.get(keys);
    const key = pick(host, stored);
    current = combine(stored[ALL], key && stored[PREFIX + key]);
    if (document.readyState !== "loading") siteIsDark = looksDark();
    apply();
    if (first && document.readyState !== "loading") remember();
    first = false;
  };

  const watch = () => {
    const recheck = () => {
      if (!current) return;
      if (Object.values(sheets).some((sheet) => sheet && !sheet.isConnected)) apply();
      const dark = looksDark();
      if (dark === siteIsDark) return markBlank();
      siteIsDark = dark;
      apply();
      remember();
    };
    let timer;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(recheck, 60);
    };
    const observer = new MutationObserver(soon);
    const attributeFilter = ["class", "style", "data-theme", "data-color-mode", "data-bs-theme", "data-mode", "theme", "dark"];
    observer.observe(root, { attributes: true, attributeFilter, childList: true });
    if (document.body) observer.observe(document.body, { attributes: true, attributeFilter });
    recheck();
    setTimeout(recheck, 1500);
  };

  let zapQueue = Promise.resolve();
  const updateZaps = (change) => (zapQueue = zapQueue.catch(() => {}).then(() => writeZaps(change)));

  const writeZaps = async (change) => {
    const stored = await chrome.storage.local.get(keys);
    const key = pick(host, stored) ?? siteKey(host);
    const site = normalise(stored[PREFIX + key]);
    await chrome.storage.local.set({ [PREFIX + key]: { ...site, enabled: true, zaps: change(site.zaps) } });
  };

  const unique = (selector) => {
    try {
      return document.querySelectorAll(selector).length === 1;
    } catch {
      return false;
    }
  };

  const steady = (name) => /^[a-z][a-z_-]*$/i.test(name) && name.length < 40;

  const selectorFor = (element) => {
    const path = [];
    for (let el = element; el && el !== document.body && el !== root; el = el.parentElement) {
      const tag = CSS.escape(el.localName);
      if (el.id && steady(el.id) && unique(`#${CSS.escape(el.id)}`)) {
        path.unshift(`#${CSS.escape(el.id)}`);
        return path.join(" > ");
      }
      const classes = [...el.classList].filter(steady).slice(0, 3).map((name) => `.${CSS.escape(name)}`).join("");
      const same = [...(el.parentElement?.children ?? [])].filter((child) => child.localName === el.localName);
      const nth = same.length > 1 ? `:nth-of-type(${same.indexOf(el) + 1})` : "";
      if (classes && unique([tag + classes, ...path].join(" > "))) return [tag + classes, ...path].join(" > ");
      path.unshift(tag + nth);
    }
    return ["body", ...path].join(" > ");
  };

  let stopPicking = null;

  const startPicking = () => {
    if (stopPicking) return;
    const holder = document.createElement("div");
    holder.dataset.siteRestyle = "picker";
    holder.popover = "manual";
    holder.style.cssText =
      "all:initial;position:fixed;inset:0;width:100vw;height:100vh;margin:0;padding:0;border:0;background:transparent;cursor:crosshair;overflow:hidden;";
    const shadow = holder.attachShadow({ mode: "closed" });
    shadow.innerHTML = `<style>
      .box{position:fixed;box-sizing:border-box;border:2px solid #d9480f;background:rgb(217 72 15 / .18);border-radius:3px;pointer-events:none;display:none}
      .bar{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);display:flex;gap:8px;align-items:center;max-width:calc(100vw - 24px);box-sizing:border-box;padding:8px 8px 8px 16px;border-radius:12px;background:#1d2420;color:#f3f5f2;font:500 14px/1.35 system-ui,sans-serif;box-shadow:0 6px 24px rgb(0 0 0 / .35);cursor:default}
      button{font:600 14px/1 system-ui,sans-serif;padding:9px 12px;border:0;border-radius:8px;background:#38423c;color:inherit;cursor:pointer;white-space:nowrap}
      button:disabled{opacity:.45;cursor:default}
      .done{background:#f3f5f2;color:#1d2420}
    </style><div class="box"></div><div class="bar" role="status"><span>Click anything to hide it. Press ↑ to select more.</span><button class="undo" disabled>Undo</button><button class="done">Done</button></div>`;
    const box = shadow.querySelector(".box");
    const bar = shadow.querySelector(".bar");
    const undo = shadow.querySelector(".undo");
    const done = shadow.querySelector(".done");
    const added = [];
    let target = null;
    let trail = [];

    const inBar = (event) => {
      const r = bar.getBoundingClientRect();
      return event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    };
    const draw = () => {
      if (!target?.isConnected) {
        box.style.display = "none";
        return;
      }
      const r = target.getBoundingClientRect();
      Object.assign(box.style, { display: "block", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    };
    const aim = (event) => {
      const next = inBar(event)
        ? null
        : document.elementsFromPoint(event.clientX, event.clientY).find((el) => el !== holder && el !== root && el !== document.body) ?? null;
      if (next !== target && !trail.includes(next)) {
        target = next;
        trail = [];
      }
      draw();
    };
    const hide = async () => {
      if (!target) return;
      const selector = selectorFor(target);
      target = null;
      trail = [];
      draw();
      added.push(selector);
      undo.disabled = false;
      await updateZaps((zaps) => [...zaps, selector]);
    };
    const takeBack = async () => {
      const selector = added.pop();
      undo.disabled = added.length === 0;
      if (selector) await updateZaps((zaps) => zaps.filter((zap) => zap !== selector));
    };
    const onPointer = (event) => {
      if (event.type === "pointermove") return aim(event);
      if (inBar(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === "click") {
        if (!target) aim(event);
        hide();
      }
    };
    const onKey = (event) => {
      if (!["Escape", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === "Escape") return stop();
      if (event.key === "ArrowUp" && target?.parentElement && target.parentElement !== document.body && target.parentElement !== root) {
        trail.push(target);
        target = target.parentElement;
      }
      if (event.key === "ArrowDown" && trail.length) target = trail.pop();
      draw();
    };
    const pointerEvents = ["pointermove", "pointerdown", "pointerup", "mousedown", "mouseup", "click"];
    const stop = () => {
      for (const type of pointerEvents) removeEventListener(type, onPointer, true);
      removeEventListener("keydown", onKey, true);
      removeEventListener("scroll", draw, true);
      holder.remove();
      stopPicking = null;
    };

    undo.addEventListener("click", takeBack);
    done.addEventListener("click", stop);
    for (const type of pointerEvents) addEventListener(type, onPointer, true);
    addEventListener("keydown", onKey, true);
    addEventListener("scroll", draw, true);
    root.append(holder);
    holder.showPopover();
    stopPicking = stop;
  };

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && keys.some((key) => key in changes)) refresh();
  });
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message?.type !== "pick") return;
    startPicking();
    reply({ ok: true });
  });

  systemDark.addEventListener("change", () => current && refresh());

  const begin = async () => {
    const note = await chrome.storage.session.get(DARK_NOTE).catch(() => ({}));
    siteIsDark = note[DARK_NOTE] === true;
    await refresh();
    if (document.readyState === "loading") addEventListener("DOMContentLoaded", watch, { once: true });
    else watch();
  };
  begin();
})();
