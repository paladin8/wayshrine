import { LOCALES, LOCALE_NAMES, messagesFor } from "./i18n";
import { CHARACTER_CHOICES, FRAME_RATE_CAPS, GRAPHICS_CHOICES, type SettingsStore } from "./settings";
import { WASHI_FIBRES, setText } from "./style";

export interface SettingsPanel {
  isOpen(): boolean;
  toggle(): void;
  close(): void;
  allowLeavingWithoutSaving(action: (() => void) | null): void;
  /** Removes the dialog and its listeners. */
  destroy(): void;
}

export interface SettingsPanelOptions {
  /** Adds a button that leaves the game for the title screen. */
  readonly onTitle?: () => void;
  readonly onQuit?: () => void;
  /** Whether Esc opens and closes the dialog. Default true. */
  readonly escapeToggles?: boolean;
}

const INK = "#2a2424";
const RED = "#d96b59";

/**
 * The options dialog, as the title screen shows it and as the game does: washi paper with the rods as bands at the
 * top and bottom, serif italic for English and Yuji Syuku for Japanese. The title's other dialogs share this look.
 */
const CSS = `
@font-face{font-family:"Cormorant Garamond";font-style:italic;font-weight:600;src:url("${import.meta.env.BASE_URL}fonts/cormorant-garamond-600-italic.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Yuji Syuku";src:url("${import.meta.env.BASE_URL}fonts/yuji-syuku-subset.woff2") format("woff2");font-display:swap}
.hud .gear{width:34px;font-size:18px;line-height:1}
.sp-overlay{--ts-font:"Cormorant Garamond","Iowan Old Style","Palatino Linotype",Georgia,serif;--ts-track:.03em;--ts-size:23px;position:fixed;inset:0;z-index:6;display:none;align-items:center;justify-content:center;background:#2a242466;pointer-events:auto;font-family:var(--ts-font);font-size:calc(var(--ts-size) - 3px);font-style:italic;font-weight:600;line-height:1.4;color:${INK}}
.sp-overlay:lang(ja){--ts-font:"Yuji Syuku","Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif;--ts-track:.14em;--ts-size:18px;font-style:normal;font-weight:400}
.sp-overlay.open{display:flex}
.sp-card{box-sizing:border-box;width:min(600px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;padding:40px 26px 38px;border:0;border-radius:6px;line-height:1.3;color:${INK};font-family:var(--ts-font);background:${WASHI_FIBRES},linear-gradient(#8a6a4a,#5a4030 55%,#3b2a1f) top/100% 16px no-repeat,linear-gradient(#8a6a4a,#5a4030 55%,#3b2a1f) bottom/100% 16px no-repeat,linear-gradient(#f8f1e0,#f3e9d2);background-origin:border-box;box-shadow:0 18px 44px #2a1a1470,inset 0 0 0 1px #8a654033;outline:none}
.sp-options .sp-card{height:100dvh;max-height:100dvh;display:flex;flex-direction:column;overflow:hidden;padding:16px 0}
.sp-scroll{flex:1 1 auto;min-height:0;overflow:auto;padding:24px 26px 22px;overscroll-behavior:contain}
.sp-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;padding-bottom:8px;background:linear-gradient(90deg,#0000,#5a443666 15%,#5a443666 85%,#0000) bottom/100% 1px no-repeat}
.sp-head h2{margin:0;font:400 calc(var(--ts-size) + 4px)/1.2 var(--ts-font);letter-spacing:var(--ts-track)}
.sp-card h3{margin:12px 0 6px;font:400 calc(var(--ts-size) - 3px)/1.2 var(--ts-font);letter-spacing:var(--ts-track);text-transform:none;opacity:.7;color:#a93a2f}
.sp-x{all:unset;cursor:pointer;width:28px;height:28px;display:flex;align-items:center;justify-content:center;border-radius:4px;font-size:18px;color:#5a4436}
.sp-x:hover{background:#5a443618}
.sp-row{display:grid;grid-template-columns:1fr auto 38px;align-items:center;gap:10px;margin:8px 0}
.sp-row input[type=range]{width:140px;accent-color:${RED}}
.sp-row output{text-align:right;font-variant-numeric:tabular-nums;opacity:.7;letter-spacing:var(--ts-track)}
.sp-check{display:flex;align-items:center;gap:10px;margin:8px 0;cursor:pointer;letter-spacing:var(--ts-track)}
.sp-check input{width:16px;height:16px;accent-color:${RED}}
.sp-langs{display:flex;gap:8px}
.sp-sub{margin:12px 0 6px;letter-spacing:var(--ts-track)}
.sp-lang{all:unset;cursor:pointer;flex:1;text-align:center;padding:7px 10px;border:1px solid #5a443655;border-radius:4px;background:#fffaf0b0;font-family:var(--ts-font);letter-spacing:var(--ts-track);font-size:calc(var(--ts-size) - 2px);color:${INK}}
.sp-lang:hover{background:#d96b5926;color:#a93a2f}
.sp-lang[aria-pressed=true]{background:${RED};border-color:#a93a2f;color:#fbf4e4}
.sp-howto p{margin:4px 0;font-size:calc(var(--ts-size) - 5px);line-height:1.45;color:#4a3a30}
.sp-tabs{display:flex;gap:6px;margin:4px 0 6px}
.sp-tab{all:unset;cursor:pointer;flex:1;text-align:center;padding:6px 10px;border-radius:4px;border:1px solid #5a443655;background:#fffaf0b0;font-family:var(--ts-font);font-size:calc(var(--ts-size) - 3px);letter-spacing:var(--ts-track);color:${INK}}
.sp-tab:hover{background:#d96b5926}
.sp-tab[aria-selected=true]{background:#2a2424;border-color:#2a2424;color:#fffaf0}
.sp-controls[hidden],.sp-main[hidden]{display:none}
.sp-card .sp-controls dl+h3{margin-top:28px;padding-top:16px;border-top:1px solid #5a443630}
.sp-controls dl{display:grid;grid-template-columns:1fr auto;gap:6px 16px;margin:0;font-size:max(15px,calc(var(--ts-size) - 5px));line-height:1.3}
.sp-controls dt{margin:0}
.sp-controls dd{margin:0;text-align:right;font-weight:600;max-width:260px}
.sp-title-button{all:unset;cursor:pointer;display:block;width:100%;box-sizing:border-box;margin-top:18px;text-align:center;padding:8px 10px;border:1px solid #5a443655;border-radius:4px;background:#fffaf0b0;font-family:var(--ts-font);letter-spacing:var(--ts-track);font-size:calc(var(--ts-size) - 2px);color:${INK}}
.sp-title-button[hidden]{display:none}
.sp-title-button+.sp-title-button{margin-top:8px}
/* Short landscape screens: smaller type and tighter spacing, so the list gets most of the height. */
@media (max-height:440px){
  .sp-overlay{--ts-size:18px}
  .sp-overlay:lang(ja){--ts-size:15px}
  .sp-scroll{padding:12px 22px 10px}
  .sp-head{margin-bottom:6px;padding-bottom:4px}
  .sp-tabs{margin:2px 0 2px}
  .sp-tab{padding:4px 8px}
  .sp-card h3{margin:8px 0 4px}
  .sp-row,.sp-check{margin:5px 0}
  .sp-lang{padding:5px 10px}
  .sp-howto p{line-height:1.35}
  .sp-card .sp-controls dl+h3{margin-top:16px;padding-top:10px}
  .sp-controls dl{font-size:14px;gap:4px 14px}
  .sp-title-button{margin-top:10px;padding:6px 10px}
}
.sp-title-button:hover{background:#d96b5926;color:#a93a2f}
`;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  parent?: HTMLElement,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  parent?.appendChild(e);
  return e;
}

