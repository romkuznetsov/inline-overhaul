// @ts-check
"use strict";

/*
 * tagWheel пальцем (мобильные, шаг 2), по принятому макету версии 6: пока
 * tagWheel открыт, свайп по заметке вверх-вниз меняет значение, вбок — поле,
 * ось меняется в одном жесте; заметка в это время не листается, а боковые
 * панели Obsidian не выезжают — ни от середины, ни от края. Касание по строке
 * Scroller выбирает это значение, касание в другом месте применяет.
 *
 * ponytail: жест не зовёт движок напрямую, а шлёт ту же клавишу, что нажал бы
 * человек (`behavior.keymap` сессии), — движок под З3 не правится. Предел:
 * нет инерции у длинных списков и касания по ячейке полосы; обоим нужен шов в
 * `tagwheel.js` (исключение к З3).
 */

/* Пороги макета, в CSS-пикселях. */
const ROW = 28;
const AXIS = 10;
const TURN = 24;
const STEP_FIRST = 24;
const STEP_NEXT = 48;
const TAP_MS = 500;

const SCROLLER_BOX = ".io-twscroller--shown";
const SCROLLER_ROW = ".io-twscroller__row";
/* Панель Obsidian над клавиатурой: её кнопки и прокрутка живут как обычно. */
const APP_TOOLBAR = ".mobile-toolbar";
const SIDE_COMMANDS = ["open-tagwheel-left", "open-tagwheel-right"];

/**
 * Счёт шагов одного жеста. Чистая: точки на входе, шаги на выходе.
 *
 * `value: +1` — значение из верхней коробки Scroller (клавиша «вверх»),
 * `field: +1` — следующее поле. Палец тянет барабан за собой: вниз — `+1`.
 *
 * @param {number} x
 * @param {number} y
 */
function createGesture(x, y) {
  /** @type {"v" | "h" | null} */
  let axis = null;
  let turnX = x;
  let turnY = y;
  let segX = x;
  let segY = y;
  let done = 0;

  /** Отрезок начинается заново: шаги считаются от нынешней точки пальца. */
  const startSegment = (/** @type {number} */ px, /** @type {number} */ py) => { segX = px; segY = py; done = 0; };

  return {
    moved: () => axis !== null,
    /**
     * @param {number} px
     * @param {number} py
     * @returns {{ kind: "value" | "field", dir: 1 | -1 }[]}
     */
    move(px, py) {
      if (!axis) {
        if (Math.max(Math.abs(px - x), Math.abs(py - y)) < AXIS) return [];
        axis = Math.abs(py - y) > Math.abs(px - x) ? "v" : "h";
        turnX = px; turnY = py;
        startSegment(px, py);
      } else {
        const tx = px - turnX;
        const ty = py - turnY;
        if (Math.hypot(tx, ty) >= TURN) {
          const want = Math.abs(ty) > Math.abs(tx) * 2 ? "v" : Math.abs(tx) > Math.abs(ty) * 2 ? "h" : axis;
          /* Сделанные шаги остаются: значение, которое человек увидел, не откатывается. */
          if (want !== axis) { axis = want; startSegment(px, py); }
          turnX = px; turnY = py;
        }
      }
      let want;
      if (axis === "v") {
        want = Math.round((py - segY) / ROW);
      } else {
        const t = px - segX;
        const a = Math.abs(t);
        want = Math.sign(t) * (a < STEP_FIRST ? 0 : 1 + Math.floor((a - STEP_FIRST) / STEP_NEXT));
      }
      /** @type {{ kind: "value" | "field", dir: 1 | -1 }[]} */
      const steps = [];
      const kind = axis === "v" ? "value" : "field";
      while (done < want) { steps.push({ kind, dir: 1 }); done++; }
      while (done > want) { steps.push({ kind, dir: -1 }); done--; }
      return steps;
    },
  };
}

/**
 * Шаги до значения, по строке Scroller которого коснулись. Ближняя к полосе
 * строка — один шаг: верхняя коробка читается снизу вверх, нижняя сверху вниз.
 *
 * @param {{ above: boolean, rows: number, index: number }} hit
 * @returns {{ dir: 1 | -1, count: number }}
 */
function scrollerTapSteps(hit) {
  return hit.above
    ? { dir: 1, count: hit.rows - hit.index }
    : { dir: -1, count: hit.index + 1 };
}

