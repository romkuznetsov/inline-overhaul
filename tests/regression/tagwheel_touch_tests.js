"use strict";

/**
 * tagWheel пальцем (мобильные, шаг 2): `src/ui/tagwheel_touch.js`.
 *
 * Закреплены пороги принятого макета (версия 6) и то, что считается без
 * устройства:
 *   1. *Ось.* До 10 px жеста нет; дальше ось по большему смещению.
 *   2. *Значение.* Шаг каждые 28 px; палец вниз — значение из верхней коробки.
 *   3. *Поле.* Первый шаг через 24 px, дальше каждые 48.
 *   4. *Поворот.* Ось меняется после 24 px пути с перевесом вдвое, счёт идёт от
 *      точки поворота, сделанные шаги не откатываются (его слово о версии 5).
 *   5. *Касание по Scroller.* Ближняя к полосе строка — один шаг.
 *   6. *Значки.* У команд `tagWheel Left` и `tagWheel Right` значок есть: без
 *      него команду не найти в панели Obsidian над клавиатурой.
 *   7. *На ПК жестов нет.*
 *
 * Сам жест под пальцем на iPhone здесь не проверяется.
 */

const assert = require("node:assert/strict");
const path = require("node:path");

const root = path.resolve(__dirname, "..", "..");
const touch = require(path.join(root, "src", "ui", "tagwheel_touch.js"));
const registry = require(path.join(root, "src", "features", "command_registry.js"));
const normalize = require(path.join(root, "src", "core", "config_normalize.js"));
const orderConfig = require(path.join(root, "src", "core", "pkm_order_config.js"));

let passed = 0;
function ok(label) { passed++; console.log("  ok " + label); }

/** Прогнать жест по точкам; ответ — шаги строкой: `v+ v+ h-`. */
function run(points) {
  const g = touch.createGesture(points[0][0], points[0][1]);
  const out = [];
  for (const [x, y] of points.slice(1)) {
    for (const s of g.move(x, y)) out.push((s.kind === "value" ? "v" : "h") + (s.dir > 0 ? "+" : "-"));
  }
  return { steps: out.join(" "), moved: g.moved() };
}

{
  assert.deepEqual(run([[100, 100], [105, 108]]), { steps: "", moved: false }, "меньше 10 px — жеста нет, это касание");
  assert.equal(run([[100, 100], [101, 111]]).moved, true, "10 px и больше — жест");
  ok("ось: порог 10 px");
}

{
  /* Ось взята в точке y=110; шаг значения — каждые 28 px от неё, с округлением. */
  assert.equal(run([[100, 100], [100, 110], [100, 123]]).steps, "", "меньше полряда — шага нет");
  assert.equal(run([[100, 100], [100, 110], [100, 125]]).steps, "v+", "полряда вниз — значение из верхней коробки");
  assert.equal(run([[100, 100], [100, 110], [100, 166]]).steps, "v+ v+", "два ряда — два шага");
  assert.equal(run([[100, 100], [100, 90], [100, 34]]).steps, "v- v-", "вверх — значения из нижней коробки");
  assert.equal(run([[100, 100], [100, 110], [100, 166], [100, 138]]).steps, "v+ v+ v-", "палец вернулся — шаг назад");
  ok("значение: шаг 28 px, палец тянет барабан за собой");
}

{
  /* Ось взята в точке x=110. */
  assert.equal(run([[100, 100], [110, 100], [133, 100]]).steps, "", "до 24 px поле стоит");
  assert.equal(run([[100, 100], [110, 100], [134, 100]]).steps, "h+", "24 px — первое поле");
  assert.equal(run([[100, 100], [110, 100], [181, 100]]).steps, "h+", "до следующих 48 px — всё то же поле");
  assert.equal(run([[100, 100], [110, 100], [182, 100]]).steps, "h+ h+", "ещё 48 px — второе поле");
  assert.equal(run([[100, 100], [90, 100], [66, 100]]).steps, "h-", "влево — предыдущее поле");
  ok("поле: первый шаг через 24 px, дальше каждые 48");
}

{
  /* Вниз на ряд (значение сменилось), затем вбок: значение остаётся, поле идёт от точки поворота. */
  const turned = run([[100, 100], [100, 110], [100, 138], [124, 138], [148, 138]]);
  assert.equal(turned.steps, "v+ h+", "после поворота значение не откатилось, поле шагнуло через 24 px от поворота");
  /* Крючок в конце вертикального свайпа: уход вбок без перевеса вдвое поле не трогает. */
  assert.equal(run([[100, 100], [100, 110], [100, 138], [115, 160]]).steps, "v+ v+", "крючок пальца поле не переключает");
  ok("поворот: 24 px пути, перевес вдвое, без отката");
}

{
  assert.deepEqual(touch.scrollerTapSteps({ above: true, rows: 3, index: 2 }), { dir: 1, count: 1 }, "верхняя коробка, нижняя строка — один шаг");
  assert.deepEqual(touch.scrollerTapSteps({ above: true, rows: 3, index: 0 }), { dir: 1, count: 3 }, "верхняя коробка, верхняя строка — три шага");
  assert.deepEqual(touch.scrollerTapSteps({ above: false, rows: 3, index: 0 }), { dir: -1, count: 1 }, "нижняя коробка, верхняя строка — один шаг");
  assert.deepEqual(touch.scrollerTapSteps({ above: false, rows: 3, index: 2 }), { dir: -1, count: 3 }, "нижняя коробка, нижняя строка — три шага");
  ok("касание по Scroller: ближняя к полосе строка — один шаг");
}

{
  const cfg = normalize.migrateConfig({ schemaVersion: 2 }, { log: () => {} });
  const defs = registry.buildPkmCommandDefs(
    orderConfig.serializePkmOrderForMacro, orderConfig.serializeDateRuntimeConfigForMacro, orderConfig.normalizePkmOrder,
    cfg, normalize.FEATURE_ORDER
  );
  const icon = (id) => (defs.find((d) => d && d.id === id) || {}).icon;
  assert.equal(icon("open-tagwheel-left"), "io-tagwheel-left", "у `tagWheel Left` свой значок");
  assert.equal(icon("open-tagwheel-right"), "io-tagwheel-right", "у `tagWheel Right` свой значок");
  ok("значки команд tagWheel названы в определениях");
}

{
  const untouchable = new Proxy({}, { get: (_, key) => { throw new Error("на ПК тронут плагин: " + String(key)); } });
  touch.mountTagWheelTouch(untouchable, { Platform: { isMobile: false } });
  touch.mountTagWheelTouch(untouchable, { Platform: undefined });
  /* Без постановки и клавиатуру прятать некому: вызовы из команды на ПК — пустые. */
  touch.syncToolbar();
  assert.equal(touch.switchSessionSide(), false, "на ПК кнопка стороны идёт обычным путём");
  ok("на ПК жесты не ставятся");
}

console.log("\n" + passed + " проверок пройдено");
