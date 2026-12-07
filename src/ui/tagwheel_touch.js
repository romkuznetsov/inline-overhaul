// @ts-check
"use strict";

/*
 * tagWheel пальцем (мобильные, шаг 2), по принятому макету версии 6: пока
 * tagWheel открыт, свайп по заметке вверх-вниз меняет значение, вбок — поле,
 * ось меняется в одном жесте; заметка в это время не листается. Касание по
 * строке Scroller выбирает это значение, касание в другом месте применяет.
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
const EDGE = 20;
const TAP_MS = 500;

const SCROLLER_BOX = ".io-twscroller--shown";
const SCROLLER_ROW = ".io-twscroller__row";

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

/** @type {{ win: Window, doc: Document } | null} */
let mounted = null;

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
 * @param {{ Platform: any }} deps
 */
function mountTagWheelTouch(plugin, deps) {
  if (!deps.Platform || !deps.Platform.isMobile) return;
  const win = window;
  const doc = document;
  mounted = { win, doc };

  /** @type {{ gesture: ReturnType<typeof createGesture>, x: number, y: number, t: number } | null} */
  let g = null;

  const onStart = (/** @type {TouchEvent} */ e) => {
    g = null;
    const state = activeSession();
    if (!state || e.touches.length !== 1) return;
    const root = state.editor && state.editor.cm ? state.editor.cm.dom : null;
    if (!root || !root.contains(/** @type {Node} */ (e.target))) return;
    const t = e.touches[0];
    if (!t) return;
    /* Края экрана — системе и боковым панелям Obsidian. */
    if (t.clientX < EDGE || win.innerWidth - t.clientX < EDGE) return;
    g = { gesture: createGesture(t.clientX, t.clientY), x: t.clientX, y: t.clientY, t: Date.now() };
  };

  const onMove = (/** @type {TouchEvent} */ e) => {
    const state = activeSession();
    if (!g || !state) { g = null; return; }
    /* Пока tagWheel открыт, заметка не листается. */
    e.preventDefault();
    const t = e.touches[0];
    if (!t) return;
    for (const step of g.gesture.move(t.clientX, t.clientY)) press(state, stepKey(step.kind, step.dir));
  };

  const onEnd = (/** @type {TouchEvent} */ e) => {
    const held = g;
    g = null;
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

  const opts = { capture: true, passive: false };
  plugin.registerDomEvent(doc, "touchstart", onStart, opts);
  plugin.registerDomEvent(doc, "touchmove", onMove, opts);
  plugin.registerDomEvent(doc, "touchend", onEnd, opts);
  plugin.registerDomEvent(doc, "touchcancel", onEnd, opts);
  plugin.register(() => { mounted = null; });
}

/**
 * tagWheel открылся: на телефоне экранная клавиатура убирается и после
 * закрытия не возвращается, пока человек сам не коснётся заметки.
 */
function hideKeyboardForSession() {
  const state = activeSession();
  const content = state && state.editor && state.editor.cm ? state.editor.cm.contentDOM : null;
  if (content && typeof content.blur === "function") content.blur();
}

module.exports = {
  createGesture,
  scrollerTapSteps,
  mountTagWheelTouch,
  hideKeyboardForSession,
};