/**
 * Клавиша сессии для шага: имя в `keymap` и клавиша по умолчанию, как на ПК.
 *
 * @param {"value" | "field"} kind
 * @param {1 | -1} dir
 */
function stepKey(kind, dir) {
  if (kind === "value") return dir > 0 ? ["valueUp", "ArrowUp"] : ["valueDown", "ArrowDown"];
  return dir > 0 ? ["nextField", "ArrowRight"] : ["prevField", "ArrowLeft"];
}
const APPLY_KEY = ["apply", "Enter"];
const SWITCH_KEY = ["switchMode", "Tab"];

/** @type {{ win: Window, doc: Document, plugin: any, setIcon: any } | null} */
let mounted = null;
/** Текст заметки, у которого снята экранная клавиатура на время сессии. */
/** @type {HTMLElement | null} */
let quiet = null;
/** Значок, который сейчас стоит на кнопках сторон: `null` — их собственный. */
/** @type {string | null | undefined} */
let shownFlip;

/** Открытая сессия tagWheel или `null`. */
function activeSession() {
  const state = mounted ? /** @type {any} */ (mounted.win).__tagWheelState : null;
  return state && state.active ? state : null;
}

/**
 * @param {any} state
 * @param {string[]} pair имя в `keymap` и клавиша по умолчанию
 */
