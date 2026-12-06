// @ts-check
"use strict";

/*
 * Полоса у клавиатуры (мобильные, шаг 1): своя панель плагина на телефоне и
 * планшете. Над экранной клавиатурой, а без неё — у нижнего края; на ПК её нет.
 *
 * Высоту клавиатуры сообщает сам Obsidian: `--keyboard-height` в инлайновом
 * стиле корня (окно WebView о клавиатуре не знает). Штатные полосы
 * (`.mobile-toolbar`, `.mobile-navbar`) в разных режимах стоят по-разному,
 * поэтому место берётся замером: полоса встаёт над самой верхней из видимых.
 * Ни то, ни другое не API — всё чтение собрано в `measure`.
 *
 * Правила вида — `styles.css`, раздел «Полоса у клавиатуры»; цвета темы.
 */

const __sharedUtils = require("../core/shared_utils.js");

const readCfgPath = __sharedUtils.readCfgPath;

/** Выключатель `General → Mobile → Mobile toolbar`; умолчание (включено) — в схеме панели. */
const TOOLBAR_KEY = "general.mobile.toolbar";

const BAR_CLASS = "io-mobilebar";
const BAR_EDGE_CLASS = "io-mobilebar--edge";
const BUTTON_CLASS = "io-mobilebar__btn";
const BODY_ON_CLASS = "io-mobilebar-on";
const BOTTOM_VAR = "--io-mobilebar-bottom";

/** Штатные полосы Obsidian у нижнего края: наша встаёт над ними. */
const NATIVE_BARS = ".mobile-toolbar, .mobile-navbar";

/*
 * Кнопки шага 1. Значок — прямоугольник с закрашенной левой или правой третью
 * (принятый макет). Остальные пять кнопок — шаг 3.
 */
const BUTTONS = [
  { command: "open-tagwheel-left", fill: "M9 5H6a3 3 0 00-3 3v8a3 3 0 003 3h3z" },
  { command: "open-tagwheel-right", fill: "M15 5h3a3 3 0 013 3v8a3 3 0 01-3 3h-3z" },
];

/**
 * Включена ли полоса настройкой: выключает только явное `false`.
 *
 * @param {any} cfg
 */
function toolbarEnabled(cfg) {
  return readCfgPath(cfg, TOOLBAR_KEY) !== false;
}

/**
 * Отступ полосы от нижнего края окна.
 *
 * @param {{ viewportHeight: number, keyboardHeight: number, barTops: number[] }} m
 *   `barTops` — верхние края видимых штатных полос
 * @returns {number} пиксели; 0 — полоса у самого края
 */
function barBottom(m) {
  const height = Number(m.viewportHeight) || 0;
  let bottom = Math.max(0, Number(m.keyboardHeight) || 0);
  for (const top of m.barTops || []) {
    /* Полоса, уехавшая за край (скрыта сдвигом), места не занимает. */
    if (Number.isFinite(top) && top < height) bottom = Math.max(bottom, height - top);
  }
  return Math.round(bottom);
}

/**
 * Замер окна: высота клавиатуры и верхние края видимых штатных полос.
 *
 * @param {Document} doc
 * @param {Window} win
 */
function measure(doc, win) {
  const keyboardHeight = parseFloat(doc.documentElement.style.getPropertyValue("--keyboard-height")) || 0;
  const barTops = [];
  for (const el of Array.from(doc.querySelectorAll(NATIVE_BARS))) {
    /* Скрытая полоса (`display: none`) высоты не имеет. */
    const rect = el.getBoundingClientRect();
    if (rect.height > 0) barTops.push(rect.top);
  }
  return { viewportHeight: win.innerHeight, keyboardHeight, barTops };
}

/**
 * @param {Document} doc
 * @param {string} fillPath закрашенная треть значка
 */
