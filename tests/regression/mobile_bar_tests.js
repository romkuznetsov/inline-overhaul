"use strict";

/**
 * Полоса у клавиатуры (мобильные, шаг 1): `src/ui/mobile_bar.js`.
 *
 * Закреплено то, что считается без устройства:
 *   1. *Место полосы.* Над клавиатурой, над штатной полосой Obsidian, у края —
 *      одно правило `barBottom`.
 *   2. *Выключатель решает, и умолчание — «включено».* Настройки настоящие:
 *      собраны нормализацией.
 *   3. *На ПК полосы нет.* Постановка не трогает ни документ, ни плагин.
 *
 * Сам вид на телефоне (клавиатура iOS, штатная полоса) здесь не проверяется:
 * его показывает только устройство.
 */

const assert = require("node:assert/strict");
const path = require("node:path");

const root = path.resolve(__dirname, "..", "..");
const bar = require(path.join(root, "src", "ui", "mobile_bar.js"));
const normalize = require(path.join(root, "src", "core", "config_normalize.js"));
const shared = require(path.join(root, "src", "core", "shared_utils.js"));

let passed = 0;
function ok(label) { passed++; console.log("  ok " + label); }

{
  const at = (keyboardHeight, barTops) => bar.barBottom({ viewportHeight: 956, keyboardHeight, barTops });
  assert.equal(at(0, []), 0, "ни клавиатуры, ни полос — у края");
  assert.equal(at(336.4, []), 336, "над клавиатурой");
  assert.equal(at(336, [568]), 388, "над штатной полосой, стоящей на клавиатуре");
  assert.equal(at(0, [876]), 80, "без клавиатуры — над нижней полосой Obsidian");
  assert.equal(at(0, [876, 820]), 136, "из двух полос решает верхняя");
  assert.equal(at(0, [956, 1010]), 0, "полоса, уехавшая за край, места не занимает");
  assert.equal(at(300, [NaN]), 300, "несчитанный замер не ломает место");
  ok("место полосы: клавиатура, штатные полосы, край");
}

{
  const cfg = normalize.migrateConfig({ schemaVersion: 2 }, { log: () => {} });
  assert.equal(bar.toolbarEnabled(cfg), true, "свежие настройки — полоса включена");
  shared.writeCfgPath(cfg, bar.TOOLBAR_KEY, false);
  assert.equal(bar.toolbarEnabled(cfg), false, "выключатель снимает полосу");
  shared.writeCfgPath(cfg, bar.TOOLBAR_KEY, true);
  assert.equal(bar.toolbarEnabled(cfg), true, "и возвращает");
  ok("выключатель: умолчание «включено», явное «нет» снимает");
}

{
  /* Любое обращение к плагину или документу на ПК — падение этой проверки. */
  const untouchable = new Proxy({}, { get: (_, key) => { throw new Error("на ПК тронут плагин: " + String(key)); } });
  bar.mountMobileBar(untouchable, { Platform: { isMobile: false }, MarkdownView: class {}, commandName: String });
  bar.mountMobileBar(untouchable, { Platform: undefined, MarkdownView: class {}, commandName: String });
  ok("на ПК полоса не ставится");
}

console.log("\n" + passed + " проверок пройдено");