function press(state, pair) {
  if (!mounted) return;
  const keymap = (state.rules && state.rules.behavior && state.rules.behavior.keymap) || {};
  const key = String(keymap[String(pair[0])] || pair[1]);
  mounted.win.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

/**
 * Строка Scroller под точкой касания: коробки касаний не ловят
 * (`pointer-events: none`), поэтому попадание считается по прямоугольникам.
 *
 * @param {Document} doc
 * @param {number} x
 * @param {number} y
 * @param {number} lineMiddle середина строки сессии по вертикали
 */
function scrollerHit(doc, x, y, lineMiddle) {
  for (const box of Array.from(doc.querySelectorAll(SCROLLER_BOX))) {
    const r = box.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    const rows = Array.from(box.querySelectorAll(SCROLLER_ROW));
    const index = rows.findIndex((row) => { const rr = row.getBoundingClientRect(); return y >= rr.top && y <= rr.bottom; });
    if (index < 0) return null;
    return { above: (r.top + r.bottom) / 2 < lineMiddle, rows: rows.length, index };
  }
  return null;
}

/**
 * Ставит жесты. На ПК не делает ничего.
 *
 * @param {any} plugin
 * @param {{ Platform: any, setIcon?: any }} deps
 */
function mountTagWheelTouch(plugin, deps) {
  if (!deps.Platform || !deps.Platform.isMobile) return;
  const win = window;
  const doc = document;
  mounted = { win, doc, plugin, setIcon: deps.setIcon };

  /*
   * Боковые панели Obsidian ведут свой свайп обработчиками ниже по дереву:
   * перехват на окне гасит касание до них (`app.js` 1.15.1). Панель над
   * клавиатурой не трогается: её кнопки нажимаются, список листается.
   */
  const hold = (/** @type {TouchEvent} */ e) => {
    if (!activeSession()) return false;
    const target = /** @type {any} */ (e.target);
    if (target && typeof target.closest === "function" && target.closest(APP_TOOLBAR)) return false;
    e.stopPropagation();
    return true;
  };

  /** @type {{ gesture: ReturnType<typeof createGesture>, x: number, y: number, t: number } | null} */
  let g = null;

  const onStart = (/** @type {TouchEvent} */ e) => {
    g = null;
    if (!hold(e)) return;
    const state = activeSession();
    if (!state || e.touches.length !== 1) return;
    const root = state.editor && state.editor.cm ? state.editor.cm.dom : null;
    if (!root || !root.contains(/** @type {Node} */ (e.target))) return;
    const t = e.touches[0];
    if (!t) return;
    g = { gesture: createGesture(t.clientX, t.clientY), x: t.clientX, y: t.clientY, t: Date.now() };
  };

  const onMove = (/** @type {TouchEvent} */ e) => {
    /* Пока tagWheel открыт, ни заметка, ни экран не двигаются. */
    if (hold(e)) e.preventDefault();
    const state = activeSession();
    if (!g || !state) { g = null; return; }
    const t = e.touches[0];
    if (!t) return;
    for (const step of g.gesture.move(t.clientX, t.clientY)) press(state, stepKey(step.kind, step.dir));
  };

  const onEnd = (/** @type {TouchEvent} */ e) => {
    const held = g;
    g = null;
    hold(e);
    const state = activeSession();
    if (!held || !state) return;
    /* Ни щелчка мышью, ни фокуса вслед за жестом: клавиатура не открывается. */
    e.preventDefault();
    if (e.type !== "touchend" || held.gesture.moved() || Date.now() - held.t >= TAP_MS) return;
    const cm = state.editor.cm;
    const line = cm.coordsAtPos(state.editor.posToOffset({ line: state.lineNumber, ch: 0 }));
    const hit = scrollerHit(doc, held.x, held.y, line ? (line.top + line.bottom) / 2 : held.y);
    if (!hit) { press(state, APPLY_KEY); return; }
    const steps = scrollerTapSteps(hit);
    for (let i = 0; i < steps.count; i++) press(state, stepKey("value", steps.dir));
  };
  const onEndThenSync = (/** @type {TouchEvent} */ e) => { onEnd(e); syncToolbar(); };

  const opts = { capture: true, passive: false };
  plugin.registerDomEvent(win, "touchstart", onStart, opts);
  plugin.registerDomEvent(win, "touchmove", onMove, opts);
  plugin.registerDomEvent(win, "touchend", onEndThenSync, opts);
  plugin.registerDomEvent(win, "touchcancel", onEndThenSync, opts);
  plugin.register(() => { endQuiet(); mounted = null; shownFlip = undefined; });
}

function endQuiet() {
  if (quiet) quiet.removeAttribute("inputmode");
  quiet = null;
}

/**
 * Сессия открылась, сменила сторону или закрылась: клавиатура и кнопки панели
 * Obsidian приводятся к ней.
 *
 * Панель над клавиатурой Obsidian показывает, пока у заметки фокус
 * (`update()` в `app.js` 1.15.1), поэтому фокус остаётся, а клавиатура
 * снимается `inputmode="none"` и возвращается после закрытия, когда человек
 * коснётся заметки.
 *
 * Кнопки `tagWheel Left` / `tagWheel Right` при открытой сессии показывают
 * другую сторону: нажатие её и включает (`switchSessionSide`).
 */
function syncToolbar() {
  if (!mounted) return;
  const state = activeSession();
  if (!state) {
    endQuiet();
  } else {
    const content = state.editor && state.editor.cm ? state.editor.cm.contentDOM : null;
    if (content && content !== quiet) {
      endQuiet();
      content.setAttribute("inputmode", "none");
      /* Новый `inputmode` iOS читает при фокусе: перефокус убирает клавиатуру. */
      content.blur();
      content.focus();
      quiet = content;
    }
  }
  const commands = mounted.plugin && mounted.plugin.app ? mounted.plugin.app.commands : null;
  if (!commands || typeof commands.findCommand !== "function" || typeof mounted.setIcon !== "function") return;
  const flip = state && !state.custom ? (state.session && state.session.mode === "right" ? "io-tagwheel-left" : "io-tagwheel-right") : null;
  if (flip === shownFlip) return;
  shownFlip = flip;
  const buttons = Array.from(mounted.doc.querySelectorAll(APP_TOOLBAR + " .mobile-toolbar-option"));
  for (const id of SIDE_COMMANDS) {
    const cmd = commands.findCommand(mounted.plugin.manifest.id + ":" + id);
    if (!cmd) continue;
    for (const el of buttons) if (el.getAttribute("aria-label") === cmd.name) mounted.setIcon(el, flip || cmd.icon);
  }
}

/**
 * Кнопка `tagWheel Left` / `Right` при открытой сессии: панель меняет сторону,
 * как `Tab`, вместо второго открытия. У custom block сторон нет — `false`, и
 * команда идёт обычным путём. На ПК не ставится и всегда `false`.
 */
function switchSessionSide() {
  const state = activeSession();
  if (!state || state.custom) return false;
  press(state, SWITCH_KEY);
  syncToolbar();
  return true;
}

module.exports = {
  createGesture,
  scrollerTapSteps,
  mountTagWheelTouch,
  syncToolbar,
  switchSessionSide,
};