/** The settings dialog and its gear button. All changes go through the store. */
export function createSettingsPanel(
  container: HTMLElement,
  actions: HTMLElement | null,
  store: SettingsStore,
  options: SettingsPanelOptions = {},
): SettingsPanel {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const gear = actions ? el("button", "hud-action gear", actions) : null;
  if (gear) {
    gear.type = "button";
    gear.textContent = "⚙";
  }

  const overlay = el("div", "sp-overlay sp-options", container);
  const card = el("div", "sp-card", overlay);
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.tabIndex = -1;
  // The card keeps the scroll rods; only this inner box scrolls, so content never runs over them.
  const scroller = el("div", "sp-scroll", card);

  const head = el("div", "sp-head", scroller);
  const title = el("h2", undefined, head);
  const closeButton = el("button", "sp-x", head);
  closeButton.type = "button";
  closeButton.textContent = "✕";

  const tabs = el("div", "sp-tabs", scroller);
  tabs.setAttribute("role", "tablist");
  const tabSettings = el("button", "sp-tab", tabs);
  const tabControls = el("button", "sp-tab", tabs);
  const tabPhoto = el("button", "sp-tab", tabs);
  for (const tab of [tabSettings, tabControls, tabPhoto]) {
    tab.type = "button";
    tab.setAttribute("role", "tab");
  }
  const controlsPane = el("div", "sp-controls", scroller);
  controlsPane.hidden = true;
  const photoPane = el("div", "sp-controls", scroller);
  photoPane.hidden = true;
  const main = el("div", "sp-main", scroller);
  const panes = [[tabSettings, main], [tabControls, controlsPane], [tabPhoto, photoPane]] as const;
  const showTab = (shown: number): void => {
    panes.forEach(([tab, pane], i) => {
      pane.hidden = i !== shown;
      tab.setAttribute("aria-selected", String(i === shown));
    });
  };
  panes.forEach(([tab], i) => tab.addEventListener("click", () => showTab(i)));
  showTab(0);

  const howHeading = el("h3", undefined, main);
  const howBody = el("div", "sp-howto", main);

  const audioHeading = el("h3", undefined, main);
  const slider = (): { label: HTMLElement; input: HTMLInputElement; out: HTMLOutputElement } => {
    const row = el("label", "sp-row", main);
    const label = el("span", undefined, row);
    const input = el("input", undefined, row);
    input.type = "range";
    input.min = "0";
    input.max = "1";
    input.step = "0.05";
    const out = el("output", undefined, row);
    return { label, input, out };
  };
  const music = slider();
  const sfx = slider();
  const checkbox = (): { label: HTMLElement; input: HTMLInputElement } => {
    const row = el("label", "sp-check", main);
    const input = el("input", undefined, row);
    input.type = "checkbox";
    const label = el("span", undefined, row);
    return { label, input };
  };
  const mute = checkbox();

  const displayHeading = el("h3", undefined, main);
  const minimap = checkbox();
  const desktop = window.wayshrineDesktop;
  const fullscreen = desktop ? checkbox() : null;
  const choiceRow = <T,>(values: readonly T[], pick: (value: T) => void): { label: HTMLElement; buttons: (readonly [T, HTMLButtonElement])[] } => {
    const label = el("div", "sp-sub", main);
    const row = el("div", "sp-langs", main);
    const buttons = values.map((value) => {
      const b = el("button", "sp-lang", row);
      b.type = "button";
      b.addEventListener("click", () => pick(value));
      return [value, b] as const;
    });
    return { label, buttons };
  };
  const graphics = choiceRow(GRAPHICS_CHOICES, (choice) => store.update({ graphics: choice }));
  const frameRate = choiceRow(FRAME_RATE_CAPS, (cap) => store.update({ frameRateCap: cap }));

  const characterHeading = el("h3", undefined, main);
  const characters = el("div", "sp-langs", main);
  const characterButtons = CHARACTER_CHOICES.map((choice) => {
    const b = el("button", "sp-lang", characters);
    b.type = "button";
    b.addEventListener("click", () => store.update({ character: choice }));
    return [choice, b] as const;
  });

  const languageHeading = el("h3", undefined, main);
  const langs = el("div", "sp-langs", main);
  const langButtons = LOCALES.map((locale) => {
    const b = el("button", "sp-lang", langs);
    b.type = "button";
    b.textContent = LOCALE_NAMES[locale];
    b.addEventListener("click", () => store.update({ language: locale }));
    return [locale, b] as const;
  });

  const actionButton = (action?: () => void): HTMLButtonElement | null => {
    if (!action) return null;
    const button = el("button", "sp-title-button", main);
    button.type = "button";
    button.addEventListener("click", action);
    return button;
  };
  const titleButton = actionButton(options.onTitle);
  const quitButton = actionButton(options.onQuit);
  let leaveWithoutSaving: (() => void) | null = null;
  const leaveButton = actionButton(options.onTitle && (() => leaveWithoutSaving?.()));
  if (leaveButton) leaveButton.hidden = true;

  const percent = (v: number): string => `${Math.round(v * 100)}%`;
  const render = (): void => {
    const s = store.get();
    const t = messagesFor(s.language).settings;
    if (leaveButton) setText(leaveButton, t.leaveWithoutSaving);
    document.documentElement.lang = s.language;
    if (gear) {
      gear.title = t.open;
      gear.setAttribute("aria-label", t.open);
    }
    closeButton.title = t.close;
    closeButton.setAttribute("aria-label", t.close);
    card.setAttribute("aria-label", t.title);
    setText(title, t.title);
    setText(howHeading, t.instructions);
    howBody.replaceChildren(...t.instructionsText.map((line) => {
      const p = document.createElement("p");
      setText(p, line);
      return p;
    }));
    setText(tabSettings, t.tabSettings);
    setText(tabControls, t.tabControls);
    setText(tabPhoto, t.tabPhoto);
    const groupsOf = (groups: typeof t.controlGroups): HTMLElement[] => groups.flatMap((group) => {
      const h = document.createElement("h3");
      setText(h, group.title);
      const list = document.createElement("dl");
      for (const [what, how] of group.rows) {
        const dt = document.createElement("dt");
        setText(dt, what);
        const dd = document.createElement("dd");
        setText(dd, how);
        list.append(dt, dd);
      }
      return [h, list];
    });
    controlsPane.replaceChildren(...groupsOf(t.controlGroups));
    photoPane.replaceChildren(...groupsOf(t.photoGroups));
    setText(audioHeading, t.audio);
    setText(music.label, t.music);
    setText(sfx.label, t.soundEffects);
    setText(mute.label, t.muteAll);
    setText(displayHeading, t.display);
    setText(minimap.label, t.minimap);
    if (fullscreen) setText(fullscreen.label, t.fullscreen);
    setText(graphics.label, t.graphics);
    for (const [choice, b] of graphics.buttons) {
      setText(b, t.graphicsChoices[choice]);
      b.setAttribute("aria-pressed", String(choice === s.graphics));
    }
    setText(frameRate.label, t.frameRateCap);
    for (const [cap, b] of frameRate.buttons) {
      setText(b, cap === "auto" ? t.frameRateAuto : cap === 0 ? t.frameRateOff : t.fps(cap));
      b.setAttribute("aria-pressed", String(cap === s.frameRateCap));
    }
    setText(characterHeading, t.character);
    for (const [choice, b] of characterButtons) {
      b.textContent = t[choice];
      b.setAttribute("aria-pressed", String(choice === s.character));
    }
    setText(languageHeading, t.language);
    if (titleButton) setText(titleButton, t.returnToTitle);
    if (quitButton) setText(quitButton, t.quitGame);
    music.input.value = String(s.musicVolume);
    sfx.input.value = String(s.sfxVolume);
    setText(music.out, percent(s.musicVolume));
    setText(sfx.out, percent(s.sfxVolume));
    mute.input.checked = s.muted;
    minimap.input.checked = s.showMinimap;
    for (const [locale, b] of langButtons) b.setAttribute("aria-pressed", String(locale === s.language));
  };

  music.input.addEventListener("input", () => store.update({ musicVolume: Number(music.input.value) }));
  sfx.input.addEventListener("input", () => store.update({ sfxVolume: Number(sfx.input.value) }));
  mute.input.addEventListener("change", () => store.update({ muted: mute.input.checked }));
  minimap.input.addEventListener("change", () => store.update({ showMinimap: minimap.input.checked }));
  let unsubscribeFullscreen: (() => void) | undefined;
  if (desktop && fullscreen) {
    const update = (active: boolean): void => { fullscreen.input.checked = active; };
    unsubscribeFullscreen = desktop.onFullscreenChanged(update);
    void desktop.getFullscreen().then(update);
    fullscreen.input.addEventListener("change", () => desktop.setFullscreen(fullscreen.input.checked));
  }
  const unsubscribe = store.subscribe(render);
  render();

  let open = false;
  const setOpen = (next: boolean): void => {
    open = next;
    overlay.classList.toggle("open", open);
    if (open) {
      showTab(0);
      card.focus();
    }
    else (document.activeElement as HTMLElement | null)?.blur(); // hand the keyboard back to the game
  };
  gear?.addEventListener("click", () => setOpen(!open));
  closeButton.addEventListener("click", () => setOpen(false));
  overlay.addEventListener("pointerdown", (e) => {
    if (e.target === overlay) setOpen(false);
  });
  const onKey = (e: KeyboardEvent): void => {
    if (e.code === "Escape" && !e.repeat && (options.escapeToggles ?? true)) setOpen(!open);
  };
  window.addEventListener("keydown", onKey);

  return {
    isOpen: () => open,
    toggle: () => setOpen(!open),
    close: () => setOpen(false),
    allowLeavingWithoutSaving(action) {
      leaveWithoutSaving = action;
      if (leaveButton) leaveButton.hidden = action === null;
    },
    destroy() {
      unsubscribe();
      unsubscribeFullscreen?.();
      window.removeEventListener("keydown", onKey);
      overlay.remove();
      gear?.remove();
      style.remove();
    },
  };
}