function svgIcon(doc, fillPath) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = doc.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  const frame = doc.createElementNS(NS, "rect");
  for (const [k, v] of Object.entries({ x: 3, y: 5, width: 18, height: 14, rx: 3 })) frame.setAttribute(k, String(v));
  const fill = doc.createElementNS(NS, "path");
  fill.setAttribute("d", fillPath);
  fill.setAttribute("class", "io-mobilebar__fill");
  svg.append(frame, fill);
  return svg;
}

/**
 * Ставит полосу. На ПК не делает ничего.
 *
 * @param {any} plugin
 * @param {{ Platform: any, MarkdownView: any, commandName: (id: string) => string }} deps
 */
function mountMobileBar(plugin, deps) {
  if (!deps.Platform || !deps.Platform.isMobile) return;
  const app = plugin.app;
  const doc = document;
  const win = window;

  const bar = doc.createElement("div");
  bar.className = BAR_CLASS;
  bar.hidden = true;
  for (const spec of BUTTONS) {
    const btn = doc.createElement("button");
    btn.className = BUTTON_CLASS;
    btn.type = "button";
    btn.setAttribute("aria-label", deps.commandName(spec.command));
    btn.append(svgIcon(doc, spec.fill));
    /* Нажатие не забирает фокус у заметки: клавиатура остаётся на месте. */
    btn.addEventListener("mousedown", (e) => e.preventDefault());
    btn.addEventListener("click", () => {
      app.commands.executeCommandById(plugin.manifest.id + ":" + spec.command);
    });
    bar.append(btn);
  }
  doc.body.append(bar);

  /** Заметка открыта для правки: в режиме чтения кнопкам делать нечего. */
  const editing = () => {
    const view = app.workspace.getActiveViewOfType(deps.MarkdownView);
    return !!view && view.getMode() === "source";
  };

  /* Запись только при смене: сторож ниже слушает класс `body` и стиль корня. */
  const update = () => {
    const shown = toolbarEnabled(plugin.getConfig()) && editing();
    if (bar.hidden === shown) bar.hidden = !shown;
    if (doc.body.classList.contains(BODY_ON_CLASS) !== shown) doc.body.classList.toggle(BODY_ON_CLASS, shown);
    if (!shown) return;
    const bottom = barBottom(measure(doc, win));
    /* Величина — переменной, правило `bottom` живёт в стилях (каталог, Р7). */
    const px = bottom + "px";
    if (bar.style.getPropertyValue(BOTTOM_VAR) !== px) bar.style.setProperty(BOTTOM_VAR, px);
    /* У самого края полоса сама обходит полоску «домой». */
    if (bar.classList.contains(BAR_EDGE_CLASS) !== (bottom === 0)) bar.classList.toggle(BAR_EDGE_CLASS, bottom === 0);
  };

  let frame = 0;
  let settle = 0;
  const schedule = () => {
    if (!frame) frame = win.requestAnimationFrame(() => { frame = 0; update(); });
    /* Штатные полосы выезжают с анимацией: домеряем, когда она кончилась. */
    win.clearTimeout(settle);
    settle = win.setTimeout(update, 350);
  };

  const observer = new MutationObserver(schedule);
  observer.observe(doc.documentElement, { attributes: true, attributeFilter: ["style"] });
  observer.observe(doc.body, { attributes: true, attributeFilter: ["class"] });
  plugin.registerDomEvent(win, "resize", schedule);
  plugin.registerEvent(app.workspace.on("active-leaf-change", schedule));
  plugin.registerEvent(app.workspace.on("layout-change", schedule));
  plugin.register(plugin.store.subscribe(schedule));
  plugin.register(() => {
    observer.disconnect();
    win.cancelAnimationFrame(frame);
    win.clearTimeout(settle);
    bar.remove();
    doc.body.classList.remove(BODY_ON_CLASS);
  });
  update();
}

module.exports = {
  TOOLBAR_KEY,
  toolbarEnabled,
  barBottom,
  mountMobileBar,
};
