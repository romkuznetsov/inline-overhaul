"use strict";

/**
 * Полоса вкладок на телефоне (0.18.0, снимок заказчика с iPhone).
 *
 * Шапка настроек Obsidian там плавающая и лежит поверх страницы; место под неё
 * платформа оставляет верхним отступом прокрутки. У нас полоса стоит над
 * прокруткой, и без своего правила отступ оказывался под полосой: первый ряд
 * вкладок прятался под шапкой, а между полосой и блоками была пустота.
 *
 * Браузера в этом наборе нет, а настоящего `app.css` в репозитории нет (У-78),
 * поэтому закреплено то, что от них не зависит: **правило есть**, берёт высоту
 * шапки из переменной платформы и **перебивает её правило по специфичности**.
 * Платформенный селектор взят из `app.css` Obsidian 1.15.1 дословно. Каскад
 * против настоящего листа проверен вручную на странице с этим листом
 * (было: полоса на y=0 под шапкой в 60, зазор 76; стало: полоса на y=68, зазор 16).
 */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const css = fs.readFileSync(path.join(__dirname, "..", "..", "src", "styles.css"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "");

/* app.css 1.15.1: отступ шапки на прокрутке страницы настроек телефона. */
const PLATFORM = ".is-phone .modal.mod-sidebar-layout .modal-content .vertical-tab-content";

const specificity = (sel) => (sel.match(/\.[\w-]+/g) || []).length;

function rule(selectorPart) {
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const sel = m[1].trim();
    if (/\.is-phone(?![\w-])/.test(sel) && sel.includes(selectorPart)) return { sel, body: m[2] };
  }
  return null;
}

const scroll = rule(".io-tabsscroll");
assert.ok(scroll, "нет телефонного правила для прокрутки под полосой");
assert.ok(specificity(scroll.sel) > specificity(PLATFORM),
  "правило прокрутки должно быть специфичнее платформенного, иначе порядок листов решает за нас: " + scroll.sel);
assert.match(scroll.body, /padding-top:\s*var\(--size-4-4\)/, "у прокрутки остаётся обычный отступ, не отступ шапки");

const bar = rule(".io-tabsbar");
assert.ok(bar, "нет телефонного правила для полосы вкладок");
assert.match(bar.body, /padding-top:\s*calc\(var\(--modal-header-height/,
  "отступ под шапку берётся из переменной платформы и стоит на полосе");

console.log("  ok полоса вкладок на телефоне: отступ шапки на полосе, не на прокрутке");
