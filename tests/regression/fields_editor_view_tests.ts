/**
 * Новая вёрстка редактора Fields: левая колонка (PRD 10.2, Ф1–Ф5, Ф17–Ф20).
 *
 * Проверки идут по требованиям, а не по картинке: «выглядит как прототип»
 * проверить нечем, а «ручка несёт перетаскивание, а не строка» и «стрелка на
 * краю уводит Field через линию» — можно.
 *
 * Записи в конфиг здесь тоже проверяются, но иначе, чем в карте: карта
 * стережёт старую доску целиком, а тут важно, что вёрстка не собирает патчи
 * сама, а зовёт модель — то есть пишет ровно те же пути.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeNode, type StubNode } from "../harness/dom_stub.ts";
import { setupGlobals } from "../harness/obsidian_stub.ts";
import { createFieldsModel } from "../../src/ui/settings/custom/fields_model.ts";
/* Те же помощники, что и у доски: дерево значений собирает именно этот код. */
import * as deepStateModule from "../../src/core/order_deep_editor_state.js";
import {
  renderFieldsEditor,
  type FieldsViewState,
} from "../../src/ui/settings/custom/fields_editor_view.ts";
import { btn, type El } from "../../src/ui/settings/custom/dom.ts";
import { BLOCK_TEXTS, sayIn } from "../../src/ui/settings/texts_blocks.ts";
import { askNewFieldModal } from "../../src/ui/settings/custom/fields_editor.ts";
import { draftProblem, drawNewFieldPreview, freshDraft, previewValues } from "../../src/ui/settings/custom/new_field_dialog.ts";
import { CONTRAST_FLOOR, contrastRatio } from "../../src/ui/settings/custom/contrast.ts";

setupGlobals();

/* CommonJS-модуль приходит как default или как пространство имён — берём то,
   что есть: под esbuild и под стиранием типов это разные объекты. */
const deepState = (deepStateModule as { default?: unknown }).default || deepStateModule;

/* Часть замечаний заказчика — про вид, а не про поведение: ширина поля,
   заливка кнопки, столбик в ячейке шапки. Проверяются они по styles.css:
   вёрстку заглушка DOM не раскладывает, а правило прочитать может. */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

type Any = ReturnType<typeof JSON.parse>;

let passed = 0;
const ok = (what: string): void => { passed++; console.log("  ok   " + what); };

/* ---- окружение --------------------------------------------------------- */

/*
 * Нормализация Order для этих проверок. Урезанная — настоящая живёт в
 * `main.js` и тянет за собой полбандла, — но в главном она обязана вести
 * себя как настоящая: **выбрасывать ключи `<name>_sub` из `left` и
 * `right`**.
 *
 * До 2026-08-28 здесь они сохранялись, и это была подделка плагина: панель
 * получала состояние, которого плагин выдать не может. Один дефект на этом
 * уже зазеленел (переключатель дочернего Field, круг 7б), а два требования —
 * Ф3 и Ф20 — описывали строку дочернего Field, которой в живой панели не
 * бывает. Заказчик закрыл вопрос В7: строки нет, дочерность живёт уровнем
 * значения в таблице Values.
 */
function normalizePkmOrder(raw: Any): Any {
  const o = raw && typeof raw === "object" ? raw : {};
  const map = (x: Any) => (x && typeof x === "object" ? { ...x } : {});
  const drop = (arr: Any): string[] =>
    (Array.isArray(arr) ? arr : []).map(String).filter(k => !/_sub$/.test(k));
  return {
    left: drop(o.left),
    right: drop(o.right),
    lead: map(o.lead), labels: map(o.labels), strictNames: map(o.strictNames),
    types: map(o.types), active: map(o.active), freeRoam: map(o.freeRoam),
    enabled: map(o.enabled), propertiesByField: map(o.propertiesByField),
    /* Две карты дочернего Field (его слово 2026-09-19). Подделка обязана
       переносить их, как настоящий нормализатор: карта, которой подделка не
       знает, доезжает до конфига пустой, и проверка мерит подделку. */
    subWithoutParent: map(o.subWithoutParent), subAddsParent: map(o.subAddsParent),
    /* Третья — положение `Show when press Alt` (`З-36`), по той же причине. */
    subOnAlt: map(o.subOnAlt),
    /* Четвёртая — `Parent is Navigator` (PRD 10.13.269), по той же причине. */
    subNavigator: map(o.subNavigator),
    /* `Child tag format` (PRD 10.13.309), по той же причине. */
    subNested: map(o.subNested),
    /* Пятая — `YAML of navigator values` (PRD 10.13.272), по той же причине. */
    yamlNavigator: map(o.yamlNavigator),
    /* Шестая — `Use as MOC` у Link (тест 3 цикла 98), по той же причине. */
    useAsMoc: map(o.useAsMoc),
    /* Custom block (PRD 10.13.260) — тоже переносится, по той же причине. */
    custom: (Array.isArray(o.custom) ? o.custom : []).map((b: Any) => ({ ...b, keys: drop(b.keys) })),
  };
}

/** Тот же конфиг, что у карты записей: две панели, три Field, один дочерний. */
function makeConfig(): Any {
  return JSON.parse(JSON.stringify({
    ui: { pkmSubTab: "main" },
    pkm: {
      fields: {
        order: {
          left: ["status", "status_sub"],
          right: ["due"],
          lead: { left: "status", right: "due" },
          labels: { status: "Status", status_sub: "Status sub", due: "Due" },
          strictNames: { status: "status", due: "due" },
          types: { status: "tag", status_sub: "tag", due: "element" },
          active: { status: "yes", status_sub: "yes", due: "yes" },
          freeRoam: { status: "off", status_sub: "off", due: "off" },
          enabled: { status: true, status_sub: true, due: true },
          propertiesByField: { status: "status" },
        },
        tags: {
          fields: [
            {
              id: "status", orderKey: "status", prefix: "#",
              values: [{ token: "todo", active: true }, { token: "doing", active: true }],
            },
            {
              id: "status_sub", orderKey: "status_sub", prefix: "#", dependsOn: "status",
              values: [{ token: "early", allowedParentValues: ["todo"], active: true }],
            },
          ],
        },
        links: { fields: [{ id: "due", orderKey: "due", values: [] }] },
        elements: {
          fields: ["due"],
          byField: { due: { emoji: "!", format: "YYYY-MM-DD", increment: { mode: "command", command: "now" } } },
        },
      },
    },
    visual: {
      tags: {
        byTag: {
            status: {
              "#todo": { fillColor: "#222222", textColor: "#ffffff", visibility: "default", customText: "" },
              "#doing": { fillColor: "#ffff00", textColor: "#ffffff", visibility: "default", customText: "" },
              /*
               * Заливка задана, цвет текста — нет. Ровно тот случай, из-за
               * которого значок контраста появлялся не там (замечание
               * заказчика 2026-08-28): пузырь всё равно нарисован — цветом
               * темы, — и белое на жёлтом читается хуже белого на красном.
               */
          "#early": { fillColor: "#ffff00", textColor: "", visibility: "default", customText: "" },
          },
        },
      },
    },
  }));
}

interface Write { reason: string; patch: Any }

type NewFieldAnswer = { name: string; kind: "tag" | "wikilink" | "element" } | null;

/**
 * Подпись раздела правой колонки без служебных знаков.
 *
 * В строке подписи с 2026-09-21 стоят три узла: знак сворачивания (`З-34`),
 * сама подпись и «?». Проверка спрашивает подпись, а не текст строки целиком:
 * иначе она ловила бы каждое новое украшение соседей (У-258).
 */
function subTitle(node: StubNode): string {
  return String(node.textContent || "").replace(/[?▸▾]/g, "").trim();
}

function makeView(opts?: {
  t?: (key: string, fallback: string) => string;
  /** Настройки панели вне ветки `visual.tags.*`: их редактор читает через `ctx`. */
  panel?: Record<string, unknown>;
  /** Команды плагина для раздела `Commands` (`З-33`); нет — нет и раздела. */
  commands?: ReadonlyArray<{ id: string; name: string; group?: string }>;
  /** Назначенные хоткеи: ключ — полный идентификатор `<плагин>:<id>`. */
  hotkeys?: Record<string, unknown>;
}): {
  host: StubNode;
  writes: Write[];
  /** Записи через шов панели: не патч модели, а `ctx.set` (10.13.86). */
  sets: Array<{ path: string; value: unknown }>;
  notices: string[];
  state: FieldsViewState;
  draw: () => void;
  model: ReturnType<typeof createFieldsModel>;
  /** Сколько раз вёрстка спросила про новый Field. */
  asked: unknown[];
  /** Чем окно ответит в следующий раз. */
  reply: (v: NewFieldAnswer) => void;
  /** Имена Fields, про удаление которых спросили. */
  asksDelete: string[];
  /** Чем ответит окно подтверждения удаления. */
  confirm: (v: boolean) => void;
  /** Переименования, дошедшие до заметки конфига. */
  renames: Array<[string, string]>;
  /** Имена Fields, про переименование которых спросило окно (1.4.1.2.2). */
  asksRename: string[];
  /** Чем окно переименования ответит в следующий раз; null — отказ. */
  renameTo: (v: string | null) => void;
  /** Строки поиска, с которыми открывали экран хоткеев Obsidian (`З-33`). */
  opened: string[];
  /** Custom block: о чём спросили окна имени и удаления, и чем они ответят. */
  asksBlock: Array<{ name: string; fields?: readonly string[] }>;
  blockAnswer: (v: { rename?: string | null; confirm?: boolean }) => void;
} {
  const cfg = makeConfig();
  const writes: Write[] = [];
  const notices: string[] = [];
  const merge = (dst: Any, src: Any): void => {
    for (const key of Object.keys(src || {})) {
      const v = src[key];
      if (v && typeof v === "object" && !Array.isArray(v)) {
        if (!dst[key] || typeof dst[key] !== "object") dst[key] = {};
        merge(dst[key], v);
      } else dst[key] = v;
    }
  };
  const renames: Array<[string, string]> = [];
  const plugin = {
    getConfig: () => cfg,
    setConfigPatch(patch: Any, reason: string) {
      writes.push({ reason: String(reason || ""), patch });
      merge(cfg, patch);
    },
    async renameStrictNameInConfigNote(from: string, to: string) { renames.push([from, to]); },
  };
  const model = createFieldsModel({
    plugin: plugin as never,
    normalizePkmOrder,
    pkmOrderFields: [],
    cfg,
    deepState: deepState as never,
  });
  /*
   * Настройки панели для колонки Preview. Пузырь Value рисуется тем же кодом,
   * что и живые предпросмотры, и тому нужны размеры тега; в проверке они
   * стоят по сотне, то есть «как в теме».
   */
  const panel: Record<string, unknown> = { ...(opts && opts.panel ? opts.panel : {}) };
  /*
   * Платформа нужна разделу `Commands` (`З-33`): список команд живёт в
   * плагине, и без него раздела нет вовсе. Подделан ровно шов —
   * `listOwnCommands`, менеджер хоткеев и окно настроек, — а не сам список:
   * что в нём лежит, задаёт проверка.
   */
  const opened: string[] = [];
  const ctxPlatform = opts && opts.commands
    ? {
      /* Конфиг платформы спрашивает подсказчик свойств заметки: шов один на
         весь блок, и подделка обязана быть не беднее его (У-45). */
      getConfig: () => cfg,
      plugin: {
        manifest: { id: "inline-overhaul", name: "inlineOverhaul" },
        listOwnCommands: () => opts.commands as readonly unknown[],
        app: {
          hotkeyManager: { customKeys: (opts.hotkeys || {}) as Record<string, unknown> },
          setting: { open: () => {}, openTabById: () => ({ setQuery: (q: string) => { opened.push(q); } }) },
        },
      },
    }
    : undefined;
  const sets: Array<{ path: string; value: unknown }> = [];
  const ctx = {
    get: (path: string) => (path.startsWith("visual.tags.")
      ? 100
      : (Object.prototype.hasOwnProperty.call(panel, path) ? panel[path] : undefined)),
    set: async (path: string, value: unknown) => {
      sets.push({ path, value });
      panel[path] = value;
    },
    run: async () => {},
    watch: () => () => {},
    ...(ctxPlatform ? { platform: ctxPlatform } : {}),
    /* Подстановка текста, когда проверка её задала: так спрашивается, доезжает
       ли перевод до нарисованного (10.13.47). */
    ...(opts && opts.t ? { t: opts.t } : {}),
  };
  const state: FieldsViewState = { selected: "" };
  /* Ответ окна `Add Field`: его подставляет проверка, а в панели — Modal. */
  const asked: unknown[] = [];
  let answer: NewFieldAnswer = { name: "client", kind: "wikilink" };
  /* Ответ окна удаления: по умолчанию человек подтверждает. */
  const asksDelete: string[] = [];
  let confirms = true;
  /* Ответ окна переименования: по умолчанию человек его закрывает. */
  const asksRename: string[] = [];
  let renameAnswer: string | null = null;
  const asksBlock: Array<{ name: string; fields?: readonly string[] }> = [];
  let blockRename: string | null = null;
  let blockConfirm = true;
  const host = makeNode("div");
  let cleanup: (() => void) | null = null;
  const draw = (): void => {
    if (cleanup) cleanup();
    host.empty();
    cleanup = renderFieldsEditor(host as unknown as El, {
      model,
      ctx: ctx as never,
      state,
      enabled: true,
      showTips: true,
      redraw: draw,
      notice: (t: string) => { notices.push(t); },
      askNewField: done => { asked.push(null); done(answer); },
      confirmDeleteField: (name, done) => { asksDelete.push(name); done(confirms); },
      askRename: (name, done) => { asksRename.push(name); done(renameAnswer); },
      askRenameBlock: (name, done) => { asksBlock.push({ name }); done(blockRename); },
      confirmDeleteBlock: (name, fields, done) => { asksBlock.push({ name, fields }); done(blockConfirm); },
    });
  };
  draw();
  return {
    host, writes, sets, notices, state, draw, model, asked, asksDelete, renames, asksRename,
    reply: (v: NewFieldAnswer) => { answer = v; },
    confirm: (v: boolean) => { confirms = v; },
    renameTo: (v: string | null) => { renameAnswer = v; },
    asksBlock,
    blockAnswer: (v) => {
      if (v.rename !== undefined) blockRename = v.rename;
      if (v.confirm !== undefined) blockConfirm = v.confirm;
    },
    /** Строки поиска, с которыми открывали экран хоткеев Obsidian. */
    opened,
  };
}

/* ---- разбор дерева ------------------------------------------------------ */

/** `Add Field` — по подписи, а не по месту: рядом стоит `Add Block` (правило 5). */
function addFieldButton(root: StubNode): StubNode {
  const b = all(root, "io-btn").find(n => n.getAttribute("aria-label") === "Add a Field");
  assert.ok(b, "кнопки `Add Field` нет");
  return b as StubNode;
}

function all(root: StubNode, cls: string): StubNode[] {
  const out: StubNode[] = [];
  const walk = (n: StubNode): void => {
    if (n.classList.contains(cls)) out.push(n);
    n.children.forEach(walk);
  };
  walk(root);
  return out;
}

function one(root: StubNode, cls: string): StubNode {
  const found = all(root, cls);
  assert.equal(found.length, 1, "ждали ровно один ." + cls + ", нашли " + found.length);
  return found[0] as StubNode;
}

/**
 * Имя строки короткого имени: она же и подпись у поля ввода.
 *
 * Берётся у каталога текстов, а не переписывается сюда: 2026-09-21 его слово
 * В-166 сменило написание на `tagWheel`, и литерал покраснел не на дефекте, а
 * на собственной копии имени (У-229, правило 151).
 */
const SHORT_NAME = String(
  (BLOCK_TEXTS["field-editor"] as Readonly<Record<string, string>>).SHORT_NAME_NAME);

/** Строка имени в TagWheel: своя строка ниже шапки (шестой круг). */
function shortRowOf(host: StubNode): StubNode {
  const row = all(host, "io-item").find(r =>
    all(r, "io-item__name").some(n => String(n.textContent || "").trim() === SHORT_NAME));
  assert.ok(row, "строка «" + SHORT_NAME + "» не нашлась");
  return row as StubNode;
}

/** Поле ввода в этой строке. */
function shortInput(host: StubNode): StubNode {
  const input = all(shortRowOf(host), "io-text")[0];
  assert.ok(input, "в строке «" + SHORT_NAME + "» нет поля ввода");
  return input as StubNode;
}

/** Строки списка в том порядке, в каком они нарисованы. */
function rowsOf(host: StubNode): StubNode[] {
  return all(host, "io-fields__item");
}

function nameIn(row: StubNode): string {
  const n = all(row, "io-fields__name")[0];
  return n ? String(n.textContent || "").trim() : "";
}

/** Порядок строк по сторонам: так читается результат любого переноса. */
function layout(host: StubNode): { left: string[]; right: string[] } {
  const sides = all(host, "io-side");
  const names = (s: StubNode): string[] => rowsOf(s).map(nameIn);
  return { left: names(sides[0] as StubNode), right: names(sides[1] as StubNode) };
}

function gripOf(row: StubNode): StubNode {
  return one(row, "io-grip");
}

function arrowsOf(row: StubNode): StubNode[] {
  const tools = all(row, "io-fields__tools")[0];
  /* Глаз Field стоит в том же ряду кнопок, стрелкой он не считается. */
  return tools ? tools.children.filter(c => String(c.tagName) === "BUTTON" && !c.classList.contains("io-eye")) : [];
}

/** Перетаскивание: взяли за ручку одной строки, бросили на другую. */
function dragOnto(from: StubNode, target: StubNode): void {
  gripOf(from).dispatch("dragstart", { preventDefault() {}, stopPropagation() {}, dataTransfer: null });
  target.dispatch("drop", { preventDefault() {}, stopPropagation() {}, dataTransfer: null });
}

/** Перетаскивание в пустое место стороны: Field встаёт в её конец. */
function dragToSide(from: StubNode, side: StubNode): void {
  gripOf(from).dispatch("dragstart", { preventDefault() {}, stopPropagation() {}, dataTransfer: null });
  side.dispatch("drop", { preventDefault() {}, stopPropagation() {}, dataTransfer: null });
}

/* ---- Ф1: две стороны и линия между ними -------------------------------- */
{
  const v = makeView();
  const labels = all(v.host, "io-side__label").map(n => String(n.textContent || "").trim());
  assert.deepEqual(labels, ["Left Block", "Right Block"],
    "список Fields делится ровно на Left Block и Right Block");
  assert.equal(all(v.host, "io-side__rule").length, 1, "стороны разделены одной линией");
  ok("Ф1: список Fields разделён на Left Block и Right Block пунктирной линией");

  assert.deepEqual(layout(v.host), { left: ["Status"], right: ["Due"] },
    "стороной строки задан Block, в который Field пишется");
  ok("Ф1: сторона строки и есть Block, отдельной настройки стороны нет");
}

/* ---- Ф19: строка — контейнер, а не кнопка ------------------------------ */
{
  const v = makeView();
  const row = rowsOf(v.host)[0] as StubNode;
  assert.equal(row.tagName, "DIV", "строка списка не кнопка");
  assert.equal(row.getAttribute("aria-current"), "true", "выбранная строка помечена aria-current");
  /* Строк в фикстуре две: `Status` и `Due`. Дочерний Field строки не даёт
     (В7), поэтому невыбранная — вторая, а не третья. */
  assert.equal(rowsOf(v.host)[1]?.getAttribute("aria-current"), "false",
    "невыбранная строка помечена явно, а не отсутствием пометки");
  const pick = one(row, "io-fields__pick");
  assert.equal(pick.tagName, "BUTTON", "выбор Field — кнопка внутри строки");
  assert.equal(gripOf(row).getAttribute("role"), "button", "ручка объявлена кнопкой");
  assert.equal(arrowsOf(row).length, 2, "у строки две стрелки");
  ok("Ф19: строка — контейнер с ручкой, кнопкой выбора и двумя стрелками");
}

/* ---- Ф2: перетаскивание несёт ручка, а не строка ----------------------- */
{
  const v = makeView();
  const row = rowsOf(v.host)[0] as StubNode;
  assert.equal(gripOf(row).draggable, true, "ручка перетаскивается");
  assert.equal(row.draggable, false, "строка сама не перетаскивается: внутри неё поля ввода");
  ok("Ф2: draggable стоит на ручке, а не на строке");
}

/* ---- Ф4: чип типа со своим цветом -------------------------------------- */
{
  const v = makeView();
  /* В списке тип — точка цвета типа с подписью в подсказке: чип съедал имя
     Field (его 💬 к тесту 1 цикла 127). Чипа в списке быть не должно. */
  const list = all(v.host, "io-fields__list")[0] as StubNode;
  assert.equal(all(list, "io-chip").length, 0, "в списке Fields чипа типа нет — имя занимает строку");
  const dots = all(list, "io-typedot").map(c => ({
    text: String(c.getAttribute("aria-label") || ""),
    bg: c.style.getPropertyValue("--io-chip-bg"),
  }));
  assert.deepEqual(dots.map(c => c.text), ["Tag", "Element"],
    "тип назван подсказкой точки тем же словом, что в окне Add a Field (его ответ 2026-10-07)");
  assert.equal(dots[0]?.bg, "var(--io-type-tag)", "цвет типа приходит переменной, а не литералом");
  assert.equal(dots[1]?.bg, "var(--io-type-element)", "у element свой цвет типа");
  /* Бренд-бук (`В-198`): тег — янтарь, и белый на нём не читается. Текст чипа
     в шапке выбранного Field приходит парой к заливке, и у тега он свой. */
  const headChip = (): StubNode => all(v.host, "io-chip--typed")[0] as StubNode;
  assert.equal(headChip().style.getPropertyValue("--io-chip-fg"), "var(--io-type-tag-ink)", "на янтаре тега текст обязан быть тёмным");
  one(rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode, "io-fields__pick").click();
  assert.equal(headChip().style.getPropertyValue("--io-chip-fg"), "var(--text-on-accent)", "у остальных — белый темы");

  /*
   * Контраст пар спрашивается у самих значений в `styles.css`, тем же
   * помощником, что проверяет цвета Value в панели. Белый темы на подложке
   * акцента — `#ffffff` в теме Obsidian по умолчанию.
   */
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  const hex = (name: string): string => {
    const m = new RegExp("--" + name + ":\\s*(#[0-9a-fA-F]{6})").exec(css);
    assert.ok(m, "в styles.css нет --" + name);
    return m![1]!;
  };
  const pairs: Array<[string, string, string]> = [
    ["тег", hex("io-type-tag"), hex("io-type-tag-ink")],
    ["ссылка", hex("io-type-link"), "#ffffff"],
    ["emoji", hex("io-type-element"), "#ffffff"],
  ];
  for (const [what, bg, fg] of pairs) {
    const r = contrastRatio(bg, fg);
    assert.ok(r >= CONTRAST_FLOOR, what + ": " + bg + " против " + fg + " — " + r.toFixed(2) + ":1, ниже порога " + CONTRAST_FLOOR);
  }
  assert.ok(contrastRatio(hex("io-type-tag"), "#ffffff") < CONTRAST_FLOOR,
    "положительный контроль: белый на янтаре обязан проваливать порог — иначе свой текст тегу не нужен");
  ok("Ф4: тип показан чипом с цветом типа, цвет задан переменной");
}

/* ---- Ф18: узел стрелок есть в каждой строке ---------------------------- */
{
  const v = makeView();
  for (const row of rowsOf(v.host)) {
    assert.equal(all(row, "io-fields__tools").length, 1,
      "узел стрелок в каждой строке: место под них стили дают строке, с которой работают (💬 к тесту 1 цикла 127)");
  }
  ok("Ф18: узел стрелок есть в каждой строке");
}

/* ---- Ф3: строки дочернего Field в списке нет --------------------------- */
{
  /*
   * Решение заказчика 2026-08-28 (вопрос В7). У дочернего Field своей строки
   * в списке Fields нет: дочерность — это уровень значения в таблице Values
   * родителя, и так же устроен прототип.
   *
   * Проверка стоит на фикстуре, где `order.left` СОДЕРЖИТ ключ `status_sub`:
   * так его записал бы невнимательный патч. Нормализация Order обязана
   * выбросить его сама — как настоящая из `main.js`, — и тогда строки не
   * будет, откуда бы ключ ни взялся.
   *
   * Прежде здесь стояли три проверки на поведение этой строки (Ф20 — нет
   * стрелок, Ф3 — тянется за родителем, бросок на неё). Все три проходили
   * только потому, что нормализация в этом файле ключ сохраняла: панель
   * получала состояние, которого плагин выдать не может.
   */
  const v = makeView();
  const names = rowsOf(v.host).map(nameIn);
  assert.ok(names.includes("Status"), "родитель в списке есть");
  assert.ok(!names.includes("Status sub"),
    "а дочернего Field в списке нет, хотя его ключ лежит в order.left фикстуры");
  assert.equal(all(v.host, "io-fields__item--child").length, 0,
    "и ни одной строки, помеченной дочерней");
  ok("Ф3: у дочернего Field своей строки в списке Fields нет (В7)");
}

/* ---- Ф3: Block переносится целиком ------------------------------------- */
{
  const v = makeView();
  const sides = all(v.host, "io-side");
  const parent = rowsOf(v.host).find(r => nameIn(r) === "Status") as StubNode;
  dragToSide(parent, sides[1] as StubNode);
  assert.deepEqual(layout(v.host), { left: [], right: ["Due", "Status"] },
    "Field переехал в другой Block");
  ok("Ф3: перетаскивание переносит Field между Block");
}

/* ---- Ф1: бросок на строку ставит Field перед ней ----------------------- */
{
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  const status = rowsOf(v.host).find(r => nameIn(r) === "Status") as StubNode;
  dragOnto(due, status);
  assert.deepEqual(layout(v.host), { left: ["Due", "Status"], right: [] },
    "бросок на строку ставит Field перед ней и меняет сторону");
  ok("Ф1: бросок на строку меняет и порядок, и сторону");

  /*
   * Прогон 2026-10-02, H3.5: в своей стороне Field встаёт на место строки, на
   * которую брошен, — сверху вниз за ней, как правило Smart Rules и строка
   * Binder. Прежде бросок на соседа снизу не двигал Field вовсе.
   */
  const row = (name: string): StubNode => rowsOf(v.host).find(r => nameIn(r) === name) as StubNode;
  dragOnto(row("Due"), row("Status"));
  assert.deepEqual(layout(v.host).left, ["Status", "Due"], "бросок на соседа снизу не сдвинул Field");
  dragOnto(row("Due"), row("Status"));
  assert.deepEqual(layout(v.host).left, ["Due", "Status"], "снизу вверх Field встаёт перед строкой");
  ok("Field встаёт на место строки, на которую брошен, в обе стороны");
}

/* ---- Бросок на подпись стороны ставит Field первым --------------------- */
/*
 * Замечание заказчика 2026-09-12: «в io-fields-list неудобно работает
 * drag-n-drop — при переносе fields в left block не могу их перетащить на
 * верхнее значение: при наведении выше первого поля выделяется сразу вся
 * таблица, и при отжатии поле перемещается в конец этого block».
 *
 * Так и было. Выше первой строки лежит только подпись стороны, своего броска у
 * неё не было, и событие доставалось стороне целиком — а сторона значит «в
 * конец». Места, которое значит «в начало», не было вовсе: стрелка вверх у
 * первой строки уводит Field на другую сторону, а не поднимает его.
 *
 * Контроль стоит первой половиной самой проверки: сначала Field переносится в
 * конец стороны, и только потом — на подпись. Без него утверждение «Due первый»
 * было бы зелёным и в фикстуре, где он первый и так.
 *
 * Мутация: вернуть в обработчике подписи бросок без `beforeKey` — и проверка
 * краснеет.
 */
{
  const v = makeView();
  const sides = all(v.host, "io-side");
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  dragToSide(due, sides[0] as StubNode);
  assert.deepEqual(layout(v.host), { left: ["Status", "Due"], right: [] },
    "контроль: Field не встал в конец левой стороны, и поднимать нечего");

  const cap = one(all(v.host, "io-side")[0] as StubNode, "io-side__cap");
  const moved = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  dragToSide(moved, cap);
  assert.deepEqual(layout(v.host), { left: ["Due", "Status"], right: [] },
    "бросок на подпись стороны обязан ставить Field первым, а не в конец");
  ok("бросок на подпись стороны ставит Field перед первой строкой");
}

/* ---- Ф17: стрелка на краю уводит Field через линию --------------------- */
{
  const v = makeView();
  const status = rowsOf(v.host).find(r => nameIn(r) === "Status") as StubNode;
  /* Status — единственный верхнеуровневый Field слева, то есть он и низ. */
  (arrowsOf(status)[1] as StubNode).click();
  assert.deepEqual(layout(v.host), { left: [], right: ["Status", "Due"] },
    "вниз с низа Left Block — в начало Right Block");
  ok("Ф17: стрелка вниз с низа Left Block уводит Field в начало Right Block");
}
{
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  /* Due — единственный Field справа, то есть он и верх. */
  (arrowsOf(due)[0] as StubNode).click();
  assert.deepEqual(layout(v.host), { left: ["Status", "Due"], right: [] },
    "вверх с верха Right Block — в конец Left Block");
  ok("Ф17: стрелка вверх с верха Right Block уводит Field в конец Left Block");
}

/* ---- Ф17: внутри стороны стрелки просто меняют порядок ----------------- */
{
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  (arrowsOf(due)[0] as StubNode).click();
  const status = rowsOf(v.host).find(r => nameIn(r) === "Status") as StubNode;
  (arrowsOf(status)[1] as StubNode).click();
  assert.deepEqual(layout(v.host), { left: ["Due", "Status"], right: [] },
    "шаг вниз внутри стороны меняет порядок, а не сторону");
  ok("Ф17: внутри стороны стрелка меняет порядок");
}

/* ---- Ф5 и ПЗ2: добавление и пустое состояние --------------------------- */
{
  const v = makeView();
  /* Кнопка ищется по тому, что делает, а не по месту (правило 5). */
  const add = all(v.host, "io-btn").find(n => n.getAttribute("aria-label") === "Add a Field") as StubNode;
  assert.ok(add, "кнопки `Add Field` нет");
  assert.equal(String(add.textContent || "").trim(), "Add Field", "кнопка называется Add Field");
  /* Акцентная: заказчик просил, чтобы добавление было видно (2026-08-27,
     отменяет прежнее «нейтральная» из Ф5). */
  assert.ok(add.classList.contains("io-btn--cta"),
    "кнопка акцентная: заказчик просил, чтобы добавление было видно");
  add.click();
  assert.equal(v.asked.length, 1, "кнопка спрашивает имя и тип, а не заводит Field молча");
  /*
   * Дочерний Field заводится только у типа `tag`, а здесь тип `wikilink`:
   * так делала и старая доска, и трогать это здесь нельзя — Ф12 велит
   * сохранить поведение, а не поправить его заодно с вёрсткой.
   */
  assert.deepEqual(layout(v.host).right, ["Due", "client"],
    "новый Field встаёт в Right Block под тем именем, что назвали в окне");
  assert.equal(v.state.selected, "client", "новый Field сразу выбран: за добавлением идёт настройка");
  const chips = all(all(v.host, "io-fields__list")[0] as StubNode, "io-typedot")
    .map(c => String(c.getAttribute("aria-label") || ""));
  assert.ok(chips.includes("Link"), "тип из окна доехал до Field: без окна Link создать нечем");
  ok("Ф5: Add Field — нейтральная кнопка, окно спрашивает имя и тип");
}
{
  const v = makeView();
  v.reply(null);
  addFieldButton(v.host).click();
  assert.deepEqual(v.writes, [], "отказ в окне ничего не пишет");
  ok("отказ в окне Add Field не создаёт Field");
}
{
  const v = makeView();
  v.reply({ name: "не имя!", kind: "tag" });
  addFieldButton(v.host).click();
  assert.deepEqual(v.writes, [], "негодное имя до конфига не доходит");
  assert.equal(v.notices.length, 1, "человеку сказали, почему Field не создан");
  ok("негодное имя из окна отклоняется с объяснением");
}
{
  const v = makeView();
  const sides = all(v.host, "io-side");
  const status = rowsOf(v.host).find(r => nameIn(r) === "Status") as StubNode;
  dragToSide(status, sides[1] as StubNode);
  const empty = all(v.host, "io-side__empty");
  assert.equal(empty.length, 1, "у опустевшей стороны есть пустое состояние");
  assert.equal(String(empty[0]?.textContent || "").trim(), "nothing on this side",
    "пустое состояние говорит о стороне, а не «нет данных»");
  ok("ПЗ2: у пустой стороны есть своё состояние");
}

/* ---- записи идут через модель, а не мимо ------------------------------- */
{
  const v = makeView();
  const sides = all(v.host, "io-side");
  const status = rowsOf(v.host).find(r => nameIn(r) === "Status") as StubNode;
  dragToSide(status, sides[1] as StubNode);
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:dnd"],
    "перенос Field — одна запись с той же причиной, что и в старой доске");
  const order = v.writes[0]?.patch?.pkm?.fields?.order;
  assert.deepEqual(order.left, [], "левый Block опустел");
  /* Ключа `status_sub` в списках Order нет и быть не может: настоящий
     `normalizePkmOrder` выбрасывает его из `left` и `right` (В7). Раньше
     здесь ждали его третьим — но только потому, что нормализация в этом
     файле его сохраняла. */
  assert.deepEqual(order.right, ["due", "status"], "правый Block получил перенесённый Field");
  assert.ok(Object.prototype.hasOwnProperty.call(order, "lead"),
    "надгробия lead на месте: без них исчезнувший ведущий Field воскреснет слиянием патчей");
  ok("записи: перенос пишет то же, что старая доска — модель одна на обе вёрстки");
}

/* ---- выключенный модуль ------------------------------------------------ */
{
  const cfg = makeConfig();
  const writes: Write[] = [];
  const model = createFieldsModel({
    plugin: {
      getConfig: () => cfg,
      setConfigPatch: (patch: Any, reason: string) => { writes.push({ reason, patch }); },
    } as never,
    normalizePkmOrder,
    pkmOrderFields: [],
    cfg,
    deepState: deepState as never,
  });
  const host = makeNode("div");
  renderFieldsEditor(host as unknown as El, {
    model,
    ctx: { get: () => 100, set: async () => {}, run: async () => {}, watch: () => () => {} } as never,
    state: { selected: "" },
    enabled: false,
    showTips: true,
    redraw: () => {},
    notice: () => {},
    askNewField: done => done(null),
    confirmDeleteField: (_name, done) => done(false),
  });
  const row = rowsOf(host)[0] as StubNode;
  assert.equal(gripOf(row).draggable, false, "у выключенного модуля Field не перетаскивается");
  assert.equal((arrowsOf(row)[0] as StubNode).disabled, true, "стрелки выключены вместе с модулем");
  (arrowsOf(row)[0] as StubNode).click();
  assert.deepEqual(writes, [], "выключенный модуль ничего не пишет");

  /*
   * Образец, на котором запрет обязан краснеть (У-113, У-127). «Ничего не
   * пишет» — утверждение об отсутствии, и зелено оно и тогда, когда нажатие
   * вообще ни до чего не доходит: другая стрелка, другой ряд, сломанный шов
   * записи. Поэтому рядом стоит тот же ряд и та же стрелка при включённом
   * модуле: там запись обязана быть.
   */
  const liveWrites: Write[] = [];
  const liveCfg = makeConfig();
  const liveModel = createFieldsModel({
    plugin: {
      getConfig: () => liveCfg,
      setConfigPatch: (patch: Any, reason: string) => { liveWrites.push({ reason, patch }); },
    } as never,
    normalizePkmOrder,
    pkmOrderFields: [],
    cfg: liveCfg,
    deepState: deepState as never,
  });
  const liveHost = makeNode("div");
  renderFieldsEditor(liveHost as unknown as El, {
    model: liveModel,
    ctx: { get: () => 100, set: async () => {}, run: async () => {}, watch: () => () => {} } as never,
    state: { selected: "" },
    enabled: true,
    showTips: true,
    redraw: () => {},
    notice: () => {},
    askNewField: done => done(null),
    confirmDeleteField: (_name, done) => done(false),
  });
  const liveRow = rowsOf(liveHost)[0] as StubNode;
  assert.equal((arrowsOf(liveRow)[0] as StubNode).disabled, false,
    "положительный контроль: у включённого модуля та же стрелка обязана быть живой");
  (arrowsOf(liveRow)[0] as StubNode).click();
  assert.ok(liveWrites.length > 0,
    "положительный контроль: у включённого модуля то же нажатие не написало ничего —"
    + " значит запрет выше зелен от того, что нажатие никуда не доходит");

  ok("выключенный модуль показывает список и ничего не меняет");
}

/* ---- подсказка списка: два блока и легенда значков (его 💬 к тесту 1 цикла 131) ---- */
{
  const v = makeView();
  const head = all(v.host, "io-fields__colhead")[0] as StubNode;
  assert.equal(all(v.host, "io-legend").length, 0, "до нажатия «?» легенды нет");
  one(head, "io-help").click();
  const legend = one(v.host, "io-legend");
  const parts = all(legend, "io-legend__part").map(p => String(one(p, "io-legend__head").textContent));
  assert.deepEqual(parts.map(t => t.split(" ")[0]), ["Blocks", "Fields"], "два смысловых блока: Blocks, затем Fields");
  const marks = all(legend, "io-legend__mark").map(m => String(m.textContent));
  for (const g of ["⠿", "↑ ↓", "✎", "Left Block", "Right Block"]) assert.ok(marks.includes(g), "в легенде нет строки для " + g);
  assert.equal(all(legend, "io-danger__icon").length, 1, "корзина custom block — своей строкой");
  const kinds = all(legend, "io-typedot").map(t => String(t.className).split("io-typedot--")[1]);
  assert.deepEqual(kinds, ["tag", "wikilink", "element", "command"], "плитка каждого типа — своей строкой");
  /* Плитки списка — те же знаки, что в легенде: разойтись им не на чем. */
  for (const t of all(one(v.host, "io-fields__list"), "io-typedot")) {
    assert.ok(all(legend, "io-typedot").some(l => l.textContent === t.textContent), "знак списка " + t.textContent + " в легенде не объяснён");
  }
  ok("подсказка списка Fields: Blocks и Fields, у каждого значка строка легенды");
}

/* ---- Ф6: правая колонка — выбранный Field ------------------------------ */
{
  const v = makeView();
  const title = one(v.host, "io-fields__title");
  const heading = title.children.find(c => String(c.tagName) === "H4") as StubNode;
  assert.equal(String(heading.textContent || "").trim(), "status",
    "первым в правой колонке — системное имя Field, оно же имя в заметке конфига");
  assert.equal(all(title, "io-text--name").length, 0,
    "и это заголовок, а не поле: имя задаётся один раз в окне Add Field");
  const chip = all(title, "io-chip")[0] as StubNode;
  assert.equal(String(chip.textContent || "").trim(), "Tag", "тип показан тем же чипом, что и в списке");
  ok("Ф6: шапка правой колонки показывает системное имя и тип выбранного Field");
}
{
  const v = makeView();
  const short = shortInput(v.host);
  assert.equal(short.placeholder, "status",
    "пока короткого имени нет, подсказкой в поле стоит полное");
  assert.equal(short.value, "Status", "короткое имя показано текущим значением");
  short.value = "Stat";
  short.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:label:status"],
    "короткое имя пишется той же записью, что и в старой доске");
  assert.equal(shortInput(v.host).value, "Stat", "новое короткое имя видно сразу");
  ok("Ф6: короткое имя правится и пишется в labels");
}
{
  const v = makeView();
  const short = shortInput(v.host);
  short.value = "   ";
  short.dispatch("change");
  assert.deepEqual(v.writes, [], "пустое короткое имя не пишется: так вела себя и старая доска (Ф12)");
  ok("Ф12: пустое короткое имя не стирает прежнее");
}

/* ---- Ф6: удаление красное и с подтверждением --------------------------- */
{
  const v = makeView();
  const del = one(v.host, "io-danger");
  assert.equal(del.getAttribute("aria-label"), "Delete the Field status",
    "кнопка говорит, какой именно Field удалит");
  v.confirm(false);
  del.click();
  assert.deepEqual(v.asksDelete, ["status"], "кнопка спрашивает, а не удаляет сразу");
  assert.deepEqual(v.writes, [], "отказ ничего не пишет");
  ok("Ф6: удаление Field спрашивает подтверждение, отказ ничего не меняет");
}
{
  const v = makeView();
  one(v.host, "io-danger").click();
  assert.deepEqual(v.writes.map(w => w.reason),
    ["pkm:behavior:order:delete:status", "pkm:behavior:delete-field:status"],
    "подтверждённое удаление пишет теми же двумя записями, что и старая доска");
  assert.deepEqual(layout(v.host), { left: [], right: ["Due"] },
    "Field ушёл вместе со своим дочерним");
  const left = one(v.host, "io-fields__title").children
    .find(c => String(c.tagName) === "H4") as StubNode;
  assert.equal(String(left.textContent || "").trim(), "due",
    "после удаления выбранного Field выбор переходит к первому оставшемуся");
  ok("Ф6: подтверждённое удаление уносит Field с дочерним и переводит выбор");
}

/* ---- Ф6: Behavior — это freeRoam, подписи другие, значения прежние ----- */
{
  const v = makeView();
  const mode = all(v.host, "io-select").find(n =>
    String(n.getAttribute("aria-label") || "").startsWith("Behavior for")) as StubNode;
  const labels = mode.children.map(c => String(c.textContent || "").trim());
  const values = mode.children.map(c => String(c.value || ""));
  /* `Free` снят 2026-09-24 (PRD 10.13.260, `В-203`): вставка у каретки
     уехала в custom block. Значения двух оставшихся прежние (З1). */
  assert.deepEqual(labels, ["Strict", "Insert only"], "подписи режима размещения по З1");
  assert.deepEqual(values, ["off", "minimal"], "значения в конфиге остались прежними (З1)");
  assert.equal(mode.value, "off", "показан текущий режим Field");
  mode.value = "minimal";
  mode.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:freeroam:status"],
    "Behavior пишется тем же freeRoam, что и в старой доске");
  ok("Ф6: Behavior меняет freeRoam, подписи новые, значения прежние");
}

/* ---- шапка правой колонки одна на все типы Field ------------------------ */
{
  /*
   * **Его слово 2026-09-13** (`Скриншоты`): «при field=emoji в шапке стоит
   * emoji — сделай, чтобы у всех был хедер Values». Прежде здесь требовалось
   * обратное: у Field типа `element` колонка называлась именем типа, потому
   * что списка значений у него нет. Шапка, однако, называет **колонку**, а не
   * содержимое, и от смены Field в списке её имя прыгало.
   *
   * Тип Field при этом никуда не делся — он стоит чипом рядом с именем, и
   * рядом стоит контроль на это: иначе «у всех Values» выполнялось бы и у
   * панели, которая тип потеряла совсем.
   */
  const v = makeView();
  /* Подпись шапки лежит первым узлом: за ней стоят «?» и переключатель
     высоты таблицы, и `textContent` ячейки читался бы вместе с ними. */
  const headText = () => all(v.host, "io-fields__colhead")
    .map(n => String((n.children[0] as StubNode | undefined)?.textContent || "").trim());
  assert.deepEqual(headText(), ["Fields", "Values"],
    "у Field с Values правая колонка называется Values");
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  assert.deepEqual(headText(), ["Fields", "Values"],
    "шапка правой колонки одна на все типы Field");
  const chips = all(v.host, "io-chip--typed").map(n => String(n.textContent || "").trim());
  assert.ok(chips.includes("Element"),
    "контроль: тип Field обязан остаться виден чипом — " + JSON.stringify(chips));
  ok("Ф6: шапка правой колонки одна на все типы, тип виден чипом");
}

/* ---- два режима высоты таблицы Fields ---------------------------------- */

/*
 * Заказ заказчика 2026-09-12: «у этой таблицы было 2 режима — развернутый
 * (как сейчас) и обычный (заданная высота таблицы fields со скроллингом) …
 * переключатель … в шапке fields справа, справа от хедера values».
 *
 * Карта записей редактора этот контрол **не видит**: он пишет через шов
 * панели (`ctx.set`), а не патчем модели, и в карте стоит «без записи».
 * Значит спрашивать про него надо здесь — иначе он не закреплён ничем.
 */
const HEIGHT_PATH = "ui.fieldsTableFixedHeight";

function heightBtn(host: StubNode): StubNode {
  const head = one(host, "io-fields__colhead--detail");
  const found = all(head, "io-fields__height");
  assert.equal(found.length, 1, "переключатель высоты стоит в шапке правой колонки, и он один");
  /* Место названо заказчиком дословно: по правой границе шапки, то есть
     последним в ней. Знак «?» стоит до него. */
  assert.equal(head.children[head.children.length - 1], found[0],
    "переключатель высоты стоит последним в шапке — по её правой границе");
  return found[0] as StubNode;
}

{
  const v = makeView();
  assert.equal(one(v.host, "io-fields").classList.contains("io-fields--fixed"), false,
    "по умолчанию таблица развёрнута — как было всегда");
  const b = heightBtn(v.host);
  assert.equal(String(b.textContent || "").trim(), "▾", "знак показывает развёрнутый режим");
  assert.equal(b.getAttribute("aria-pressed"), "false", "и о том же говорит aria-pressed");
  assert.equal(String(b.getAttribute("aria-label") || ""),
    "Collapse the Fields table to a fixed height",
    "подпись называет то, что случится по нажатию");

  b.click();
  assert.deepEqual(v.sets, [{ path: HEIGHT_PATH, value: true }],
    "нажатие пишет высоту в настройки панели, и больше ничего");
  assert.deepEqual(v.writes, [],
    "и не трогает конфиг Fields: высота таблицы к Fields отношения не имеет");
  ok("высота таблицы Fields: по умолчанию развёрнута, переключатель пишет режим");
}

{
  /* Отрисовка с включённым режимом: класс, знак и подпись — обратные. */
  const v = makeView({ panel: { [HEIGHT_PATH]: true } });
  assert.equal(one(v.host, "io-fields").classList.contains("io-fields--fixed"), true,
    "с записанным режимом таблица получает заданную высоту");
  const b = heightBtn(v.host);
  assert.equal(String(b.textContent || "").trim(), "▸", "знак показывает обычный режим");
  assert.equal(b.getAttribute("aria-pressed"), "true", "и о том же говорит aria-pressed");
  assert.equal(String(b.getAttribute("aria-label") || ""),
    "Expand the Fields table to its full height",
    "подпись зовёт обратно в развёрнутый режим");

  b.click();
  assert.deepEqual(v.sets, [{ path: HEIGHT_PATH, value: false }],
    "второе нажатие возвращает развёрнутый режим");
  ok("высота таблицы Fields: обычный режим читается из настроек и снимается тем же знаком");
}

{
  /*
   * Значение не булево — прежний вид. Проверка на само чтение: `=== true`
   * против правдоподобного `Boolean(...)`. У человека, открывшего панель до
   * этой правки, ключа нет вовсе, и он обязан увидеть то же, что видел вчера.
   */
  for (const wrong of [1, "true", {}, "", 0, null]) {
    const v = makeView({ panel: { [HEIGHT_PATH]: wrong } });
    assert.equal(one(v.host, "io-fields").classList.contains("io-fields--fixed"), false,
      "режим включается только записанным `true`, а не «чем-то похожим на да»: " + JSON.stringify(wrong));
  }
  ok("высота таблицы Fields: включает её только записанное `true`");
}

/* ---- пустое состояние правой колонки ----------------------------------- */
{
  const v = makeView();
  for (const name of ["Status", "Due"]) {
    const row = rowsOf(v.host).find(r => nameIn(r) === name) as StubNode;
    one(row, "io-fields__pick").click();
    one(v.host, "io-danger").click();
  }
  assert.equal(all(v.host, "io-fields__title").length, 0, "выбирать больше нечего");
  assert.equal(String(one(v.host, "io-fields__hint").textContent || "").trim(),
    "add a Field on the left to set it up here",
    "пустая правая колонка говорит, что нажать");
  ok("ПЗ2: правая колонка без Fields приглашает, а не показывает пустоту");
}

/* ---- Ф7: девять колонок в заданном порядке ----------------------------- */
{
  const v = makeView();
  const head = one(v.host, "io-vals__head");
  /* Подпись колонки лежит своим узлом: под ней стоит «?», и textContent
     ячейки читался бы вместе с ним. */
  const titles = head.children.map(c => String(all(c, "io-vals__coltext")[0]?.textContent || "").trim());
  assert.deepEqual(titles, ["", "Level", "Value", "Prefix", "Show", "Fill", "Text", "Side", "Preview", ""],
    "колонки таблицы Values идут в порядке Ф7");
  ok("Ф7: девять колонок в порядке ручка, Level, Value, Prefix, Show, Fill, Text, Preview, удаление");
}
{
  const v = makeView();
  const rows = all(v.host, "io-vals__row");
  assert.equal(rows.length, 3, "два значения верхнего уровня и одно дочернее");
  /* Дочернее значение идёт сразу за своим родителем, а не в конце списка. */
  assert.ok((rows[1] as StubNode).classList.contains("io-vals__row--child"),
    "дочернее значение помечено классом: его отличает фон, а не отступ (Ф8)");
  assert.ok(!(rows[2] as StubNode).classList.contains("io-vals__row--child"),
    "следующее значение верхнего уровня стоит после дочернего");
  ok("Ф8: дочернее Value стоит своей строкой и подкрашено, а не отодвинуто");
}

/* ---- Ф8: уровень меняется одной стрелкой ------------------------------- */
{
  const v = makeView();
  const rows = all(v.host, "io-vals__row");
  const arrowOf = (row: StubNode): StubNode => one(row, "io-depthcell").children[0] as StubNode;
  assert.equal((arrowOf(rows[0] as StubNode)).disabled, true,
    "у первого значения родителя нет, и стрелка выключена");
  assert.equal(String(arrowOf(rows[1] as StubNode).textContent || "").trim(), "\u2190",
    "у дочернего значения стрелка ведёт обратно на верхний уровень");
  arrowOf(rows[2] as StubNode).click();
  assert.deepEqual(v.writes.map(w => w.reason),
    ["pkm:behavior:order:deep:indent:status", "pkm:behavior:order:deep:indent:status:prefix"],
    "смена уровня пишется той же парой записей, что и в старой доске");
  ok("Ф8: одна стрелка делает Value дочерним и возвращает обратно");
}

/* ---- Ф9: Show и свой текст --------------------------------------------- */
{
  const v = makeView();
  const shown = one(all(v.host, "io-vals__row")[0] as StubNode, "io-showncell").children[0] as StubNode;
  assert.deepEqual(shown.children.map(c => String(c.value || "")), ["default", "empty", "custom"],
    "значения Show в конфиге прежние (З1)");
  shown.value = "custom";
  shown.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:visuals:tag:visibility:status"],
    "Show пишется той же записью, что и в старой доске");
  const cell = one(all(v.host, "io-vals__row")[0] as StubNode, "io-showncell");
  assert.equal(cell.children.length, 2, "у custom рядом появляется поле своего текста");
  ok("Ф9: Show переключается, а custom открывает поле своего текста");
}

/* ---- Ф9б: Preview следует за набором своего текста --------------------- */
{
  /*
   * Замечание заказчика 2026-09-07: «при выборе custom и вводе значения в
   * текстбокс в preview обновление происходит не сразу, а после перещёлкивания
   * вкладок». Так и было: подпись писалась только по `change`, то есть по уходу
   * фокуса.
   *
   * Проверяется то, что видит человек, — **подпись пузыря в колонке
   * `Preview`**, — и проверяется в обе стороны: до набора она другая
   * (положительный контроль, У-88), после набора равна набранному, а в конфиг
   * от набора не уезжает ничего.
   */
  const v = makeView();
  const cellOf = (): StubNode => one(all(v.host, "io-vals__row")[0] as StubNode, "io-showncell");
  const bubbleOf = (): StubNode => one(
    one(all(v.host, "io-vals__row")[0] as StubNode, "io-vals__prev"),
    "io-bubble",
  );

  const shown = cellOf().children[0] as StubNode;
  shown.value = "custom";
  shown.dispatch("change");

  const before = String(bubbleOf().textContent || "");
  assert.notEqual(before, "ASAP", "до набора в Preview стоит не то, что будет набрано");

  const custom = cellOf().children[1] as StubNode;
  const writesBefore = v.writes.length;
  custom.value = "ASAP";
  custom.dispatch("input");
  assert.equal(String(bubbleOf().textContent || ""), "ASAP",
    "Preview показывает набранное, не дожидаясь ухода фокуса");
  assert.equal(v.writes.length, writesBefore,
    "набор буквы в конфиг не пишет: это A9, и перерисовка унесла бы каретку (У-20)");

  /* Пустой текст — пузырь остаётся пузырём, а не схлопывается в точку. */
  custom.value = "";
  custom.dispatch("input");
  assert.equal(String(bubbleOf().textContent || ""), "\u00A0",
    "у пустого своего текста подпись — неразрывный пробел");

  custom.value = "ASAP";
  custom.dispatch("change");
  assert.deepEqual(v.writes.slice(writesBefore).map(w => w.reason),
    ["pkm:visuals:tag:custom-text:status"],
    "в конфиг значение уезжает по уходу фокуса, той же записью, что и раньше");
  ok("Ф9б: Preview следует за набором, конфиг — за уходом фокуса");
}

/* ---- Ф10: порядок цикла сказан один раз, в шапке ----------------------- */
{
  const v = makeView();
  const marks = all(v.host, "io-help").filter(b =>
    String(b.getAttribute("aria-label") || "") === "More about Values");
  assert.equal(marks.length, 1, "подсказка про порядок цикла одна на всю таблицу");
  (marks[0] as StubNode).click();
  const tips = all(v.host, "io-tip").map(t => String(t.textContent || ""));
  assert.ok(tips.some(t => t.includes("next") && t.includes("previous") && t.includes("in order")),
    "подсказка говорит, что порядок Values задаёт порядок цикла");
  ok("Ф10: порядок цикла объяснён в подсказке таблицы, а не в каждой строке");
}

/* ---- Н15–Н18: предупреждение о нечитаемом цвете ------------------------ */
{
  const v = makeView();
  const rows = all(v.host, "io-vals__row");
  assert.equal(all(rows[0] as StubNode, "io-warn").length, 0,
    "белое на почти чёрном читается, и значка нет");
  const warn = all(rows[2] as StubNode, "io-warn");
  assert.equal(warn.length, 1, "белое на жёлтом не читается, и значок есть");
  assert.ok(String((warn[0] as StubNode).getAttribute("aria-label") || "").includes("aim for 3:1"),
    "подсказка называет и текущее отношение, и нужное");
  ok("Н15: нечитаемая пара цветов помечена тихим значком с числом");
}

/* ---- Н15 и незаданный цвет текста (замечание заказчика 2026-08-28) ----- */

/*
 * Значок появлялся только у Value, где человек выставил ОБА цвета. Незаданный
 * цвет означал «претензий нет», хотя пузырь всё равно нарисован — цветом темы,
 * `--text-on-accent`. От этого белое на красном (4.0:1) значок получало, а
 * белое на жёлтом (1.7:1) — нет, хотя читается хуже.
 *
 * Теперь считается пара цветов, которыми Value НАРИСОВАН. Тему читает
 * `getComputedStyle`; заглушка DOM отдаёт пустое — и тогда значка нет, как и
 * раньше: гадать о цвете темы панель не должна.
 */
{
  const rowWithFillOnly = (onAccent: string): number => {
    const view = (globalThis as unknown as { window: Any }).window;
    const real = view.getComputedStyle;
    view.getComputedStyle = () => ({
      getPropertyValue: (name: string) => (name === "--text-on-accent" ? onAccent : ""),
    });
    try {
      const v = makeView();
      /*
       * Вторая строка таблицы — дочернее значение `#early`: заливка есть, цвет
       * текста не задан. Дочернее идёт сразу за своим родителем, поэтому его
       * место второе, а `#doing` — третье.
       */
      const rows = all(v.host, "io-vals__row");
      return all(rows[1] as StubNode, "io-warn").length;
    } finally {
      view.getComputedStyle = real;
    }
  };

  assert.equal(rowWithFillOnly(""), 0,
    "тему прочитать нечем — значка нет: гадать панель не должна");
  assert.equal(rowWithFillOnly("rgb(255, 255, 255)"), 1,
    "белый текст темы на жёлтой заливке — значок есть, хотя цвет текста не задан");
  assert.equal(rowWithFillOnly("#1a1a1a"), 0,
    "а тёмный текст темы на той же заливке читается, и значка нет");
  ok("Н15: контраст считается по нарисованным цветам, а не только по заданным");
}

/* ---- Value: правка, удаление, добавление ------------------------------- */
{
  const v = makeView();
  const token = one(all(v.host, "io-vals__row")[0] as StubNode, "io-valcell").children[0] as StubNode;
  assert.equal(token.value, "#todo", "значение показано так, как лежит в конфиге");
  token.value = "#later";
  token.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason),
    ["pkm:behavior:order:deep:rename:status", "pkm:behavior:order:deep:rename:status:prefix"],
    "переименование значения пишется как в старой доске");
  ok("Value переименовывается той же записью, что и раньше");
}
{
  const v = makeView();
  /* В ячейке кнопок их две: сброс цвета и удаление. Берём по подписи, а не по
     месту: место у сброса появляется и исчезает вместе со своим цветом. */
  const del = one(all(v.host, "io-vals__row")[0] as StubNode, "io-valtools").children
    .find(c => String(c.getAttribute("aria-label") || "").startsWith("Remove ")) as StubNode;
  del.click();
  assert.deepEqual(v.writes.map(w => w.reason),
    ["pkm:behavior:order:deep:delete-token:status", "pkm:behavior:order:deep:delete-token:status:prefix"],
    "удаление значения пишется как в старой доске");
  /*
   * Ушло не одно значение, а два: дочернее держится за родителя списком
   * разрешённых родителей, и без него оно больше ни к чему не привязано.
   * Так вело себя и раньше — Ф12 велит сохранить, а не поправить.
   */
  assert.equal(all(v.host, "io-vals__row").length, 1, "значение ушло из таблицы вместе со своим дочерним");
  ok("Value удаляется и уносит своё дочернее значение");
}
/* ---- глаз Value (его ответ 5, В-278) ------------------------------------ */
{
  const v = makeView();
  const eyeOf = (i: number): StubNode => one(all(v.host, "io-vals__row")[i] as StubNode, "io-vals__eye");
  const valuesIn = (w: Write): Any[] => {
    const fields: Any[] = (w.patch as Any)?.pkm?.fields?.tags?.fields || [];
    return fields.flatMap((f: Any) => Array.isArray(f.values) ? f.values : []);
  };
  assert.equal(eyeOf(0).getAttribute("aria-label"), "Hide #todo from next, previous and tagWheel", "у Value нет глаза");
  /* Поле Value — первым узлом ячейки: на нём стоят фокус и прежние проверки; глаз на экране перед ним стилем. */
  assert.equal(String(one(all(v.host, "io-vals__row")[0] as StubNode, "io-valcell").children[0]?.tagName), "INPUT", "глаз встал раньше поля");
  eyeOf(0).click();
  assert.deepEqual(v.writes.map(w => w.reason),
    ["pkm:behavior:order:deep:hide:status", "pkm:behavior:order:deep:hide:status:prefix"], "глаз пишет не своей причиной");
  assert.ok(valuesIn(v.writes[0] as Write).some(x => x.token === "todo" || x.token === "#todo" ? x.hidden === true : false),
    "спрятанное Value не записано в конфиг: " + JSON.stringify(valuesIn(v.writes[0] as Write)));
  assert.ok((all(v.host, "io-vals__row")[0] as StubNode).classList.contains("io-vals__row--hidden"), "спрятанное не приглушено после перерисовки");
  assert.equal(eyeOf(0).getAttribute("aria-label"), "Show #todo in next, previous and tagWheel", "глаз не говорит, что вернёт Value");
  /* Дочернее — своим ключом, родитель свой глаз не теряет. */
  eyeOf(1).click();
  assert.ok((all(v.host, "io-vals__row")[1] as StubNode).classList.contains("io-vals__row--hidden"), "дочернее не спряталось");
  assert.ok((all(v.host, "io-vals__row")[0] as StubNode).classList.contains("io-vals__row--hidden"), "родитель потерял глаз от правки дочернего");
  eyeOf(0).click();
  assert.ok(!(all(v.host, "io-vals__row")[0] as StubNode).classList.contains("io-vals__row--hidden"), "второй щелчок не вернул Value");
  assert.ok(!valuesIn(v.writes[v.writes.length - 2] as Write).some(x => (x.token === "todo" || x.token === "#todo") && "hidden" in x),
    "вернувшееся Value несёт ключ hidden");
  ok("глаз Value: прячет и возвращает, у дочернего свой");
}
/* ---- глаз Field (его пункт «Новое» 2026-10-16, ответ 2026-12-05: «убрать из tagWheel») ---- */
{
  const v = makeView();
  const statusRow = (): StubNode => rowsOf(v.host).find(r => nameIn(r) === "Status") as StubNode;
  const eyeOf = (): StubNode => one(statusRow(), "io-eye");
  assert.equal(eyeOf().getAttribute("aria-label"), "Hide Status from tagWheel. Its commands keep working", "у Field нет глаза");
  eyeOf().click();
  const last = v.writes[v.writes.length - 1] as Write;
  assert.equal(last.reason, "pkm:behavior:order:active:status", "глаз пишет не причиной ряда Active");
  assert.ok(JSON.stringify(last.patch).includes('"hotkey_only"'),
    "закрытый глаз не оставил командам работать: " + JSON.stringify(last.patch));
  assert.ok(statusRow().classList.contains("io-fields__item--off"), "убранный из tagWheel Field не приглушён");
  assert.equal(eyeOf().getAttribute("aria-label"), "Show Status in tagWheel", "глаз не говорит, что вернёт Field");
  eyeOf().click();
  assert.ok(!statusRow().classList.contains("io-fields__item--off"), "второй щелчок не вернул Field");
  assert.ok(JSON.stringify((v.writes[v.writes.length - 1] as Write).patch).includes('"yes"'), "открытый глаз не вернул Active = Yes");
  ok("глаз Field: убирает из tagWheel, команды оставляет, второй щелчок возвращает");
}
{
  const v = makeView();
  const foot = one(v.host, "io-vals__foot");
  const input = foot.children.find(c => String(c.tagName) === "INPUT") as StubNode;
  input.value = "#blocked";
  (foot.children.find(c => String(c.tagName) === "BUTTON") as StubNode).click();
  assert.deepEqual(v.writes.map(w => w.reason),
    ["pkm:behavior:order:deep:add-token:status", "pkm:behavior:order:deep:add-token:status:prefix"],
    "добавление значения пишется как в старой доске");
  ok("Value добавляется той же парой записей");
}

/* ---- Prefix — это чекбокс перед строкой -------------------------------- */
{
  const v = makeView();
  const row = all(v.host, "io-vals__row")[0] as StubNode;
  const prefix = row.children.find(c => String(c.tagName) === "INPUT"
    && String(c.getAttribute("aria-label") || "").startsWith("Prefix for")) as StubNode;
  assert.equal(prefix.placeholder, "no", "пустой Prefix значит обычный маркер списка");
  prefix.value = "[x]";
  prefix.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason),
    ["pkm:behavior:order:deep:checkbox:status", "pkm:behavior:order:deep:checkbox:status:prefix"],
    "Prefix пишется записью чекбокса, как в старой доске");
  ok("Prefix задаёт чекбокс перед строкой");
}
{
  const v = makeView();
  const row = all(v.host, "io-vals__row")[0] as StubNode;
  const prefix = row.children.find(c => String(c.tagName) === "INPUT"
    && String(c.getAttribute("aria-label") || "").startsWith("Prefix for")) as StubNode;
  prefix.value = "не чекбокс";
  prefix.dispatch("change");
  assert.deepEqual(v.writes, [], "негодный чекбокс в конфиг не уходит");
  assert.equal(v.notices.length, 1, "человеку сказали, каким он должен быть");
  ok("негодный Prefix отклоняется с объяснением");
}
/* Его пункт 2026-09-28: щелчок в Prefix — выбиралка с видом каждого чекбокса разметкой Obsidian. */
{
  const v = makeView();
  const row = all(v.host, "io-vals__row")[0] as StubNode;
  const prefix = row.children.find(c => String(c.tagName) === "INPUT"
    && String(c.getAttribute("aria-label") || "").startsWith("Prefix for")) as StubNode;
  const panel = one(row, "io-pfx");
  assert.equal((panel as unknown as { hidden: boolean }).hidden, true, "контроль: до щелчка выбиралки не видно");
  prefix.dispatch("click");
  assert.equal((panel as unknown as { hidden: boolean }).hidden, false, "щелчок в Prefix не раскрыл выбиралку");
  const items = all(panel, "io-pfx__item");
  assert.ok(items.length > 20, "знаков чекбокса мало: " + items.length);
  const done = items.find(n => String(n.getAttribute("aria-label")) === "[x] Done") as StubNode;
  const task = all(done, "task-list-item")[0] as StubNode;
  assert.ok(task && task.getAttribute("data-task") === "x" && all(done, "task-list-item-checkbox").length === 1,
    "образец — не разметка задачи Obsidian, тема его не покрасит");
  done.click();
  assert.deepEqual(v.writes.map(w => w.reason),
    ["pkm:behavior:order:deep:checkbox:status", "pkm:behavior:order:deep:checkbox:status:prefix"],
    "выбор из выбиралки пишется той же записью, что набор");
  const row2 = all(v.host, "io-vals__row")[0] as StubNode;
  const prefix2 = row2.children.find(c => String(c.tagName) === "INPUT"
    && String(c.getAttribute("aria-label") || "").startsWith("Prefix for")) as StubNode;
  assert.equal(String(prefix2.value), "[x]", "в поле не встал выбранный чекбокс");
  prefix2.dispatch("click");
  (all(one(row2, "io-pfx"), "io-pfx__item").find(n => String(n.getAttribute("aria-label")) === "No checkbox") as StubNode).click();
  assert.equal(v.writes[v.writes.length - 1]!.reason.startsWith("pkm:behavior:order:deep:prefix-mode:status"), true, "«No checkbox» не снял чекбокс");
  ok("выбиралка Prefix: вид чекбоксов разметкой задачи, выбор пишется тем же путём");
}

/* ---- Ф7: у ссылки колонок цвета нет ------------------------------------ */
{
  const v = makeView();
  v.reply({ name: "client", kind: "wikilink" });
  addFieldButton(v.host).click();
  const head = one(v.host, "io-vals__head");
  assert.deepEqual(
    head.children.map(c => String(all(c, "io-vals__coltext")[0]?.textContent || "").trim()),
    ["", "Level", "Value", "Prefix", "Show", ""],
    "у ссылки те же колонки, что у тега, за вычетом цвета и образца");
  assert.ok(one(v.host, "io-vals").classList.contains("io-vals--link"),
    "у таблицы ссылки своя сетка колонок");
  ok("Ф7: у Field типа link колонок цвета нет");
}

/* ---- Ф6: строки Field типа element ------------------------------------- */
{
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  assert.equal(all(v.host, "io-vals").length, 0, "у element таблицы Values нет");
  const names = all(v.host, "io-item__name").map(n => String(n.textContent || "").trim());
  assert.deepEqual(names,
    [SHORT_NAME,
      /*
       * Значение Field идёт до его поведения: заказчик поднял `Values` под
       * `Name in TagWheel` и над `Behavior` для всех типов Field сразу
       * (замечание 1.4.1.2.4). У `element` на этом месте маркер, формат и шаг.
       */
      "Emoji prefix", "Value format", "Steps by", "Command",
      "Active", "Prefix behavior", "Prerequisite Field",
      /*
       * Раздел `YAML property` целиком: решение заказчика 2026-08-28 перенесло
       * сюда настройки из блока `Note properties` (10.9). Строки `Written as`
       * здесь нет — она считается движком по конфигу, а платформы у этой
       * проверки вёрстки нет; это её условие, а не пропуск.
       */
      "Property", "Property type", "How to show Value in YAML"],
    "у element показаны маркер, формат и способ шага, и только то, чем шагает текущий режим");
  ok("Ф6: у Field типа element строки маркера, формата и шага вместо таблицы Values");
}
{
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  const marker = all(v.host, "io-text--mono").find(n =>
    String(n.getAttribute("aria-label") || "").startsWith("Emoji prefix for")) as StubNode;
  assert.equal(marker.value, "!", "маркер показан из конфига");
  marker.value = "@";
  marker.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:deep:emoji:due"],
    "маркер пишется той же записью, что и в старой доске");
  ok("Ф6: маркер element пишется той же записью");
}
{
  /*
   * Его пункт 14, 2026-09-22: «я хочу, чтобы у всех обязательных настроек была
   * красная рамка… пока пользователь не вставит туда значение, затем она
   * должна меняться на обычный цвет».
   *
   * Обязательное здесь одно — знак Field типа `element`, и цена пустого
   * измерена: на его `data.json` того же дня у Field `Due` знак пуст, и обход
   * строки получает **пустой** круг полей с обеих сторон, то есть панель не
   * открывается вовсе. Он пришёл ровно с этим: «при активации tagwheel я
   * получу ошибку `these fields need an Emoji`».
   */
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  const inputBy = (prefix: string): StubNode => all(v.host, "io-text--mono").find(n =>
    String(n.getAttribute("aria-label") || "").startsWith(prefix)) as StubNode;
  const needed = (n: StubNode): boolean => n.classList.contains("io-text--needed");

  const marker = inputBy("Emoji prefix for");
  assert.equal(marker.value, "!", "положительный контроль: знак в фикстуре непустой");
  assert.equal(needed(marker), false, "заполненный знак обведён как пустой");
  /* Отрицательный контроль: соседнее поле обязательным не объявлено. */
  assert.equal(needed(inputBy("Value format for")), false,
    "красная рамка досталась полю, без которого Field работает");

  marker.value = "   ";
  marker.dispatch("input");
  assert.equal(needed(marker), true, "стёртый знак не обвёлся красным");
  marker.value = "📅";
  marker.dispatch("input");
  assert.equal(needed(marker), false, "рамка не снялась на первом же знаке");
  ok("его пункт 14: знак element обведён красным, пока он пуст");
}
{
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  const step = all(v.host, "io-select").find(s =>
    String(s.getAttribute("aria-label") || "").startsWith("Steps by")) as StubNode;
  assert.equal(step.value, "command", "показан текущий способ шага");
  step.value = "custom";
  step.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:deep:mode:due"],
    "способ шага пишется той же записью");
  assert.equal(all(v.host, "io-textarea").length, 1, "у своего списка шагов появилось поле");
  ok("Ф6: способ шага меняется, и под него открывается нужное поле");
}

/* ---- системное имя неизменяемо (пересмотр решения 2026-08-27) ---------- */
{
  /*
   * Имя задаётся один раз в окне `Add Field`. Поле ввода в шапке пробовали и
   * убрали: без описания, широкое, и `Delete Field` от него съезжал строкой
   * ниже. Способ в модели цел — `setStrictName` перенесён дословно и покрыт
   * картой записей, — но ни одна кнопка панели его не зовёт.
   */
  const v = makeView();
  const inputs = all(v.host, "io-fields__title")[0]?.children
    .filter(c => String(c.tagName) === "INPUT") ?? [];
  assert.equal(inputs.length, 0,
    "в шапке полей ввода нет вовсе: имя и тип — текст, рядом только удаление");
  assert.ok(shortInput(v.host), "короткое имя уехало своей строкой ниже (шестой круг)");
  ok("системное имя показано заголовком и с панели не правится");
}

/* ---- цвет значения: читается оттуда же, куда пишется ------------------- */
{
  /*
   * Дефект со скриншота заказчика 2026-08-27: у дочернего значения цвет не
   * держался. Писался он в Field, а читался из дочернего Field, и потому не
   * появлялся никогда — значение оставалось с цветом темы.
   */
  const v = makeView();
  const child = all(v.host, "io-vals__row")[1] as StubNode;
  assert.ok(child.classList.contains("io-vals__row--child"), "вторая строка и правда дочерняя");
  const fill = child.children
    .map(c => all(c, "io-colin")[0])
    .find(Boolean) as StubNode;
  fill.value = "#123456";
  fill.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:visuals:tag:fill:status"],
    "цвет дочернего значения пишется под Field, а не под дочерним Field");

  const again = all(v.host, "io-vals__row")[1] as StubNode;
  const shown = again.children.map(c => all(c, "io-colin")[0]).find(Boolean) as StubNode;
  assert.equal(shown.value, "#123456", "и читается обратно тем же ключом");
  ok("цвет дочернего значения держится: чтение и запись по одному ключу");
}
{
  const v = makeView();
  const parent = all(v.host, "io-vals__row")[0] as StubNode;
  const colors = parent.children.map(c => all(c, "io-colin")[0]).filter(Boolean) as StubNode[];
  assert.equal(colors.length, 3, "у значения три колонки цвета: заливка, текст и рамка (`Side`, цикл 89)");
  assert.equal(colors[0]?.value, "#222222", "заливка показана из конфига");
  assert.equal(colors[1]?.value, "#ffffff", "цвет текста тоже");
  ok("цвета значения показаны из конфига, а не из темы");
}

/* ---- свойство заметки задаётся у Field (решение 2026-08-27) ------------ */
{
  const v = makeView();
  const names = all(v.host, "io-item__name").map(n => String(n.textContent || "").trim());
  assert.ok(names.includes("Property"),
    "свойство заметки — настройка Field, а не отдельная таблица где-то ещё");
  assert.ok(names.includes("Prefix behavior"),
    "режим размещения называется Prefix behavior");
  const input = all(v.host, "io-text--mono").find(n =>
    String(n.getAttribute("aria-label") || "").startsWith("YAML property for")) as StubNode;
  assert.equal(input.value, "status", "показано то, что лежит в конфиге");
  input.value = "state";
  input.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason),
    ["pkm:behavior:order:yaml:status", "pkm:behavior:order:yaml-propagate:status"],
    "свойство пишется той же парой записей, что и в старой доске");
  ok("свойство заметки правится у Field и пишется как раньше");
}
{
  /*
   * Подсказка открывается сразу под своей строкой. Раньше она уезжала в конец
   * колонки: человек нажимал «?» у короткого имени, а текст появлялся под
   * таблицей Values (скриншот заказчика 2026-08-27).
   */
  const v = makeView();
  const mark = all(v.host, "io-help").find(b =>
    String(b.getAttribute("aria-label") || "") === "More about " + SHORT_NAME) as StubNode;
  assert.ok(mark, "у строки имени в TagWheel есть «?»");
  mark.click();
  const opened = all(v.host, "io-tip");
  assert.equal(opened.length, 1, "подсказка открылась ровно в одном месте");
  /*
   * Строка своя, поэтому и подсказка открывается внутри неё, а не в конце
   * колонки: раньше текст появлялся под таблицей Values.
   *
   * С 2026-09-07 она ребёнок **самой строки**, а не колонки описания: в
   * колонке она была шириной с имя настройки, и заказчик прислал это
   * скриншотом (`15.png`). Ширину даёт `flex-wrap` у `.io-item`; здесь
   * проверяется место в дереве — то, от чего эта ширина зависит.
   */
  const ownRow = opened[0]?.parentElement as StubNode;
  assert.ok(String(ownRow?.className || "").includes("io-item"),
    "подсказка открылась ребёнком своей строки, а не колонки описания");
  assert.ok(!String(ownRow?.className || "").includes("io-item__info"),
    "и это именно строка, а не колонка внутри неё");
  assert.ok(all(ownRow, "io-item__name").some(n =>
    String(n.textContent || "").trim() === SHORT_NAME),
    "и это строка имени в TagWheel");
  ok("подсказка открывается под своей строкой, а не в конце колонки");
}

/* ======================================================================
 * Семь замечаний заказчика по редактору Fields (2026-08-27).
 * ====================================================================== */

/* ---- 1: «?» у короткого имени стоит до поля ввода ---------------------- */
{
  const v = makeView();
  const row = shortRowOf(v.host);
  /* Строка читается слева направо: подпись, знак вопроса, потом правка.
     Знак стоит в блоке описания, поле ввода — в блоке контрола справа. */
  const info = one(row, "io-item__info");
  const nameRow = one(info, "io-item__namerow");
  const inNameRow = nameRow.children.map(c => String(c.className || ""));
  assert.ok(inNameRow.some(c => c.includes("io-item__name")), "в строке есть подпись");
  assert.ok(inNameRow.some(c => c.includes("io-help")), "и «?» стоит рядом с подписью");
  assert.equal(all(nameRow, "io-text").length, 0, "поля ввода в строке подписи нет");
  assert.ok(all(one(row, "io-item__control"), "io-text").length,
    "поле ввода стоит в контроле, то есть после подписи и «?»");
  ok("замечание 1: «?» у имени в TagWheel стоит перед полем ввода");
}

/* ---- 2: кнопка удаления называется Delete и залита красным ------------- */
{
  const v = makeView();
  const del = one(v.host, "io-danger");
  /*
   * Слова `Delete` на кнопке нет: белая корзина на красном говорит сама
   * (замечание заказчика 2026-08-27, второй круг). Смысл несут `aria-label` и
   * `title` — без них кнопка со значком читается программой чтения с экрана
   * как «кнопка» и ничего больше.
   */
  assert.deepEqual(del.children.map(c => String(c.className || "")), ["io-danger__icon"],
    "на кнопке один узел — значок корзины, без подписи");
  assert.equal(del.getAttribute("aria-label"), "Delete the Field status",
    "наведение объясняет, что делает кнопка");
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  const rule = /\.io-danger \{([^}]*)\}/.exec(css);
  assert.ok(rule, "правило .io-danger нашлось в styles.css");
  assert.ok(/background:\s*var\(--background-modifier-error\)/.test(String(rule?.[1])),
    "кнопка залита красным, а не обведена: заказчик просил, чтобы она бросалась в глаза");
  /*
   * Корзина рисуется маской, а не эмодзи: цветной значок, обесцвеченный
   * фильтром, читался пятном (замечание заказчика 1.4.1.2.3). Проверяется и
   * то, что фильтра больше нет: он и был причиной.
   */
  const icon = /\.io-danger__icon \{([^}]*)\}/.exec(css);
  const iconBody = String(icon?.[1]);
  assert.ok(/mask:\s*url\("data:image\/svg\+xml/.test(iconBody),
    "значок рисуется маской из своего контура, а не шрифтовым эмодзи");
  assert.ok(/background-color:\s*currentColor/.test(iconBody),
    "и красится цветом кнопки, поэтому в тёмной теме не белеет отдельно");
  assert.ok(!/filter:/.test(iconBody),
    "фильтра обесцвечивания больше нет: он и делал из корзины пятно");
  const viewSrc = fs.readFileSync(path.join(root, "src", "ui", "settings", "custom",
    "fields_editor_view.ts"), "utf8");
  assert.ok(!viewSrc.includes("\u{1F5D1}"),
    "эмодзи корзины в виде редактора не осталось: иначе он ляжет поверх маски");
  ok("замечание 2: удаление — белая корзина на красной заливке, без слова");
}

/* ---- 3: свойство заметки — описание, подсказка в поле, ширина ---------- */
{
  const v = makeView();
  const rows = all(v.host, "io-item");
  const propRow = rows.find(r =>
    String(all(r, "io-item__name")[0]?.textContent || "").trim() === "Property") as StubNode;
  assert.equal(String(all(propRow, "io-item__desc")[0]?.textContent || "").trim(),
    "If you use Inline to note, to which YAML property this Field should go",
    "описание говорит, зачем это свойство нужно");
  const input = all(propRow, "io-text--prop")[0] as StubNode;
  assert.equal(input.placeholder, "select a property",
    "подсказка в поле приглашает выбрать свойство, а не показывает имя Field");
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  const propWidth = /\.io-fields \.io-text--prop \{ width: (\d+)px; \}/.exec(css);
  const selectWidth = /\.io-fields \.io-select \{[^}]*min-width:\s*(\d+)px/.exec(css);
  assert.ok(propWidth && selectWidth, "ширины поля и списка объявлены в styles.css");
  assert.equal(propWidth?.[1], selectWidth?.[1],
    "поле свойства ровно той же ширины, что выпадающий список Prefix behavior над ним");
  ok("замечание 3: у свойства заметки новое описание, подсказка в поле и ширина списка");
}

/* ---- 4: подсказки колонок таблицы Values ------------------------------- */
{
  const v = makeView();
  const head = one(v.host, "io-vals__head");
  const withTip: string[] = [];
  for (const cell of head.children) {
    const title = String(all(cell, "io-vals__coltext")[0]?.textContent || "").trim();
    if (all(cell, "io-help").length) withTip.push(title);
  }
  /*
   * Подсказка у КАЖДОЙ подписанной колонки — заказ заказчика 2026-09-08:
   * «добавь tip ко всем элементам, у которых еще нет, чтобы было универсально
   * (например, fill, text, preview и т.д.)».
   *
   * Утверждение написано **списком колонок с подписью**, а не перечнем имён:
   * появится восьмая колонка без подсказки — покраснеет здесь, а не через
   * сессию на экране заказчика.
   */
  const titled: string[] = [];
  for (const cell of head.children) {
    const title = String(all(cell, "io-vals__coltext")[0]?.textContent || "").trim();
    if (title) titled.push(title);
  }
  assert.deepEqual(withTip, titled,
    "подсказка есть у каждой подписанной колонки: без неё остались " +
    titled.filter(t => !withTip.includes(t)).join(", "));
  assert.deepEqual(titled, ["Level", "Value", "Prefix", "Show", "Fill", "Text", "Side", "Preview"],
    "и подписанных колонок восемь — порядок Ф7 и `Side` (цикл 89)");
  ok("замечание 4: подсказка стоит у каждой из семи подписанных колонок");
}
{
  /*
   * **Слова колонок берутся из каталога, а не из блока.** До 2026-09-08
   * `columnTips` отдавала литералы, ключи `LEVEL_TIP`, `VALUE_TAG_TIP`,
   * `VALUE_PREFIX_TIP` и `VALUE_SHOWN_TIP` лежали в каталоге, и **никто их не
   * спрашивал**: человек правил строку в своём файле языка, а на экране
   * ничего не менялось (У-82). Проверяется подстановкой: перевод обязан
   * доехать до нарисованного.
   */
  const asked: string[] = [];
  const v = makeView({
    t: (key: string, fallback: string) => {
      asked.push(key);
      return key.endsWith(".value-fill-tip") ? "ЗАЛИВКА" : fallback;
    },
  });
  const head = one(v.host, "io-vals__head");
  const cell = head.children.find(c =>
    String(all(c, "io-vals__coltext")[0]?.textContent || "").trim() === "Fill") as StubNode;
  (all(cell, "io-help")[0] as StubNode).click();
  const slot = one(v.host, "io-vals__tipslot");
  assert.equal(String(all(slot, "io-tip")[0]?.textContent || "").trim().indexOf("ЗАЛИВКА"), 0,
    "перевод подсказки колонки доехал до экрана");
  for (const name of ["level-tip", "value-tag-tip", "value-prefix-tip", "value-shown-tip",
    "value-fill-tip", "value-text-tip", "value-preview-tip"]) {
    assert.ok(asked.includes("block.field-editor." + name),
      "подсказка колонки спрошена у каталога по ключу: " + name);
  }
  ok("замечание 4: каждая подсказка колонки спрошена у каталога, и перевод доезжает");
}
{
  const v = makeView();
  const head = one(v.host, "io-vals__head");
  const cell = head.children.find(c =>
    String(all(c, "io-vals__coltext")[0]?.textContent || "").trim() === "Level") as StubNode;
  const parts = cell.children.map(c => String(c.className || ""));
  assert.deepEqual(parts, ["io-vals__coltext", "io-help"],
    "«?» стоит ПОД текстом заголовка, то есть вторым узлом ячейки, а не рядом с ним");
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  const rule = /\.io-vals__head > div \{([^}]*)\}/.exec(css);
  assert.ok(/flex-direction:\s*column/.test(String(rule?.[1])),
    "ячейка шапки складывает подпись и знак в столбик: иначе знак наезжает на соседа");
  ok("замечание 4: «?» стоит под текстом заголовка, а не справа от него");
}
{
  const v = makeView();
  const mark = all(v.host, "io-help").find(b =>
    String(b.getAttribute("aria-label") || "") === "More about Level") as StubNode;
  mark.click();
  const slot = one(v.host, "io-vals__tipslot");
  const tips = all(slot, "io-tip");
  assert.equal(tips.length, 1, "подсказка колонки открылась под шапкой таблицы");
  assert.equal(String(tips[0]?.textContent || "").trim(),
    "change Value to be parent or child by pressing arrows. "
    + "Child Values are only active when Parent Value is present",
    "текст подсказки Level — тот, который дал заказчик");
  const inner = one(v.host, "io-vals__inner");
  assert.equal(inner.children.indexOf(slot), 1,
    "место под подсказку стоит сразу за шапкой и до первой строки");
  ok("замечание 4: подсказка Level открывается под шапкой во всю ширину таблицы");
}
{
  const v = makeView();
  const notes = all(v.host, "io-note").map(n => String(n.textContent || ""));
  assert.deepEqual(notes, [],
    "строка про стрелку из подвала убрана: она уехала в подсказку колонки Level");
  ok("замечание 4: подвал таблицы больше не объясняет стрелку");
}

/* ---- 5: подсказка в поле нового значения ------------------------------- */
{
  const v = makeView();
  const foot = one(v.host, "io-vals__foot");
  const input = foot.children.find(c => String(c.tagName) === "INPUT") as StubNode;
  assert.equal(input.placeholder, "#tag / tag",
    "решётка не обязательна, и поле об этом говорит");
  ok("замечание 5: поле нового значения подсказывает «#tag / tag»");
}

/* ---- 6: контрол видимости дочернего Field ------------------------------ */
{
  /*
   * Та самая потеря. Контрол был в старой доске кнопкой (`toggle sub <key>`),
   * в новую вёрстку не попал, и сверка карт этого не поймала: `setSubMode`
   * пишет в те же ветки конфига, что и соседние контролы.
   *
   * Положений у него четыре — три его словом 2026-09-19 и `alt` его пунктом
   * 11 от 2026-09-22 (`З-36`), — и умолчание — `after-parent`:
   * так поле работало всегда. **Первым в списке оно стоит с 2026-09-22** (его
   * пункт 12): первая строка списка читается как стандартная, и у соседних
   * списков этого блока умолчание тоже открывает список.
   */
  const v = makeView();
  const rows = all(v.host, "io-item");
  const childRow = rows.find(r =>
    String(all(r, "io-item__name")[0]?.textContent || "").trim() === "Child Field") as StubNode;
  assert.ok(childRow, "у Field с дочерним есть ряд Child Field");
  const pick = all(childRow, "io-select")[0] as StubNode;
  assert.deepEqual(pick.children.map(c => String(c.value || "")),
    ["after-parent", "always", "alt", "hide"],
    "умолчание открывает список: после родителя, всегда, пока зажат Alt, не работает");
  assert.equal(String(pick.children[0]?.value || ""), "after-parent",
    "его пункт 12: `After parent` стоит первым, потому что он и есть умолчание");
  assert.equal(pick.value, "after-parent",
    "в конфиге проверки дочерний Field включён и ждёт родителя");
  pick.value = "hide";
  pick.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason),
    ["pkm:behavior:leftmode:subtoggle:status_sub", "pkm:behavior:order:sub:status_sub"],
    "выключение пишет теми же двумя записями и в том же порядке, что и старая доска");
  ok("замечание 6: контрол дочернего Field вернулся и зовёт setSubMode");
}
{
  const v = makeView();
  const rows = all(v.host, "io-item");
  const childRow = rows.find(r =>
    String(all(r, "io-item__name")[0]?.textContent || "").trim() === "Child Field") as StubNode;
  const pick = all(childRow, "io-select")[0] as StubNode;
  /* `setSubMode` зовётся только на смену: выбор того же значения не пишет. */
  pick.value = "after-parent";
  pick.dispatch("change");
  assert.deepEqual(v.writes, [], "выбор того же значения ничего не пишет");
  ok("замечание 6: повторный выбор того же значения не трогает конфиг");
}
{
  /*
   * **Работа без родителя и ряд про родителя** (его слово 2026-09-19).
   *
   * Ряд `Parent Value` показывается только при `Show always`: в двух других
   * положениях родитель на строке есть всегда, и выбирать нечего. Это то же
   * правило, по которому строки предусловия появляются только при `Yes`.
   */
  const v = makeView();
  const childRow = all(v.host, "io-item").find(r =>
    String(all(r, "io-item__name")[0]?.textContent || "").trim() === "Child Field") as StubNode;
  const pick = all(childRow, "io-select")[0] as StubNode;
  const namesBefore = all(v.host, "io-item__name").map(n => String(n.textContent || "").trim());
  assert.ok(!namesBefore.includes("Parent Value"),
    "при `After parent` ряда про родителя нет: родитель на строке есть всегда");
  pick.value = "always";
  pick.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason),
    ["pkm:behavior:leftmode:subtoggle:status_sub", "pkm:behavior:order:sub:status_sub"],
    "`Show always` пишется теми же двумя записями: это один выбор человека");
  const orderWrite = v.writes.find(w => w.reason === "pkm:behavior:order:sub:status_sub") as Write;
  const orderBag = orderWrite.patch["pkm"]["fields"]["order"];
  assert.equal(orderBag["subWithoutParent"]["status_sub"], true,
    "разрешение работать без родителя уехало в настройки");
  assert.equal(orderBag["active"]["status_sub"], "yes",
    "`Show always` — это ещё и «включён»: включённость живёт там, где всегда");
  v.draw();
  const namesAfter = all(v.host, "io-item__name").map(n => String(n.textContent || "").trim());
  assert.ok(namesAfter.includes("Parent Value"),
    "при `Show always` появился ряд про родителя");
  const parentRow = all(v.host, "io-item").find(r =>
    String(all(r, "io-item__name")[0]?.textContent || "").trim() === "Parent Value") as StubNode;
  const parentPick = all(parentRow, "io-select")[0] as StubNode;
  assert.deepEqual(parentPick.children.map(c => String(c.value || "")), ["keep", "add"],
    "родителя либо не трогают, либо дописывают");
  assert.equal(parentPick.value, "keep", "умолчание — не трогать строку (его слово)");
  v.writes.length = 0;
  parentPick.value = "add";
  parentPick.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:sub-parent:status_sub"],
    "выбор про родителя — своя запись, и она одна");
  ok("замечание 6: `Show always` открывает ряд `Parent Value`, и тот пишет свой ключ");
}
{
  /*
   * `Show when press Alt` (`З-36`, его пункт 11 от 2026-09-22). Пишется той же
   * парой записей, что и соседние положения: для человека это один выбор.
   * Ключ свой — `subOnAlt`, а «работать без родителя» при нём снято: поле
   * по-прежнему ждёт значения у родителя, и ряда `Parent Value` нет.
   */
  const v = makeView();
  const childRow = all(v.host, "io-item").find(r =>
    String(all(r, "io-item__name")[0]?.textContent || "").trim() === "Child Field") as StubNode;
  const pick = all(childRow, "io-select")[0] as StubNode;
  assert.equal(String(pick.children.find(c => String(c.value) === "alt")?.textContent || "").trim(),
    "On Alt", "положение названо коротко — его заказ 2026-09-24 о подписях списков");
  pick.value = "alt";
  pick.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason),
    ["pkm:behavior:leftmode:subtoggle:status_sub", "pkm:behavior:order:sub:status_sub"],
    "`Show when press Alt` пишется теми же двумя записями");
  const orderBag = (v.writes.find(w => w.reason === "pkm:behavior:order:sub:status_sub") as Write)
    .patch["pkm"]["fields"]["order"];
  assert.equal(orderBag["subOnAlt"]["status_sub"], true, "положение уехало в настройки своим ключом");
  assert.equal(orderBag["subWithoutParent"]["status_sub"], false, "и «без родителя» при нём не стоит");
  assert.equal(orderBag["active"]["status_sub"], "yes", "поле включено: его команды работают");
  v.draw();
  const again = all(all(v.host, "io-item").find(r =>
    String(all(r, "io-item__name")[0]?.textContent || "").trim() === "Child Field") as StubNode, "io-select")[0] as StubNode;
  assert.equal(again.value, "alt", "после перерисовки контрол показывает то, что записано");
  const names = all(v.host, "io-item__name").map(n => String(n.textContent || "").trim());
  assert.ok(!names.includes("Parent Value"), "ряд про родителя — только у `Show always`");
  v.writes.length = 0;
  again.value = "after-parent";
  again.dispatch("change");
  const back = (v.writes.find(w => w.reason === "pkm:behavior:order:sub:status_sub") as Write)
    .patch["pkm"]["fields"]["order"];
  assert.equal(back["subOnAlt"]["status_sub"], false, "вернул `After parent` — ключ `Alt` снят");
  ok("`Show when press Alt` пишется своим ключом и снимается обратным выбором");
}
{
  /*
   * `Parent is Navigator` (PRD 10.13.269, его заказ 2026-09-24): ряд под
   * `Child Field`, недоступный при `Hide` (его слово), пишет свой ключ, и при
   * нём ряд `Parent Value` не нужен — родитель не пишется никогда.
   */
  const v = makeView();
  const rowNamed = (name: string): StubNode | undefined => all(v.host, "io-item").find(r =>
    String(all(r, "io-item__name")[0]?.textContent || "").trim() === name);
  const child = all(rowNamed("Child Field") as StubNode, "io-select")[0] as StubNode;
  child.value = "hide";
  child.dispatch("change");
  v.draw();
  const hidden = all(rowNamed("Parent is Navigator") as StubNode, "io-select")[0] as StubNode;
  assert.ok(hidden, "ряд навигатора стоит и при `Hide`");
  assert.equal(hidden.disabled, true, "при `Hide` ряд недоступен — его слово");
  const back = all(rowNamed("Child Field") as StubNode, "io-select")[0] as StubNode;
  back.value = "always";
  back.dispatch("change");
  v.draw();
  assert.ok(rowNamed("Parent Value"), "без навигатора при `Always` ряд про родителя есть");
  const nav = all(rowNamed("Parent is Navigator") as StubNode, "io-select")[0] as StubNode;
  assert.equal(nav.disabled, false, "при `Always` ряд доступен");
  assert.equal(nav.value, "off", "умолчание — выключен");
  v.writes.length = 0;
  nav.value = "on";
  nav.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:sub-navigator:status_sub"],
    "навигатор — своя запись, и она одна");
  const bag = (v.writes[0] as Write).patch["pkm"]["fields"]["order"];
  assert.equal(bag["subNavigator"]["status_sub"], true, "ключ уехал в настройки");
  v.draw();
  assert.equal((all(rowNamed("Parent is Navigator") as StubNode, "io-select")[0] as StubNode).value, "on",
    "после перерисовки показывает записанное");
  assert.ok(!rowNamed("Parent Value"), "при навигаторе ряда про родителя нет");
  ok("`Parent is Navigator`: недоступен при `Hide`, пишет свой ключ и прячет `Parent Value`");

  /* `Child tag format` (PRD 10.13.309, его пункт цикла 135): у Field тегов, над предусловием. */
  {
    const names = all(v.host, "io-item__name").map(n => String(n.textContent || "").trim());
    const at = names.indexOf("Child tag format");
    assert.ok(at !== -1, "ряда `Child tag format` в редакторе Field нет");
    assert.ok(at < names.indexOf("Prerequisite Field"), "ряд стоит не над предусловием: " + names.join(" | "));
    const fmt = all(rowNamed("Child tag format") as StubNode, "io-select")[0] as StubNode;
    assert.equal(fmt.value, "separate", "умолчание — раздельно");
    v.writes.length = 0;
    fmt.value = "nested";
    fmt.dispatch("change");
    assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:sub-nested:status_sub"],
      "своя запись, и она одна");
    assert.equal((v.writes[0] as Write).patch["pkm"]["fields"]["order"]["subNested"]["status_sub"], true,
      "ключ уехал в настройки");
    v.draw();
    assert.equal((all(rowNamed("Child tag format") as StubNode, "io-select")[0] as StubNode).value, "nested",
      "после перерисовки показывает записанное");
    ok("`Child tag format`: над предусловием, пишет `subNested` дочернего Field");
  }

  /* `YAML of navigator values` (PRD 10.13.272): ряд есть только при навигаторе. */
  const yamlNav = all(rowNamed("YAML of navigator values") as StubNode, "io-select")[0] as StubNode;
  assert.ok(yamlNav, "при навигаторе ряд в разделе свойства есть");
  assert.equal(yamlNav.value, "off", "умолчание — выключен");
  v.writes.length = 0;
  yamlNav.value = "on";
  yamlNav.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:yaml-navigator:status_sub"],
    "своя запись, и она одна");
  assert.equal((v.writes[0] as Write).patch["pkm"]["fields"]["order"]["yamlNavigator"]["status_sub"], true,
    "ключ уехал в настройки");
  v.draw();
  assert.equal((all(rowNamed("YAML of navigator values") as StubNode, "io-select")[0] as StubNode).value, "on",
    "после перерисовки показывает записанное");
  const offNav = all(rowNamed("Parent is Navigator") as StubNode, "io-select")[0] as StubNode;
  offNav.value = "off";
  offNav.dispatch("change");
  v.draw();
  assert.ok(!rowNamed("YAML of navigator values"), "без навигатора ряда нет");
  ok("`YAML of navigator values`: только при навигаторе, пишет свой ключ");
}

{
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  const names = all(v.host, "io-item__name").map(n => String(n.textContent || "").trim());
  assert.ok(!names.includes("Child Field"),
    "у Field без дочернего этого ряда нет: контролу нечего переключать (З8)");
  ok("замечание 6: у Field без дочернего ряда Child Field нет");
}
{
  /*
   * Раньше здесь проверялось, что у дочернего Field нет своего ряда `Active`:
   * его включает родитель, и делает это `toggleSub` — двумя записями, а не
   * одной. Выбрать дочерний Field было можно только через его строку в
   * списке, а строки нет (В7, 2026-08-28), — значит и выбрать нечего.
   *
   * Утверждение осталось верным, но проверять его больше не на чем: путь,
   * которым сюда приходили, закрыт решением. Проверка снята, а не переписана
   * на подпорку: подпорка вернула бы состояние, которого плагин не выдаёт, —
   * ровно то, с чего началась эта уборка.
   */
  ok("замечание 6: дочерний Field включается только родителем (снято, см. В7)");
}

/* ---- Active вернулся в правую колонку (решение заказчика 2026-08-27) --- */
{
  const v = makeView();
  const rows = all(v.host, "io-item");
  const activeRow = rows.find(r =>
    String(all(r, "io-item__name")[0]?.textContent || "").trim() === "Active") as StubNode;
  assert.ok(activeRow, "у Field есть ряд Active");
  const mode = all(activeRow, "io-select")[0] as StubNode;
  assert.deepEqual(mode.children.map(c => String(c.value || "")), ["yes", "no", "hotkey_only"],
    "значения в конфиге прежние (З1): yes, no, hotkey_only");
  assert.deepEqual(mode.children.map(c => String(c.textContent || "").trim()),
    ["Yes", "No", "Commands only"], "подписи человеческие, без подчёркиваний");
  mode.value = "hotkey_only";
  mode.dispatch("change");
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:active:status"],
    "Active пишется той же записью, что и в старой доске");
  ok("Active вернулся в правую колонку и пишется как раньше");
}

/* ---- сброс цвета Value к цвету темы (решение заказчика 2026-08-27) ----- */
{
  const v = makeView();
  const row = all(v.host, "io-vals__row")[0] as StubNode;
  const tools = one(row, "io-valtools");
  const labels = tools.children.map(c => String(c.getAttribute("aria-label") || ""));
  assert.deepEqual(labels,
    ["Reset the colors of #todo back to the colors of the theme", "Remove #todo"],
    "сброс стоит перед удалением, он один на оба цвета, и подпись у него одна");
  (tools.children[0] as StubNode).click();
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:visuals:tag:color-reset:status"],
    "сброс — одна запись на оба цвета");
  const wrote = v.writes[0]?.patch?.visual?.tags?.byTag?.status?.["#todo"];
  assert.equal(wrote.fillColor, "", "заливка вернулась к цвету темы");
  assert.equal(wrote.textColor, "", "цвет текста тоже");
  ok("сброс цвета Value вернулся: одна кнопка на оба цвета, перед удалением");
}
{
  const v = makeView();
  const row = all(v.host, "io-vals__row")[0] as StubNode;
  (one(row, "io-valtools").children[0] as StubNode).click();
  const again = all(v.host, "io-vals__row")[0] as StubNode;
  const labels = one(again, "io-valtools").children
    .map(c => String(c.getAttribute("aria-label") || ""));
  assert.deepEqual(labels, ["Remove #todo"],
    "сбрасывать больше нечего, и кнопки сброса нет: контрол без работы не показывается (З8)");
  assert.equal(all(again, "io-warn").length, 0,
    "у Value без своего цвета претензий к контрасту нет: цвет темы посчитать нечем");
  ok("сброс исчезает, когда у Value своего цвета не осталось");
}

/* ======================================================================
 * Второй круг замечаний заказчика по редактору Fields (2026-08-27).
 * ====================================================================== */

/* ---- 2: обе кнопки добавления акцентные -------------------------------- */
{
  const v = makeView();
  const foot = one(v.host, "io-vals__foot");
  const addValue = foot.children.find(c => String(c.tagName) === "BUTTON") as StubNode;
  assert.ok(addValue.classList.contains("io-btn--cta"),
    "Add Value акцентная, как и Add Field");
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  const rule = /\.io-btn--cta \{([^}]*)\}/.exec(css);
  assert.ok(/background:\s*var\(--interactive-accent\)/.test(String(rule?.[1])),
    "цвет кнопки — акцент темы, а не литерал (З6): в теме Obsidian он и есть фиолетовый");
  assert.ok(/color:\s*var\(--text-on-accent\)/.test(String(rule?.[1])),
    "текст на кнопке читается поверх акцента");
  ok("второй круг 2: Add Field и Add Value акцентные, цвет из переменной темы");
}

/* ---- 3: у ссылки своя подсказка Value и свой плейсхолдер ---------------- */
{
  const v = makeView();
  const project = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  assert.ok(project, "в списке есть Field, с которого начнём");
  /* Field типа link в конфиге проверки нет — создаём его окном. */
  v.reply({ name: "client", kind: "wikilink" });
  addFieldButton(v.host).click();

  const mark = all(v.host, "io-help").find(b =>
    String(b.getAttribute("aria-label") || "") === "More about Value") as StubNode;
  mark.click();
  const tip = String(all(one(v.host, "io-vals__tipslot"), "io-tip")[0]?.textContent || "");
  assert.ok(tip.includes("[[") && tip.includes("links to") && !tip.includes("#todo"),
    "подсказка Value у ссылки говорит про wikilink, а не про тег");
  assert.ok(!tip.includes("#"), "решётки в подсказке ссылки нет: у ссылки её и не бывает");

  const foot = one(v.host, "io-vals__foot");
  const input = foot.children.find(c => String(c.tagName) === "INPUT") as StubNode;
  assert.equal(input.placeholder, "[[wikilink]] / wikilink",
    "скобки не обязательны, и поле об этом говорит");
  ok("второй круг 3: у ссылки своя подсказка Value и свой плейсхолдер");
}

/* ---- 4: текст редактора того же размера, что остальные настройки -------- */
{
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  const rule = /\.io-fields \{([\s\S]*?)\n\}/.exec(css);
  assert.ok(/font-size:\s*var\(--font-ui-small\)/.test(String(rule?.[1])),
    "размер текста редактора задан переменной строки настройки, а не наследуется от документа");
  ok("второй круг 4: размер текста редактора пришит к --font-ui-small");
}

/* ---- 5: имя Field не обрезается чипом и стрелками ---------------------- */
{
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  const tools = /\.io-fields__tools \{([\s\S]*?)\n\}/.exec(css);
  /* В покое места под стрелки нет вовсе (💬 к тесту 1 цикла 127), у рабочей строки — не шире 50px: две стрелки и глаз Field по 16px. */
  const width = /width:\s*(\d+)(?:px)?;/.exec(String(tools?.[1]));
  assert.ok(width && Number(width[1]) === 0,
    "в покое строка не держит места под стрелки: имя Field идёт до края");
  const active = /\[aria-current="true"\] \.io-fields__tools \{[^}]*width:\s*(\d+)px/.exec(css);
  assert.ok(active && Number(active[1]) <= 50,
    "место под стрелки сузилось: вместе с чипом типа они съедали имя Field");
  const icon = /\.io-fields__tools \.io-icon \{([^}]*)\}/.exec(css);
  const iconWidth = /width:\s*(\d+)px/.exec(String(icon?.[1]));
  assert.ok(iconWidth && Number(iconWidth[1]) <= 16, "и сами стрелки стали уже");
  ok("второй круг 5: стрелки сузились, чип типа назван одним коротким словом");
}

/* ---- 6: правая колонка Field типа Emoji ------------------------------- */
{
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  const subs = all(v.host, "io-sub").map(subTitle);
  assert.deepEqual(subs, ["Value", "Behavior", "YAML property"],
    "значение идёт первым, за ним поведение и свойство заметки (1.4.1.2.4)");
  const step = all(v.host, "io-select").find(s =>
    String(s.getAttribute("aria-label") || "").startsWith("Steps by")) as StubNode;
  assert.deepEqual(step.children.map(c => String(c.textContent || "").trim()),
    ["Fixed step", "Command", "Custom step", "List of Values"],
    "подписи режимов шага — те, которые назвал заказчик (четвёртый — его `В-247`)");
  assert.deepEqual(step.children.map(c => String(c.value || "")),
    ["increment", "command", "custom", "list"], "значения в конфиге прежние (З1), `list` — новый");
  ok("второй круг 6: у Field типа Emoji свой заголовок и понятные подписи режимов");
}
{
  /* `В-247`: у Element-списка знак и формат в каждом Value — строк знака и
     формата нет, есть поле Values; запись — Values строками и режим `list`. */
  const v = makeView();
  const dueKey = (v.model.listFields() as Array<{ key: string; label: string }>).find(f => f.label === "Due")!.key;
  v.model.elementEditor(dueKey).setList("\u{1F642}‍↕️yes\n\n\u{1F4A1}");
  v.draw();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  const names = all(v.host, "io-item__name").map(n => String(n.textContent || "").trim());
  assert.ok(!names.includes("Emoji prefix") && !names.includes("Value format"), "у списка остались строки знака и формата: " + names.join(", "));
  assert.ok(names.includes("Values"), "у списка нет строки Values: " + names.join(", "));
  const ed = v.model.elementEditor(dueKey);
  assert.deepEqual([ed.mode, ed.list], ["list", ["\u{1F642}‍↕️yes", "\u{1F4A1}"]], "Values списка записаны строками без пустых");
  ok("В-247: у Element-списка строка Values вместо знака и формата");

  /* Его замечание к тесту 4 цикла 104: строка на Value, `Add Value` внизу и
     выбиралка Binder у каждого поля. */
  const box = one(v.host, "io-elist");
  const rowsNow = (): StubNode[] => all(one(v.host, "io-elist"), "io-elist__row").filter(r => !r.classList.contains("io-elist__foot"));
  assert.deepEqual(rowsNow().map(r => String(one(r, "io-text").value)), ["\u{1F642}‍↕️yes", "\u{1F4A1}"],
    "у каждого Value своя строка, в порядке списка");
  assert.equal(all(v.host, "io-textarea").length, 0, "одного длинного поля на все Values больше нет");
  assert.deepEqual(all(rowsNow()[0]!, "io-pick__tab").map(t => String(t.getAttribute("aria-label") || "")), ["Emoji", "Symbol", "Kaomoji"],
    "у поля Value выбиралка с теми же вкладками, что у Binder");
  const foot = one(box, "io-elist__foot");
  one(foot, "io-text").value = "\u{1F921}";
  (all(foot, "io-btn").find(b => String(b.textContent || "").trim() === "Add Value") as StubNode).click();
  assert.deepEqual(v.model.elementEditor(dueKey).list, ["\u{1F642}‍↕️yes", "\u{1F4A1}", "\u{1F921}"], "Add Value дописывает Value последним");
  one(rowsNow()[0]!, "io-icon--danger").click();
  assert.deepEqual(v.model.elementEditor(dueKey).list, ["\u{1F4A1}", "\u{1F921}"], "✕ снимает свой Value");
  const first = one(rowsNow()[0]!, "io-text");
  first.value = "\u{1F4A1}idea";
  first.dispatch("change");
  assert.deepEqual(v.model.elementEditor(dueKey).list, ["\u{1F4A1}idea", "\u{1F921}"], "правка в строке пишет свой Value");
  ok("В-247, тест 4 цикла 104: Values списка — строками, с Add Value и выбиралкой Binder");


  /* Тест 1 цикла 105: имя над строками, рамка таблицы Values, ⠿ переставляет. */
  const stack = one(v.host, "io-item--stack");
  assert.ok(one(stack, "io-elist").classList.contains("io-vals"), "строки Values не в рамке таблицы Values");
  assert.equal(all(stack, "io-item__control").length, 0, "у Values осталась колонка контрола справа от имени");
  const ev = { preventDefault() {}, stopPropagation() {}, dataTransfer: null };
  one(rowsNow()[1]!, "io-grip").dispatch("dragstart", ev);
  rowsNow()[0]!.dispatch("drop", ev);
  assert.deepEqual(v.model.elementEditor(dueKey).list, ["\u{1F921}", "\u{1F4A1}idea"], "⠿ не переставил Value");
  ok("тест 1 цикла 105: Values списка — имя над строками, рамка и ⠿");
  /* В-278 «у всех Fields»: глаз у Value списка — пишет `listHidden`, идёт за переименованием, уходит с ✕. */
  {
    const eye = one(rowsNow()[0]!, "io-elist__eye");
    assert.equal(eye.getAttribute("aria-pressed"), "true", "умолчание — Value видно");
    eye.click();
    v.draw();
    assert.deepEqual(v.model.elementEditor(dueKey).listHidden, ["\u{1F921}"], "глаз не записал спрятанное");
    assert.ok(rowsNow()[0]!.classList.contains("io-elist__row--hidden"), "спрятанная строка не приглушена");
    const renamed = one(rowsNow()[0]!, "io-text");
    renamed.value = "\u{1F921}x";
    renamed.dispatch("change");
    assert.deepEqual(v.model.elementEditor(dueKey).listHidden, ["\u{1F921}x"], "переименованное не осталось спрятанным");
    v.draw();
    one(rowsNow()[0]!, "io-icon--danger").click();
    assert.deepEqual(v.model.elementEditor(dueKey).listHidden, [], "снятое ✕ осталось среди спрятанных");
    ok("В-278: глаз у Value списка Element — запись, переименование, снятие");
  }
}
{
  /* Его заказ 2026-09-29: имя дочернего Field под `Name in tagWheel`, видно
     только у Field с дочерними Values; пустое поле показывает, что выведется. */
  const v = makeView();
  const subRowOf = (): StubNode | undefined => all(v.host, "io-item")
    .find(r => String(all(r, "io-item__name")[0]?.textContent || "").trim() === "Child name in tagWheel");
  const pick = (label: string): void => {
    one(rowsOf(v.host).find(r => nameIn(r) === label) as StubNode, "io-fields__pick").click();
  };
  assert.equal(v.model.addField("Plain", "tag").ok, true, "Field без дочерних Values не завёлся");
  v.draw();
  const withKids = (v.model.listFields() as Array<{ key: string; label: string; kind: string; subKey: string }>)
    .filter(f => f.subKey)
    .map(f => ({ f, kids: (v.model.valuesEditor(f.key).tree as Array<{ children?: unknown[] }>).some(n => (n.children || []).length > 0) }));
  const shown = withKids.find(x => x.kids)!, bare = withKids.find(x => !x.kids)!;
  assert.ok(shown && bare, "в фикстуре нет Field с дочерними Values и без них: " + JSON.stringify(withKids.map(x => [x.f.label, x.kids])));
  pick(bare.f.label);
  assert.equal((subRowOf() as unknown as { hidden?: boolean } | undefined)?.hidden, true, "у Field без дочерних Values строка имени дочки видна");
  pick(shown.f.label);
  const row = subRowOf()!;
  assert.equal((row as unknown as { hidden?: boolean }).hidden, false, "у Field с дочерними Values строки имени дочки не видно");
  const input = one(row, "io-text");
  assert.equal((input as unknown as { placeholder?: string }).placeholder, v.model.subLabelShown(), "пустое поле не говорит, что выведется");
  input.value = "kid";
  input.dispatch("change");
  assert.equal(v.model.getSubLabel(shown.f.subKey), "kid", "имя дочки не записалось");
  ok("строка io-field-short-sub: видна при дочерних Values, пишет имя дочки");
}
{
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  const withTip = all(v.host, "io-item").filter(r => all(r, "io-help").length)
    .map(r => String(all(r, "io-item__name")[0]?.textContent || "").trim());
  assert.deepEqual(withTip,
    /* Порядок тот же, что у строк: значение Field идёт до его поведения
       (замечание заказчика 1.4.1.2.4). */
    [SHORT_NAME, "Emoji prefix", "Value format", "Steps by", "Command",
      "Active", "Prefix behavior", "Prerequisite Field",
      /*
       * У `Property` подсказка появилась 2026-09-01 (замечание 1.3.2.1).
       * Заказчик 2026-08-27 решил обратное — «?» здесь не ставить, потому что
       * подсказка раздела стоит прямо над ней, — и теперь попросил вернуть.
       * Прежнее решение записано, чтобы третий круг не начался с нуля.
       */
      "Property", "Property type", "How to show Value in YAML"],
    "подсказка есть у каждой строки Field типа Emoji, включая имя свойства заметки");
  ok("второй круг 6: у каждой строки Field типа Emoji есть подсказка");
}



/* ---- 7б: переключатель дочернего Field держит выбор -------------------- */
{
  /*
   * Дефект со слов заказчика: выпадающий список всегда показывал `yes`.
   * Причина не в вёрстке: настоящий `normalizePkmOrder` из `main.js`
   * выбрасывает ключи `_sub` из `left` и `right`, поэтому `listFields()` в
   * живой панели строки дочернего Field не отдаёт, а вёрстка читала состояние
   * оттуда. Здесь нормализация ведёт себя как настоящая — иначе проверка
   * прошла бы и на сломанном коде.
   */
  const strictNormalize = (raw: Any): Any => {
    const o = normalizePkmOrder(raw);
    const drop = (arr: string[]): string[] => arr.filter(k => !/_sub$/.test(String(k)));
    return { ...o, left: drop(o.left), right: drop(o.right) };
  };
  const cfg = makeConfig();
  const writes: Write[] = [];
  const merge = (dst: Any, src: Any): void => {
    for (const key of Object.keys(src || {})) {
      const value = src[key];
      if (value && typeof value === "object" && !Array.isArray(value)) {
        if (!dst[key] || typeof dst[key] !== "object") dst[key] = {};
        merge(dst[key], value);
      } else dst[key] = value;
    }
  };
  const plugin = {
    getConfig: () => cfg,
    setConfigPatch(patch: Any, reason: string) {
      writes.push({ reason: String(reason || ""), patch });
      merge(cfg, patch);
    },
  };
  const host = makeNode("div");
  const state: FieldsViewState = { selected: "status" };
  let cleanup: (() => void) | null = null;
  const draw = (): void => {
    if (cleanup) cleanup();
    host.empty();
    cleanup = renderFieldsEditor(host as unknown as El, {
      model: createFieldsModel({
        plugin: plugin as never,
        normalizePkmOrder: strictNormalize,
        pkmOrderFields: [],
        cfg,
        deepState: deepState as never,
      }),
      ctx: { get: () => 100, set: async () => {}, run: async () => {}, watch: () => () => {} } as never,
      state,
      enabled: true,
      showTips: false,
      redraw: draw,
      notice: () => {},
      askNewField: done => done(null),
      confirmDeleteField: (_name, done) => done(false),
    });
  };
  draw();

  const childPick = (): StubNode => {
    const hit = all(host, "io-select").find(s =>
      String(s.getAttribute("aria-label") || "") === "Child Field of status");
    assert.ok(hit, "ряд Child Field на месте и при настоящей нормализации");
    return hit as StubNode;
  };
  assert.equal(all(host, "io-fields__item").length, 2,
    "строки дочернего Field в списке нет: настоящая нормализация выбрасывает ключ _sub");
  assert.equal(childPick().value, "after-parent",
    "сначала дочерний Field включён и ждёт родителя");
  const pick = childPick();
  pick.value = "hide";
  pick.dispatch("change");
  assert.deepEqual(writes.map(w => w.reason),
    ["pkm:behavior:leftmode:subtoggle:status_sub", "pkm:behavior:order:sub:status_sub"],
    "переключение пишет теми же двумя записями");
  assert.equal(childPick().value, "hide",
    "и после перерисовки список показывает выбранное, а не умолчание");
  assert.equal(String(cfg.pkm.fields.order.active.status_sub), "no", "в конфиге тоже no");

  const back = childPick();
  back.value = "always";
  back.dispatch("change");
  assert.equal(childPick().value, "always",
    "и третье положение держится при настоящей нормализации");
  assert.equal(cfg.pkm.fields.order.subWithoutParent.status_sub, true,
    "разрешение работать без родителя доехало до конфига через настоящий нормализатор");
  ok("второй круг 7б: переключатель дочернего Field держит выбор и при настоящей нормализации");
}

/* ======================================================================
 * Третий круг замечаний заказчика по редактору Fields (2026-08-27).
 * ====================================================================== */

/* ---- 1: красная кнопка не проигрывает стилям Obsidian ------------------ */
{
  /*
   * Кнопка показалась пустым белым квадратом: одноклассовое правило проиграло
   * двухчастному селектору Obsidian, фон остался обычным, а корзина,
   * обесцвеченная в белый, стала белой на белом. Цвет фона и цвет значка
   * теперь объявлены одним правилом с удвоенным классом.
   */
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  const doubled = /\.io-danger\.io-danger \{([^}]*)\}/.exec(css);
  assert.ok(doubled, "у красной кнопки есть правило с удвоенным классом");
  const body = String(doubled?.[1]);
  assert.ok(/background:\s*var\(--background-modifier-error\)/.test(body),
    "фон объявлен там, где Obsidian его уже не перебьёт");
  assert.ok(/color:\s*var\(--text-on-accent\)/.test(body),
    "и цвет значка объявлен тем же правилом: разойтись им больше не на чем");
  ok("третий круг 1: красная кнопка объявлена удвоенным классом, фон и цвет вместе");
}

/* ---- 2 и 3: три раздела правой колонки -------------------------------- */
{
  const v = makeView();
  const subs = all(v.host, "io-sub").map(subTitle);
  assert.deepEqual(subs, ["Values", "Behavior", "YAML property"],
    "разделы: значения, поведение, свойство заметки (1.4.1.2.4)");

  /*
   * У каждого раздела свой «?». `Behavior` был единственным без него, и
   * заказчик это заметил (замечание 1.4.1.2.5). Проверяются все, а не один:
   * следующий раздел добавят так же — заголовком и без объяснения.
   */
  const mute = all(v.host, "io-sub")
    .filter(head => !all(head, "io-help").length)
    .map(head => String(head.textContent || "").replace("?", "").trim());
  assert.deepEqual(mute, [],
    "эти разделы правой колонки ничего о себе не говорят: " + mute.join(", "));
  const behaviorRows = all(v.host, "io-item")
    .map(r => String(all(r, "io-item__name")[0]?.textContent || "").trim());
  /* Имя дочернего Field — под именем родителя: у Field фикстуры дочерние
     Values есть (его заказ 2026-09-29). */
  assert.deepEqual(behaviorRows.slice(0, 5), [SHORT_NAME, "Child name in tagWheel", "Active", "Prefix behavior", "Child Field"],
    "имя в TagWheel стоит до раздела, а под Behavior — Active, Prefix behavior и Child Field");
  ok("третий круг 2: раздел называется Behavior и держит три настройки");
}
{
  const v = makeView();
  const mark = all(v.host, "io-help").find(b =>
    String(b.getAttribute("aria-label") || "") === "More about YAML property") as StubNode;
  assert.ok(mark, "у заголовка раздела свойства заметки есть подсказка");
  mark.click();
  const tips = all(v.host, "io-tip").map(t => String(t.textContent || ""));
  const tip = tips.find(t => t.includes("Inline to note")) || "";
  assert.ok(tip, "подсказка называет команду, ради которой раздел существует");
  assert.ok(tip.includes("Transform"), "и вкладку, где эта команда живёт");
  assert.ok(tip.includes("not copied"), "и что будет, если оставить свойство пустым");
  ok("третий круг 3: у раздела YAML property есть подсказка про Transform и inline to note");
}

/* ---- 4: дочерняя строка таблицы заметно серее -------------------------- */
{
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  const rule = /\.io-vals__row--child \{([^}]*)\}/.exec(css);
  assert.ok(/background:\s*var\(--background-secondary\)/.test(String(rule?.[1])),
    "фон дочерней строки — --background-secondary: прежний почти сливался с таблицей");
  ok("третий круг 4: дочерняя строка таблицы заметно серее родительской");
}

/* ---- 5: текст в таблице того же размера, что в предпросмотре ----------- */
{
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  assert.ok(/\.io-vals \{ font-size: var\(--font-ui-smaller\); \}/.test(css),
    "размер текста таблицы задан переменной, а не наследуется от редактора");
  /* Файл лежит с CRLF, поэтому между селекторами не «\n», а «\r\n». */
  const inner = /\.io-fields \.io-vals__row \.io-text,\s*\.io-fields \.io-vals__row \.io-select \{([^}]*)\}/
    .exec(css);
  assert.ok(/font-size:\s*var\(--font-ui-smaller\)/.test(String(inner?.[1])),
    "и у контролов внутри строки тоже — иначе Obsidian вернёт им свой размер");
  ok("третий круг 5: текст таблицы Values уменьшен до размера предпросмотра");
}

/* ---- 6: строки Field типа Emoji ---------------------------------------- */
{
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  const format = all(v.host, "io-text--mono").find(n =>
    String(n.getAttribute("aria-label") || "").startsWith("Value format for")) as StubNode;
  assert.equal(format.placeholder, "YYYY-MM-DD / HHmm / 1",
    "плейсхолдер показывает три работающие формы: дату, время и счётчик");
  const mark = all(v.host, "io-help").find(b =>
    String(b.getAttribute("aria-label") || "") === "More about Value format") as StubNode;
  mark.click();
  const tip = all(v.host, "io-tip").map(t => String(t.textContent || ""))
    .find(t => t.includes("YYYY")) || "";
  for (const example of ["2026-10-04", "04.10", "1435", "001"]) {
    assert.ok(tip.includes(example), "в подсказке формата есть пример " + example);
  }
  assert.ok(tip.includes("never steps"),
    "и сказано, что маска не из этого набора шагать не будет");
  ok("третий круг 6: у Value format человеческий плейсхолдер и подсказка с примерами");
}
{
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  const names = all(v.host, "io-item__name").map(n => String(n.textContent || "").trim());
  assert.ok(names.includes("Emoji prefix") && names.includes("Value format"),
    "строки названы так, как назвал заказчик");
  assert.ok(!names.includes("Marker") && !names.includes("Format"),
    "прежних имён не осталось");
  ok("третий круг 6: Marker и Format переименованы в Emoji prefix и Value format");
}

/* ======================================================================
 * Четвёртый круг замечаний заказчика по редактору Fields (2026-08-27).
 * ====================================================================== */

/* ---- 1: описание Steps by словами заказчика ---------------------------- */
{
  const v = makeView();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  const stepRow = all(v.host, "io-item").find(r =>
    String(all(r, "io-item__name")[0]?.textContent || "").trim() === "Steps by") as StubNode;
  assert.equal(String(all(stepRow, "io-item__desc")[0]?.textContent || "").trim(),
    "What should happen with the Value when you use next or previous command",
    "описание — то, которое дал заказчик; next и previous оформлены как команды");
  const codes = all(all(stepRow, "io-item__desc")[0] as StubNode, "io-code")
    .map(c => String(c.textContent || "").trim());
  assert.deepEqual(codes, ["next", "previous"], "обе команды оформлены как <code> (Ст11)");
  ok("четвёртый круг 1: описание Steps by заменено словами заказчика");
}

/* ---- 3: удаление значения красное и не наезжает на рамку --------------- */
{
  const v = makeView();
  const row = all(v.host, "io-vals__row")[0] as StubNode;
  const del = one(row, "io-valtools").children
    .find(c => String(c.getAttribute("aria-label") || "").startsWith("Remove ")) as StubNode;
  assert.ok(String(del.className || "").includes("io-icon--danger"),
    "удаление значения помечено красным классом");
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  assert.ok(/\.io-icon--danger \{\s*color: var\(--text-error\);\s*\}/.test(css),
    "цвет красного значка — из переменной темы (З6)");
  /*
   * Наезд на рамку был арифметическим: две кнопки по 25px с зазором не влезали
   * в колонку 44px. Проверяется тем же способом, что и ширина таблицы в гейте:
   * заглушка DOM ничего не раскладывает, а числа сложить может.
   */
  const tools = /\.io-valtools \.io-icon \{([^}]*)\}/.exec(css);
  const iconWidth = Number((/width:\s*(\d+)px/.exec(String(tools?.[1])) || [])[1]);
  const gapRule = /\.io-valtools \{([^}]*)\}/.exec(css);
  const gap = Number((/gap:\s*(\d+)/.exec(String(gapRule?.[1])) || [])[1]);
  /* Отступ ячейки от края колонки входит в ту же сумму: он и есть то, чем
     кнопка отодвинута от рамки таблицы (пятый круг замечаний). */
  const toolsPad = Number((/padding-right:\s*(\d+)px/.exec(String(gapRule?.[1])) || [])[1]);
  const grid = /\.io-vals__head,\s*\.io-vals__row \{[\s\S]*?grid-template-columns:([^;]+);/.exec(css);
  const lastTrack = Number((/(\d+)px\s*;?\s*$/.exec(String(grid?.[1]).trim()) || [])[1]);
  assert.ok(Number.isFinite(iconWidth) && Number.isFinite(gap) && Number.isFinite(lastTrack)
    && Number.isFinite(toolsPad),
    "ширины кнопок, зазор, отступ и последняя колонка объявлены числами");
  assert.ok(iconWidth * 2 + gap + toolsPad <= lastTrack,
    "две кнопки с зазором и отступом помещаются в последнюю колонку: "
    + (iconWidth * 2 + gap + toolsPad) + " ≤ " + lastTrack);
  ok("четвёртый круг 3: удаление значения красное, и обе кнопки помещаются в колонку");
}

/* ---- 4: одна подсказка на узел ----------------------------------------- */
{
  /*
   * Obsidian показывает `aria-label` своей всплывающей подсказкой на тёмном
   * фоне, а браузер поверх неё рисует `title` на светлом. Узел с обоими
   * атрибутами даёт ДВЕ подсказки — и одинаковый текст в них ничего не
   * исправляет: коробки всё равно две, тёмная и светлая поверх неё.
   *
   * Первая версия этой проверки падала только на разном тексте, поэтому
   * четвёртый круг замечаний закрылся зелёными проверками и незакрытым
   * дефектом (заказчик увидел его снова, пятый круг). Теперь запрещён сам
   * второй атрибут.
   *
   * Проверка обходит всё дерево редактора: правило общее, а не про конкретную
   * кнопку, и нарушить его легко любой новой строкой вёрстки.
   */
  const check = (host: StubNode, where: string): void => {
    const bad: string[] = [];
    const walk = (n: StubNode): void => {
      const label = String(n.getAttribute("aria-label") || "").trim();
      const title = String(n.title || "").trim();
      if (label && title) {
        bad.push(where + " " + String(n.tagName).toLowerCase()
          + ": aria-label «" + label + "» и title «" + title + "» на одном узле");
      }
      n.children.forEach(walk);
    };
    walk(host);
    assert.deepEqual(bad, [],
      "у этих узлов по две всплывающие подсказки:\n  " + bad.join("\n  "));
  };

  const v = makeView();
  check(v.host, "tag");
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  check(v.host, "emoji");
  const link = makeLinkView();
  check(link.host, "link");
  ok("шестой круг 3: ни у одного узла редактора нет двух подсказок сразу");
}
{
  /* И тот же запрет внутри помощника: он единственное место, где подпись
     кнопки собирается, и правило должно жить там, а не в памяти. */
  const host = makeNode("div");
  const node = btn(host as unknown as El, "io-icon", {
    text: "x",
    label: "Do the thing",
    title: "and here is why",
  }) as unknown as StubNode;
  assert.equal(node.getAttribute("aria-label"), "Do the thing — and here is why",
    "label и title слились в одну подпись");
  assert.equal(String(node.title || ""), "",
    "и `title` не поставлен вовсе: вторую подсказку рисует именно он");
  ok("шестой круг 3: btn пишет подпись только в aria-label");
}

/* ======================================================================
 * Родитель значения ссылки: контрол вернулся (2026-08-27).
 * ====================================================================== */

/**
 * Ссылка с одним значением и тег с двумя — иначе списку родителей нечего
 * предложить: варианты собираются из значений Fields, которые сами не ссылки.
 */
function makeLinkView(ask?: NonNullable<Parameters<typeof renderFieldsEditor>[1]["askLinkValueRename"]>): {
  host: StubNode;
  writes: Write[];
  cfg: Any;
  draw: () => void;
} {
  const cfg = makeConfig();
  cfg.pkm.fields.order.right.push("project");
  cfg.pkm.fields.order.labels.project = "Project";
  cfg.pkm.fields.order.strictNames.project = "project";
  cfg.pkm.fields.order.types.project = "wikilink";
  cfg.pkm.fields.order.active.project = "yes";
  cfg.pkm.fields.order.freeRoam.project = "off";
  cfg.pkm.fields.order.enabled.project = true;
  cfg.pkm.fields.links.fields.push({
    id: "project", orderKey: "project", source: "wikilinks:project",
    values: [{ token: "ClientA", active: true }, { token: "ProjectX", active: true }],
  });
  const writes: Write[] = [];
  const merge = (dst: Any, src: Any): void => {
    for (const key of Object.keys(src || {})) {
      const value = src[key];
      if (value && typeof value === "object" && !Array.isArray(value)) {
        if (!dst[key] || typeof dst[key] !== "object") dst[key] = {};
        merge(dst[key], value);
      } else dst[key] = value;
    }
  };
  const plugin = {
    getConfig: () => cfg,
    setConfigPatch(patch: Any, reason: string) {
      writes.push({ reason: String(reason || ""), patch });
      merge(cfg, patch);
    },
  };
  const host = makeNode("div");
  const state: FieldsViewState = { selected: "project" };
  let cleanup: (() => void) | null = null;
  const draw = (): void => {
    if (cleanup) cleanup();
    host.empty();
    cleanup = renderFieldsEditor(host as unknown as El, {
      model: createFieldsModel({
        plugin: plugin as never, normalizePkmOrder, pkmOrderFields: [],
        cfg, deepState: deepState as never,
      }),
      ctx: { get: () => 100, set: async () => {}, run: async () => {}, watch: () => () => {} } as never,
      state, enabled: true, showTips: false, redraw: draw,
      notice: () => {},
      askNewField: done => done(null),
      confirmDeleteField: (_name, done) => done(false),
      ...(ask ? { askLinkValueRename: ask } : {}),
    });
  };
  draw();
  return { host, writes, cfg, draw };
}

/*
 * Его замечание к тесту 2 цикла 98: окно цены переименования Value-ссылки —
 * с первой набранной буквы, без Enter. Первое `input` зовёт окно с `live`;
 * `change` от ухода фокуса в окно второй раз его не зовёт; имя пишет то, что
 * окно отдало. Ссылок нет (`live` не открыл окна) — поле обычное до ухода.
 */
{
  const calls: Array<{ next: string; live: boolean }> = [];
  const held: { give?: (name: string) => void } = {};
  const v = makeLinkView((_old, next, apply, _revert, live) => {
    calls.push({ next, live: !!live });
    if (live) { held.give = apply; return true; }
    apply(next);
    return false;
  });
  const token = one(all(v.host, "io-vals__row")[0] as StubNode, "io-valcell").children[0] as StubNode;
  token.value = "C";
  token.dispatch("input");
  token.dispatch("change");
  assert.deepEqual(calls, [{ next: "C", live: true }], "окно зовётся на первой букве, и change за ним не зовёт второе");
  assert.ok(held.give, "окно получило, чем писать имя");
  held.give!("ClientB");
  const names = v.cfg.pkm.fields.links.fields.find((f: Any) => f.id === "project").values.map((x: Any) => x.token);
  assert.ok(names.includes("ClientB") && !names.includes("ClientA"), "пишется имя из окна, а не первая буква: " + names.join());

  const quiet: Array<{ next: string; live: boolean }> = [];
  const w = makeLinkView((_old, next, apply, _revert, live) => {
    quiet.push({ next, live: !!live });
    if (live) return false;
    apply(next);
    return false;
  });
  const t2 = one(all(w.host, "io-vals__row")[0] as StubNode, "io-valcell").children[0] as StubNode;
  t2.value = "ClientC";
  t2.dispatch("input");
  t2.dispatch("change");
  assert.deepEqual(quiet, [{ next: "ClientC", live: true }, { next: "ClientC", live: false }],
    "ссылок нет — окна нет, и уход из поля спрашивает ещё раз, как прежде");
  ok("окно цены Value-ссылки открывается с первой буквы, а не по Enter");
}
/* Его замечание к тесту 2 цикла 99: Value `[[Man1]]` правится без скобок, уход из поля их возвращает. */
{
  const calls: string[] = [];
  const v = makeLinkView((_old, next, apply, _revert, live) => { calls.push(next); if (!live) apply(next); return false; });
  const field = v.cfg.pkm.fields.links.fields.find((f: Any) => f.id === "project");
  field.values[0].token = "[[Man1]]";
  v.draw();
  const token = one(all(v.host, "io-vals__row")[0] as StubNode, "io-valcell").children[0] as StubNode;
  assert.equal(String(token.value), "[[Man1]]", "контроль: без фокуса скобки на месте");
  token.dispatch("focus");
  assert.equal(String(token.value), "Man1", "в фокусе скобки не ушли");
  token.value = "Man2";
  token.dispatch("input");
  assert.deepEqual(calls, ["[[Man2]]"], "окно цены получило имя без скобок");
  token.dispatch("change");
  const names = v.cfg.pkm.fields.links.fields.find((f: Any) => f.id === "project").values.map((x: Any) => x.token);
  assert.ok(names.includes("Man2") && !names.includes("Man1"), "не переименовано в Man2 (скобки конфиг не хранит): " + names.join());
  const again = one(all(v.host, "io-vals__row")[0] as StubNode, "io-valcell").children[0] as StubNode;
  again.dispatch("focus");
  again.dispatch("blur");
  assert.equal(String(again.value), "[[Man2]]", "уход из поля не вернул скобки");
  ok("Value-ссылка правится без скобок, уход из поля их возвращает");
}

/** Ячейка уровня у строки таблицы: стрелка одна, и она же читается. */
const levelArrow = (row: StubNode): StubNode =>
  one(row, "io-depthcell").children[0] as StubNode;

/** Дочерний Field ссылки в конфиге — тот, что делает вложенность настоящей. */
const linkSubField = (cfg: Any): Any =>
  (cfg.pkm.fields.links.fields as Any[]).find(f => f.id === "project_sub") || null;

{
  const v = makeLinkView();
  const titles = one(v.host, "io-vals__head").children
    .map(c => String(all(c, "io-vals__coltext")[0]?.textContent || "").trim());
  assert.deepEqual(titles, ["", "Level", "Value", "Prefix", "Show", ""],
    "у ссылки те же колонки, что у тега, за вычетом цвета и образца");
  const names = all(v.host, "io-item__name").map(n => String(n.textContent || "").trim());
  assert.ok(names.includes("Child Field"),
    "и ряд Child Field у ссылки есть: дочерний Field у неё теперь настоящий");
  assert.equal(all(v.host, "io-select").filter(sel =>
    String(sel.getAttribute("aria-label") || "").startsWith("Parent of ")).length, 0,
    "колонки Parent больше нет: движок привязку к значению другого Field не читает");
  ok("ссылка: колонка Level на месте, колонки Parent нет");
}
{
  /*
   * Тот самый дефект: стрелка уровня у ссылки удаляла строку. Причина была в
   * записи — ветка `wikilink` проходила только верхний уровень дерева.
   */
  const v = makeLinkView();
  const rows = all(v.host, "io-vals__row");
  assert.equal(rows.length, 2, "у ссылки два значения");
  assert.equal(levelArrow(rows[0] as StubNode).disabled, true,
    "у первого значения родителя нет, и стрелка выключена — как у тега");
  levelArrow(rows[1] as StubNode).click();

  const after = all(v.host, "io-vals__row");
  assert.equal(after.length, 2, "значение не исчезло: строк по-прежнему две");
  assert.ok((after[1] as StubNode).classList.contains("io-vals__row--child"),
    "вторая строка стала дочерней");
  assert.equal(String(one(after[1] as StubNode, "io-valcell").children[0]?.value || ""),
    "[[ProjectX]]", "и это то же значение, что было");
  ok("ссылка: стрелка уровня делает значение дочерним, а не удаляет его");
}
{
  const v = makeLinkView();
  levelArrow(all(v.host, "io-vals__row")[1] as StubNode).click();
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:deep:indent:project", "pkm:behavior:order:deep:indent:project:prefix"],
    "запись та же, что и у тега, — та же причина от той же модели; `:prefix` — карта чекбоксов для движка (В-248)");

  const parent = (v.cfg.pkm.fields.links.fields as Any[]).find(f => f.id === "project");
  assert.deepEqual((parent.values as Any[]).map(x => x.token), ["ClientA"],
    "наверху осталось одно значение");
  assert.deepEqual((parent.values as Any[])[0].subtags, ["ProjectX"],
    "и оно знает своё дочернее: `subtags` — то же, что пишет тег");

  const sub = linkSubField(v.cfg);
  assert.ok(sub, "дочерний Field ссылки заведён");
  assert.equal(sub.dependsOn, "project", "он зависит от родителя — иначе рантайм его не покажет");
  assert.equal(String(sub.source || ""), "wikilinks:project_sub",
    "и он ссылка, а не тег: без source его значение писалось бы решёткой");
  assert.deepEqual((sub.values as Any[]).map(x => x.token), ["ProjectX"], "значение переехало в него");
  assert.deepEqual((sub.values as Any[])[0].allowedParentValues, ["ClientA"],
    "и знает, под каким родителем показываться: это и читает рантайм");
  ok("ссылка: дочернее значение уезжает в дочерний Field той же формы, что у тега");
}
{
  const v = makeLinkView();
  levelArrow(all(v.host, "io-vals__row")[1] as StubNode).click();
  const back = all(v.host, "io-vals__row")[1] as StubNode;
  assert.equal(String(levelArrow(back).textContent || "").trim(), "←",
    "у дочернего значения стрелка ведёт обратно");
  levelArrow(back).click();
  const rows = all(v.host, "io-vals__row");
  assert.equal(rows.length, 2, "значение вернулось наверх, а не пропало");
  assert.ok(!(rows[1] as StubNode).classList.contains("io-vals__row--child"),
    "и дочерним больше не считается");
  const sub = linkSubField(v.cfg);
  assert.deepEqual(sub ? (sub.values as Any[]) : [], [],
    "дочерний Field остался пустым: значений у него больше нет");
  ok("ссылка: значение возвращается на верхний уровень");
}
{
  /* Метаданные значения переезжают вместе с ним: чекбокс Prefix у дочернего
     значения ссылки остаётся тем же, что был наверху. */
  const v = makeLinkView();
  const prefix = (all(v.host, "io-vals__row")[1] as StubNode).children
    .find(c => String(c.getAttribute("aria-label") || "").startsWith("Prefix for")) as StubNode;
  prefix.value = "[x]";
  prefix.dispatch("change");
  levelArrow(all(v.host, "io-vals__row")[1] as StubNode).click();
  const sub = linkSubField(v.cfg);
  assert.equal(String((sub.values as Any[])[0].checkboxToken || ""), "[x]",
    "чекбокс дочернего значения ссылки не потерялся при переезде");
  assert.equal(String((sub.values as Any[])[0].prefixMode || ""), "checkbox",
    "и режим Prefix вместе с ним");
  ok("ссылка: метаданные значения переезжают вместе со значением");
}

/* ======================================================================
 * Пятый круг замечаний, 2026-08-27: вид таблицы Values у Field типа `tag`.
 * ====================================================================== */

{
  /*
   * Удаление значения стояло вплотную к правой рамке таблицы. Отодвинуто
   * двумя слагаемыми: отступ ячейки от края колонки и поле самой строки.
   * Проверяется числами по той же причине, что и всё остальное здесь:
   * заглушка DOM ничего не раскладывает, а складывать умеет.
   */
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  const toolsRule = /\.io-valtools \{([^}]*)\}/.exec(css);
  const toolsPad = Number((/padding-right:\s*(\d+)px/.exec(String(toolsRule?.[1])) || [])[1]);
  const rowPad = Number((/\.io-vals__head,\s*\.io-vals__row \{[^}]*padding:\s*\d+px\s+(\d+)px/
    .exec(css) || [])[1]);
  assert.ok(Number.isFinite(toolsPad) && Number.isFinite(rowPad),
    "отступ ячейки и поле строки объявлены числами");
  assert.ok(toolsPad + rowPad >= 12,
    "удаление значения отодвинуто от рамки таблицы: " + (toolsPad + rowPad) + "px");
  ok("пятый круг: значок удаления значения не жмётся к рамке таблицы");
}

{
  /*
   * Пузырь в колонке `Preview` срезался правым краем ячейки: у длинного
   * значения (`#89779` на снимке заказчика) видно ровно половину пузыря.
   * Теперь укорачивается надпись ВНУТРИ пузыря, а сам он остаётся целым.
   */
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  const rule = /\.io-vals__prev \.io-bubble \{([^}]*)\}/.exec(css);
  assert.ok(rule, "у пузыря в колонке Preview есть своё правило");
  const body = String(rule?.[1] || "");
  assert.ok(/text-overflow:\s*ellipsis/.test(body),
    "надпись в пузыре укорачивается многоточием, а не режется краем ячейки");
  assert.ok(/min-width:\s*0/.test(body) && /flex:\s*0\s+1\s+auto/.test(body),
    "пузырь умеет сжаться внутри ячейки: иначе он вытолкнет значок предупреждения");
  /* И то же правило не должно распространиться на живые предпросмотры: там
     пузырь и есть предмет разговора, и обрезать его нечем. */
  assert.ok(!/^\.io-bubble \{[^}]*text-overflow/m.test(css),
    "общее правило пузыря без обрезки: в предпросмотрах он показывается целиком");
  ok("пятый круг: пузырь Preview укорачивает надпись, а не режется краем ячейки");
}

{
  /*
   * Таблица обязана помещаться в узкую панель целиком. Она прокручивается
   * внутри себя, поэтому всё, что не влезло, человек видит только прокруткой
   * вправо — и за краем оказалась кнопка удаления значения (замечание
   * заказчика, шестой круг).
   *
   * Порог взят из ширины, которая у таблицы есть на деле: панель минус
   * колонка списка Fields (188px), поля правой колонки (16 + 16) и рамки.
   *
   * Поднят с 625 до 633 (2026-08-28). Шестой круг сжал таблицу до 400, и на
   * 400 перестала читаться шапка: `LE...`, `TE...`. Часть точек нашлась
   * перебалансировкой, но не все: занять у `Preview` не вышло — пузырь
   * сразу вернул дефект пятого круга и резал `#todo` до `#t...`. Уложить в
   * 400 и читаемую шапку, и читаемый пузырь нечем, поэтому таблице отдано
   * 408, а панели 631. Кнопка удаления при этом остаётся в виду — ради неё
   * порог и заводился.
   */
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  const declared = Number((/\.io-vals__inner \{ min-width: (\d+)px/.exec(css) || [])[1]);
  /* Ширина колонки списка живёт в дорожках сетки с 2026-09-08 (В-92). */
  const listCol = Number((/grid-template-columns:\s*(\d+)px minmax/.exec(css) || [])[1]);
  const detailPad = Number((/\.io-fields__detail \{ padding: \d+px (\d+)px/.exec(css) || [])[1]);
  assert.ok(Number.isFinite(declared) && Number.isFinite(listCol) && Number.isFinite(detailPad),
    "ширина таблицы, колонки списка и поля правой колонки объявлены числами");
  const needsPane = declared + listCol + detailPad * 2 + 3;
  /* Поднят с 633 до 665 (цикл 89): колонка `Side` по его пункту — 28px и
     зазор. Цена названа ему вопросом: в панели уже 665px таблица снова
     прокручивается вбок. */
  assert.ok(needsPane <= 665,
    "таблица Values требует панель шириной " + needsPane + "px — это уже прокрутка вправо");
  ok("шестой круг 2: таблица Values помещается в узкую панель, " + needsPane + "px");
}

/* ======================================================================
 * Предусловие Field (10.13.4) — новая настройка, шестой круг.
 * ====================================================================== */

/** Строка правой колонки по её подписи. */
function rowNamed(host: StubNode, name: string): StubNode | null {
  return all(host, "io-item").find(r =>
    all(r, "io-item__name").some(n => String(n.textContent || "").trim() === name)) || null;
}

/** Выпадающий список по подписи для программы чтения с экрана. */
function selectLabelled(host: StubNode, label: string): StubNode | null {
  return all(host, "io-select").find(s =>
    String(s.getAttribute("aria-label") || "") === label) || null;
}

function pickIn(host: StubNode, label: string, value: string): void {
  const node = selectLabelled(host, label);
  assert.ok(node, "не нашёлся список «" + label + "»");
  (node as StubNode).value = value;
  (node as StubNode).dispatch("change");
}

/**
 * Панель с тремя Fields в двух пулах определений: тег `status` в `leftMode`,
 * ссылка `project` и элемент `due` в `rightMode`. Предусловие живёт внутри
 * пула, и без соседа его не на ком показать.
 */
function makePrereqView(): {
  host: () => StubNode;
  writes: Write[];
  notices: string[];
  cfg: Any;
  model: ReturnType<typeof createFieldsModel>;
  select: (label: string) => void;
} {
  const cfg = makeConfig();
  cfg.pkm.fields.order.right.unshift("project");
  cfg.pkm.fields.order.labels.project = "Project";
  cfg.pkm.fields.order.strictNames.project = "project";
  cfg.pkm.fields.order.types.project = "wikilink";
  cfg.pkm.fields.order.active.project = "yes";
  cfg.pkm.fields.order.freeRoam.project = "off";
  cfg.pkm.fields.order.enabled.project = true;
  cfg.pkm.fields.links.fields.unshift({
    id: "project", orderKey: "project", source: "wikilinks:project",
    values: [{ token: "ClientA", active: true }],
  });
  const writes: Write[] = [];
  const notices: string[] = [];
  const merge = (dst: Any, src: Any): void => {
    for (const key of Object.keys(src || {})) {
      const v = src[key];
      if (v && typeof v === "object" && !Array.isArray(v)) {
        if (!dst[key] || typeof dst[key] !== "object") dst[key] = {};
        merge(dst[key], v);
      } else dst[key] = v;
    }
  };
  const plugin = {
    getConfig: () => cfg,
    setConfigPatch(patch: Any, reason: string) {
      writes.push({ reason: String(reason || ""), patch });
      merge(cfg, patch);
    },
  };
  const model = createFieldsModel({
    plugin: plugin as never, normalizePkmOrder, pkmOrderFields: [], cfg,
    deepState: deepState as never,
  });
  const state: FieldsViewState = { selected: "project" };
  let host = makeNode("div");
  let cleanup: (() => void) | null = null;
  const draw = (): void => {
    if (cleanup) cleanup();
    host = makeNode("div");
    cleanup = renderFieldsEditor(host as unknown as El, {
      model,
      ctx: { get: () => 100, set: async () => {}, run: async () => {}, watch: () => () => {} } as never,
      state, enabled: true, showTips: false, redraw: draw,
      notice: (t: string) => { notices.push(t); },
      askNewField: done => done(null),
      confirmDeleteField: (_name, done) => done(true),
    });
  };
  draw();
  return {
    host: () => host,
    writes, notices, cfg, model,
    select: (label: string) => {
      const row = rowsOf(host).find(r => nameIn(r) === label) as StubNode;
      assert.ok(row, "в списке нет Field " + label);
      one(row, "io-fields__pick").click();
    },
  };
}

const PREREQ = "Prerequisite Field";
const PREREQ_WHICH = "Choose prerequisite Field";
const PREREQ_VALUE = "Prerequisite Value";

{
  const v = makePrereqView();
  v.select("Status");
  /* С 2026-09-25 тег ждёт кого угодно (его замечание к тесту 3 цикла 93):
     у `status` есть ссылка и элемент, и строка есть. */
  assert.ok(rowNamed(v.host(), PREREQ), "у тега есть кого ждать — строка предусловия есть");
  v.select("Project");
  assert.ok(rowNamed(v.host(), PREREQ), "у ссылки сосед по списку есть, и строка появилась");
  assert.equal(rowNamed(v.host(), PREREQ_WHICH), null,
    "пока предусловия нет, второй строки тоже нет");
  assert.equal(rowNamed(v.host(), PREREQ_VALUE), null, "и третьей");
  ok("Н20: строка предусловия есть там, где есть кого ждать, и только она одна");
}

{
  const v = makePrereqView();
  pickIn(v.host(), PREREQ + " for project", "yes");
  assert.deepEqual(v.writes, [], "один только Yes ничего не пишет: Field ещё не выбран");
  const which = selectLabelled(v.host(), PREREQ_WHICH + " for project") as StubNode;
  assert.ok(which, "после Yes появилась строка выбора Field");
  assert.deepEqual(which.children.map(c => String(c.textContent || "").trim()),
    ["Not chosen", "status", "due"],
    "ссылка ждёт кого угодно, в том числе тег: ровно случай заказчика");
  assert.equal(rowNamed(v.host(), PREREQ_VALUE), null,
    "значение спрашивать не у кого, пока Field не выбран");
  ok("Н20: Yes открывает выбор Field и сам ничего не пишет");
}

{
  const v = makePrereqView();
  pickIn(v.host(), PREREQ + " for project", "yes");
  pickIn(v.host(), PREREQ_WHICH + " for project", "due");
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:prerequisite:project"],
    "выбор Field пишется одной записью со своей причиной");
  const field = (v.writes[0]?.patch.pkm.fields.links.fields as Any[])
    .find(f => f.id === "project");
  assert.equal(field.dependsOn, "due",
    "в конфиг ушёл `dependsOn` — тот самый ключ, по которому рантайм выключает Field");
  assert.equal(field.enabledForParentValues, undefined,
    "значение не выбрано, и списка значений в конфиге нет: годится любое");
  const value = selectLabelled(v.host(), PREREQ_VALUE + " for project") as StubNode;
  assert.ok(value, "после выбора Field появилась строка значения");
  assert.deepEqual(value.children.map(c => String(c.textContent || "").trim()), ["Any Value"],
    "у Field типа Emoji своих значений нет, и предлагается только Any Value");
  ok("Н20: предусловие пишется ключом dependsOn, значение необязательно");
}

{
  const v = makePrereqView();
  v.select("Due");
  pickIn(v.host(), PREREQ + " for due", "yes");
  pickIn(v.host(), PREREQ_WHICH + " for due", "project");
  const value = selectLabelled(v.host(), PREREQ_VALUE + " for due") as StubNode;
  assert.deepEqual(value.children.map(c => String(c.textContent || "").trim()),
    ["Any Value", "ClientA"], "предлагаются значения выбранного Field");
  pickIn(v.host(), PREREQ_VALUE + " for due", "ClientA");
  const last = v.writes[v.writes.length - 1] as Write;
  const field = (last.patch.pkm.fields.links.fields as Any[]).find(f => f.id === "due");
  assert.deepEqual(field.enabledForParentValues, ["ClientA"],
    "выбранное значение ушло в `enabledForParentValues` — его читает isFieldEnabled");
  assert.equal(field.dependsOn, "project", "и `dependsOn` остался на месте");
  ok("Н20: выбранное значение сужает предусловие до одного Value");
}

{
  const v = makePrereqView();
  v.select("Due");
  pickIn(v.host(), PREREQ + " for due", "yes");
  pickIn(v.host(), PREREQ_WHICH + " for due", "project");
  pickIn(v.host(), PREREQ_VALUE + " for due", "ClientA");
  v.writes.length = 0;
  pickIn(v.host(), PREREQ + " for due", "no");
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:prerequisite:due"],
    "No снимает предусловие одной записью");
  const field = (v.writes[0]?.patch.pkm.fields.links.fields as Any[])
    .find(f => f.id === "due");
  assert.equal(field.dependsOn, undefined, "`dependsOn` снят");
  assert.equal(field.enabledForParentValues, undefined,
    "и список значений снят вместе с ним: без `dependsOn` рантайм его не читает вовсе");
  ok("Н20: No снимает оба ключа разом");
}

{
  /*
   * Петля. `clearDependentSelections` в `status_line_runtime_unified.js`
   * обходит зависимые Fields рекурсивно и без списка пройденных, поэтому
   * кольцо из двух Fields повесило бы Obsidian. Замкнуть его нельзя.
   */
  const v = makePrereqView();
  v.select("Due");
  pickIn(v.host(), PREREQ + " for due", "yes");
  pickIn(v.host(), PREREQ_WHICH + " for due", "project");
  v.select("Project");
  pickIn(v.host(), PREREQ + " for project", "yes");
  const which = selectLabelled(v.host(), PREREQ_WHICH + " for project") as StubNode;
  assert.ok(which, "строка выбора Field на месте");
  const offered = which.children.map(c => String(c.textContent || "").trim());
  assert.ok(!offered.includes("due"),
    "Field, который уже ждёт этого, в список не попал: кольцо замкнуть нечем");
  assert.ok(offered.includes("status"), "а остальные кандидаты на месте");
  const res = v.model.setPrerequisite("project", "due", "");
  assert.equal(res.ok, false, "и модель откажет, даже если её позвать мимо вёрстки");
  assert.ok(String(res.error || "").includes("cannot wait for itself"),
    "отказ объясняет, почему: " + String(res.error || ""));
  ok("Н20: кольцо предусловий не замкнуть ни из панели, ни из модели");
}

{
  /*
   * Обратная сторона открыта его замечанием к тесту 3 цикла 93 (2026-09-25):
   * «я хочу, чтобы я мог в качестве Prerequisite выбрать любой тип field».
   * До того тег ждал только тега (Н24).
   */
  const v = makePrereqView();
  v.select("Status");
  pickIn(v.host(), PREREQ + " for status", "yes");
  const which = selectLabelled(v.host(), PREREQ_WHICH + " for status") as StubNode;
  assert.deepEqual(which.children.map(c => String(c.textContent || "").trim()),
    ["Not chosen", "project", "due"], "тег ждёт и ссылку, и элемент");
  const res = v.model.setPrerequisite("status", "project", "");
  assert.equal(res.ok, true, "модель даёт тегу ждать ссылку: " + String(res.error || ""));
  ok("Н24: тег ждёт кого угодно — граница открыта в обе стороны");
}

{
  /* Дочернему Field предусловия не бывает: `dependsOn` у него уже занят
     родителем, и вторым тем же ключом распорядиться нечем. */
  const v = makePrereqView();
  const sub = rowsOf(v.host()).find(r => nameIn(r) === "Status sub");
  if (sub) {
    one(sub, "io-fields__pick").click();
    assert.equal(rowNamed(v.host(), PREREQ), null, "у дочернего Field строки предусловия нет");
  }
  ok("Н20: у дочернего Field предусловия нет");
}

{
  /*
   * Удаление Field уносит с собой чужие предусловия на него. Иначе
   * `reconcileModeDependencies` в `pkm_rules_runtime_helpers.js`, не найдя
   * `dependsOn`, выключит зависимый Field целиком — человек удалил один
   * Field, а замолчал другой, и в панели он показан включённым.
   */
  const v = makePrereqView();
  v.select("Due");
  pickIn(v.host(), PREREQ + " for due", "yes");
  pickIn(v.host(), PREREQ_WHICH + " for due", "project");
  v.select("Project");
  v.writes.length = 0;
  one(v.host(), "io-danger").click();
  const patch = v.writes.find(w => w.reason.startsWith("pkm:behavior:delete-field:")) as Write;
  assert.ok(patch, "удаление Field дошло до конфига");
  const due = (patch.patch.pkm.fields.links.fields as Any[]).find(f => f.id === "due");
  assert.ok(due, "Field due на месте");
  assert.equal(due.dependsOn, undefined,
    "а предусловие на удалённый Field снято: иначе рантайм выключил бы due молча");
  ok("Н20: удаление Field снимает чужие предусловия на него");
}

/** Узел по началу его подписи: в этом наборе такого помощника ещё не было. */
function byLabel(node: StubNode, prefix: string): StubNode | undefined {
  const out: StubNode[] = [];
  const walk = (n: StubNode): void => {
    if (String(n.getAttribute("aria-label") || "").startsWith(prefix)) out.push(n);
    n.children.forEach(walk);
  };
  walk(node);
  return out[0];
}

/* ---- 1.4.1.2.2: карандаш у имени Field ---------------------------------- */

{
  /*
   * Системное имя задавалось один раз и дальше не менялось: оно стоит в
   * заметках человека и в идентификаторах команд Field. Заказчик решил
   * 2026-08-31, что менять его можно — но панель обязана назвать цену.
   *
   * Проверяется и место: карандаш слева от корзины, в той же строке, что имя.
   */
  const v = makeView();
  const title = one(v.host, "io-fields__title");
  const labels = title.children
    .map(c => String(c.getAttribute("aria-label") || ""))
    .filter(Boolean);
  const pencilAt = labels.findIndex(l => l.startsWith("Rename the Field"));
  const trashAt = labels.findIndex(l => l.startsWith("Delete the Field"));
  assert.ok(pencilAt >= 0, "карандаша в шапке правой колонки нет: " + labels.join(" | "));
  assert.ok(trashAt >= 0, "корзина на месте");
  assert.ok(pencilAt < trashAt,
    "карандаш обязан стоять слева от корзины: " + labels.join(" | "));
  ok("1.4.1.2.2: карандаш стоит в шапке слева от корзины");
}

{
  /* Закрытое окно ничего не меняет: отказ — это отказ, а не пустое имя. */
  const v = makeView();
  const before = JSON.stringify(v.model.listFields().map(r => r.strictName));
  v.renameTo(null);
  (byLabel(v.host, "Rename the Field status") as StubNode).click();
  assert.deepEqual(v.asksRename, ["status"], "окно спросило про тот Field, что выбран");
  assert.equal(JSON.stringify(v.model.listFields().map(r => r.strictName)), before,
    "закрытое окно не переименовало ничего");
  ok("отказ в окне переименования ничего не пишет");
}

{
  /* Согласие пишет новое имя настоящей записью модели. */
  const v = makeView();
  v.renameTo("status_v2");
  (byLabel(v.host, "Rename the Field status") as StubNode).click();

  const names = v.model.listFields().map(r => r.strictName);
  assert.ok(names.includes("status_v2"),
    "новое имя не доехало до конфига: " + names.join(", "));
  assert.ok(!names.includes("status"), "старое имя не осталось рядом с новым");
  assert.ok(v.writes.some(w => w.reason.startsWith("pkm:behavior:order:strict:")),
    "запись названа причиной переименования: " + v.writes.map(w => w.reason).join(", "));
  ok("переименование доходит до конфига настоящей записью модели");
}

{
  /*
   * Негодное имя не пишется, и человек узнаёт почему: сообщение приходит из
   * модели, а не выдумывается вёрсткой.
   */
  const v = makeView();
  v.renameTo("Status Two!");
  (byLabel(v.host, "Rename the Field status") as StubNode).click();
  /*
   * `setStrictName` асинхронна: после записи она переименовывает Field и в
   * заметке конфига. Сообщение об отказе приходит из того же обещания, и
   * проверять его сразу после нажатия рано.
   */
  await new Promise(r => setTimeout(r, 0));
  assert.ok(v.notices.length, "об отказе не сказали вслух");
  assert.ok(v.model.listFields().some(r => r.strictName === "status"),
    "имя осталось прежним");
  ok("негодное имя отклонено с объяснением");
}

{
  /*
   * Цена названа в самом окне, а не в подсказке рядом: заказчик согласился на
   * переименование именно с предупреждением. Проверяется текст окна из
   * `fields_editor.ts` — вёрстка окна живёт на платформе, и на заглушке DOM
   * его не открыть.
   */
  const src = fs.readFileSync(path.join(root, "src", "ui", "settings", "custom",
    "fields_editor.ts"), "utf8");
  const from = src.indexOf("function askRenameModal");
  assert.ok(from > 0, "окна переименования нет вовсе");
  const body = src.slice(from, src.indexOf("/* ---- блок", from));
  /*
   * **Утверждение переехало за предметом** (У-94). Слова стояли в этом файле
   * литералами; 2026-09-08 они уехали в каталог (долг A46) — человек их
   * переводил, а на экране ничего не менялось. Поэтому вопрос теперь задаётся
   * в двух половинах, и обе нужны:
   *
   *   1. слова про цену есть в каталоге — иначе окно объясняет не то;
   *   2. окно и правда спрашивает их по имени — иначе слова лежат мёртвыми.
   *
   * Читать одну половину значило бы держать зелёное утверждение о пустоте:
   * имя `RENAME_WARNING_NOTES` останется верным и тогда, когда за ним будет
   * написано что угодно (У-56).
   */
  const words = BLOCK_TEXTS["field-editor"] as Readonly<Record<string, string>>;
  assert.ok(/keep the old tag/.test(String(words["RENAME_WARNING_NOTES"] || "")),
    "каталог не говорит, что в заметках останется старый тег");
  assert.ok(/hotkey/.test(String(words["RENAME_WARNING_HOTKEY"] || ""))
    && /comes loose/.test(String(words["RENAME_WARNING_HOTKEY"] || "")),
    "каталог не говорит, что хоткей отвяжется");
  for (const name of ["RENAME_WARNING", "RENAME_WARNING_NOTES", "RENAME_WARNING_HOTKEY"]) {
    assert.ok(body.includes('say("' + name + '")'),
      "окно переименования не спрашивает у каталога строку " + name);
  }
  ok("окно переименования называет обе цены, а не спрашивает «уверены?»");
}

/* ---- образец заливки: цвет темы, а не белый (C31, C39) ----------------- */

/*
 * У поля выбора цвета нет состояния «не задано» — оно всегда показывает
 * какой-то цвет. Стоял белый, а пузырь тема красит акцентом, и белый образец
 * рядом с фиолетовым пузырём читался как расхождение. Заказчик так его и
 * прочёл: «по умолчанию fill hex=#FFFFFF, однако сама заливка tag bubble по
 * умолчанию фиолетовая» (C31, и C39 ссылается на него).
 *
 * Тему читает `getComputedStyle`; заглушка DOM отдаёт пустое, и тогда белый
 * остаётся последним запасным — гадать о цвете темы панель не должна.
 */
{
  const textInputOf = (onAccent: string): { own: string; unset: string } => {
    const view = (globalThis as unknown as { window: Any }).window;
    const real = view.getComputedStyle;
    view.getComputedStyle = () => ({
      getPropertyValue: (name: string) => (name === "--text-on-accent" ? onAccent : ""),
    });
    try {
      const v = makeView();
      /*
       * Вторая строка — дочернее значение `#early`: заливка у него задана, а
       * цвет текста нет. То есть в одной строке видны оба случая разом, и
       * заданный цвет обязан остаться собой.
       */
      const inputs = all(all(v.host, "io-vals__row")[1] as StubNode, "io-colin");
      assert.equal(inputs.length, 3, "в строке три поля цвета: заливка, текст и рамка");
      return {
        own: String((inputs[0] as StubNode).value || ""),
        unset: String((inputs[1] as StubNode).value || ""),
      };
    } finally {
      view.getComputedStyle = real;
    }
  };

  const painted = textInputOf("rgb(124, 58, 237)");
  assert.equal(painted.unset, "#7c3aed",
    "незаданный цвет показан цветом темы, приведённым к #rrggbb: " + painted.unset);
  assert.equal(painted.own, "#ffff00",
    "заданный цвет остался собой: " + painted.own);
  assert.equal(textInputOf("#3b82c4").unset, "#3b82c4",
    "тема отдала цвет решёткой — образец берёт его как есть");
  assert.equal(textInputOf("").unset, "#ffffff",
    "тему прочитать нечем — остаётся белый: гадать панель не должна");
  ok("C31: образец цвета Value показывает цвет темы, пока своего нет");
}


/* ---- З-33: команды выбранного Field и их хоткеи ------------------------ */
{
  /*
   * Его заказ: «в `io-fields-detail` внизу — субхедер с командами этого Field
   * и их хоткеями, как в справочнике команд; список обновляется сразу».
   *
   * Список приходит от плагина, и в нём нарочно лежат **чужие** команды:
   * отбор проверяется тем, что он кого-то отбросил. Без них «показали всё»
   * и «показали своё» выглядели бы одинаково (У-147).
   */
  const commands = [
    { id: "status-next", name: "Tags & PKM: Status next", group: "status" },
    { id: "status-previous", name: "Tags & PKM: Status previous", group: "status" },
    { id: "status-sub-next", name: "Tags & PKM: Status-sub next", group: "status" },
    { id: "due-next", name: "Tags & PKM: Due next", group: "due" },
    { id: "move-line-up", name: "Navigation: Move up" },
  ];
  const v = makeView({
    commands,
    hotkeys: { "inline-overhaul:status-next": [{ modifiers: ["Alt"], key: "W" }] },
  });
  const status = rowsOf(v.host).find(r => nameIn(r) === "Status") as StubNode;
  one(status, "io-fields__pick").click();

  const subs = all(v.host, "io-sub").map(subTitle);
  assert.ok(subs.includes("Commands"),
    "раздела `Commands` в правой колонке нет: " + subs.join(" | "));
  assert.equal(subs[subs.length - 1], "Commands",
    "раздел команд обязан стоять последним, как в прототипе: " + subs.join(" | "));

  const card = one(v.host, "io-cmd--field");
  const names = all(card, "io-cmd__name").map(n => String(n.textContent || "").trim());
  assert.deepEqual(names,
    ["Tags & PKM: Status next", "Tags & PKM: Status previous", "Tags & PKM: Status-sub next"],
    "в разделе не те команды: " + names.join(" | "));

  /* Колонка хоткея: назначенный показан, ненайденный — словом. */
  const keys = all(card, "io-hk").map(n => String(n.textContent || "").trim());
  assert.equal(keys.length, 3, "кнопок хоткея столько же, сколько команд: " + keys.length);
  assert.equal(keys[0], "Alt + W", "назначенный хоткей не доехал до колонки: " + keys[0]);
  assert.equal(keys[1], "not set", "у команды без хоткея должно стоять слово: " + keys[1]);
  assert.ok(all(card, "io-hk").slice(1).every(n => n.classList.contains("io-hk--none")),
    "пустая ячейка обязана отличаться классом, а не только словом");

  /* Нажатие ведёт на экран хоткеев Obsidian, и ведёт **по имени** команды. */
  (all(card, "io-hk")[0] as StubNode).click();
  assert.deepEqual(v.opened, ["Tags & PKM: Status next"],
    "кнопка открыла экран хоткеев не на той команде: " + v.opened.join(" | "));

  ok("З-33: раздел `Commands` показывает команды этого Field с их хоткеями");
}

{
  /*
   * Отрицательный контроль к отбору: у Field, чьих команд в реестре нет,
   * раздел обязан сказать это словом, а не показать чужие. Без него
   * «показали своё» было бы правдой и у пустого фильтра.
   */
  const v = makeView({ commands: [{ id: "due-next", name: "Tags & PKM: Due next", group: "due" }] });
  const status = rowsOf(v.host).find(r => nameIn(r) === "Status") as StubNode;
  one(status, "io-fields__pick").click();
  const card = one(v.host, "io-cmd--field");
  assert.equal(all(card, "io-cmd__name").length, 0,
    "в разделе оказались команды чужого Field");
  assert.ok(all(card, "io-fields__hint").length === 1,
    "пустой раздел обязан сказать, что команд нет");
  ok("З-33: команды чужого Field в раздел не попадают");
}

{
  /*
   * Платформы нет — раздела нет вовсе. Пустая таблица обещала бы, что команд у
   * Field не бывает (З8), а дело в том, что спрашивать их не у кого.
   */
  const v = makeView();
  const status = rowsOf(v.host).find(r => nameIn(r) === "Status") as StubNode;
  one(status, "io-fields__pick").click();
  assert.equal(all(v.host, "io-cmd--field").length, 0,
    "раздел команд нарисован без плагина — показывать ему нечего");
  assert.ok(!all(v.host, "io-sub").map(subTitle).includes("Commands"),
    "подпись раздела осталась без своего содержимого");
  ok("З-33: без плагина раздела команд нет, а не пустая таблица");
}

/* ---- З-34: разделы правой колонки сворачиваются ----------------------- */
{
  /*
   * Его заказ: «субхедеры `io-fields-detail` сворачиваются треугольником, как
   * заголовки настроек».
   *
   * Спрашивается **тело раздела**, а не знак: знак можно нарисовать и не
   * подключить, и проверка на один его вид была бы зелёной у неработающей
   * кнопки (У-43).
   */
  const v = makeView();
  const status = rowsOf(v.host).find(r => nameIn(r) === "Status") as StubNode;
  one(status, "io-fields__pick").click();

  const heads = all(v.host, "io-sub");
  assert.ok(heads.length >= 3, "разделов меньше трёх — сворачивать нечего: " + heads.length);
  for (const head of heads) {
    assert.equal(all(head, "io-fold").length, 1,
      "у раздела «" + subTitle(head) + "» нет знака сворачивания");
  }

  const behavior = heads.find(h => subTitle(h) === "Behavior") as StubNode;
  const mark = one(behavior, "io-fold");
  const bodies = all(v.host, "io-fields__sec");
  assert.ok(bodies.length >= 3, "тел разделов меньше трёх: " + bodies.length);
  assert.equal(bodies.filter(b => b.classList.contains("io-subshut")).length, 0,
    "развёрнутым разделам нечего прятать, а класс уже стоит");

  mark.click();
  const shut = all(v.host, "io-fields__sec").filter(b => b.classList.contains("io-subshut"));
  assert.equal(shut.length, 1, "нажатие свернуло не один раздел, а " + shut.length);
  assert.equal(String(mark.textContent || ""), "\u25B8",
    "знак не сменился на свёрнутый: " + String(mark.textContent || ""));
  assert.equal(mark.attrs["aria-expanded"], "false",
    "свёрнутый раздел обязан сказать об этом вслух");

  /* Состояние переживает перерисовку: иначе первое же изменение развернуло бы. */
  v.draw();
  const again = all(v.host, "io-sub").find(h => subTitle(h) === "Behavior") as StubNode;
  assert.equal(String(one(again, "io-fold").textContent || ""), "\u25B8",
    "после перерисовки раздел развернулся сам");

  one(again, "io-fold").click();
  assert.equal(all(v.host, "io-fields__sec").filter(b => b.classList.contains("io-subshut")).length, 0,
    "повторное нажатие не развернуло раздел");
  ok("З-34: разделы правой колонки сворачиваются знаком и помнят своё положение");
}

/*
 * Настоящее окно `Add a Field`, а не подставленный ответ: «?» у имени и типа —
 * его ответ 2026-09-23 «да, тоже» (как в окне Binder). Подделан только класс
 * окна Obsidian: он даёт `contentEl` и зовёт `onOpen` на `open()`.
 */
{
  const opened: StubNode[] = [];
  class FakeModal {
    contentEl = makeNode("div") as unknown as El;
    onOpen?(): void;
    onClose?(): void;
    open(): void { opened.push(this.contentEl as unknown as StubNode); if (this.onOpen) this.onOpen(); }
    close(): void { if (this.onClose) this.onClose(); }
  }
  const walk = (n: StubNode, cls: string, out: StubNode[] = []): StubNode[] => {
    if (n.classList.contains(cls)) out.push(n);
    n.children.forEach(c => walk(c, cls, out));
    return out;
  };
  const say = sayIn("field-editor", {});
  /* Настройки для предпросмотра: разделители его, остальное — числа по умолчанию. */
  const ctx = { get: (p: string) => (/separator/.test(p) ? "::" : 100), set: async () => {}, run: async () => {}, watch: () => () => {} } as never;
  const opts = (showTips: boolean) => ({ showTips, showIds: false, ctx, blocks: [{ id: "b1", name: "Inbox" }], checkName: (n: string) => (n === "status" ? "taken" : "") });
  let answer: Any = "не звали";
  askNewFieldModal(FakeModal as never, {}, a => { answer = a; }, say, opts(true));
  const form = opened[0]!;
  /* Tag по умолчанию: «?» у имени, Block, Values и свойства YAML (Values — его замечание к тесту 3 цикла 99). */
  assert.equal(walk(form, "io-help").length, 4, "у имени, Block, Values и свойства YAML нового Field обязаны стоять «?»");
  askNewFieldModal(FakeModal as never, {}, () => {}, say, opts(false));
  assert.equal(walk(opened[1]!, "io-help").length, 0, "`Show tips` выключен, а «?» стоят");

  const cards = walk(form, "io-nf__type");
  assert.equal(cards.length, 4, "типов не четыре (Command — постановка command-field.md, 4.2)");
  assert.ok(cards[0]!.classList.contains("io-nf__type--on"), "Tag не выбран по умолчанию");
  const input = (aria: string): StubNode => {
    const n = walk(form, "io-text").find(x => x.getAttribute("aria-label") === aria);
    assert.ok(n, "нет поля " + aria);
    return n as StubNode;
  };
  const addBtn = walk(form, "io-btn--cta")[0] as StubNode;
  assert.equal(addBtn.disabled, true, "без имени `Add Field` нажимается");
  const name = input("Name of the new Field");
  /* Его замечания к тесту 3 цикла 99: имя обязательно — красная рамка; пустой
     предпросмотр говорит `Field name` и `Value`, а не пример имени. */
  assert.ok(name.classList.contains("io-text--needed"), "пустое имя без красной рамки");
  assert.equal(String((name as unknown as { placeholder?: string }).placeholder ?? name.getAttribute("placeholder")), "Field name", "заглушка имени — не `Field name`");
  const emptyText = (n: StubNode): string => n.children.map(c => String(c.textContent || "") + emptyText(c)).join("");
  const [wheel0, line0] = walk(form, "io-nf__pline") as [StubNode, StubNode];
  assert.equal(String((walk(wheel0, "io-wheelcell--active")[0] as StubNode).textContent), "[Field name]", "ячейка пустого tagWheel не `Field name`");
  assert.ok(/Value/.test(emptyText(line0)) && !/Priority/.test(emptyText(line0)), "пустая строка предпросмотра не `Value`: " + emptyText(line0));
  assert.ok(!line0.classList.contains("io-line--blockfill-left") && !line0.classList.contains("io-line--blockfill-right"), "у строки предпросмотра заливка Block");
  const pcap = walk(form, "io-nf__pcap")[0] as StubNode;
  const pbody = walk(form, "io-nf__pbody")[0] as StubNode;
  /* Свёрнут при открытии (его пункт «Новое» цикла 129); щелчок разворачивает, второй сворачивает. */
  assert.ok(pbody.classList.contains("io-nf__pbody--closed") && pcap.getAttribute("aria-expanded") === "false", "Preview не свёрнут при открытии");
  pcap.click();
  assert.ok(!pbody.classList.contains("io-nf__pbody--closed") && pcap.getAttribute("aria-expanded") === "true", "щелчок по Preview не развернул его");
  pcap.click();
  assert.ok(pbody.classList.contains("io-nf__pbody--closed"), "второй щелчок не свернул Preview");
  /* Строка у Block: ячейка с именем Field, слева от текста у Left. */
  const blockLine = walk(form, "io-nf__blockline")[0] as StubNode;
  assert.ok(blockLine, "у выбора Block нет строки");
  assert.equal(String((walk(blockLine, "io-wheelcell--active")[0] as StubNode).textContent), "[Field name]", "в строке у Block нет ячейки Field");
  assert.equal(String((blockLine.children[0] as StubNode).textContent), "•", "строка у Block без знака списка");
  name.value = "status";
  name.dispatch("input");
  assert.equal(addBtn.disabled, true, "занятое имя пропущено");
  assert.equal(String(walk(form, "io-nf__problem")[0]!.textContent), "taken", "ошибка имени не показана сразу");
  name.value = "mood";
  name.dispatch("input");
  assert.equal(addBtn.disabled, false, "законное имя не открыло `Add Field`");
  const value = input("New Value");
  value.value = "calm";
  value.dispatch("keydown", { key: "Enter", preventDefault: () => {} });
  assert.equal(walk(form, "io-nf__chip").length, 1, "Enter не добавил Value");
  /* Порядок Values перетаскиванием за ручку (его замечание к тесту 3 цикла 99). */
  const value2 = input("New Value");
  value2.value = "busy";
  value2.dispatch("keydown", { key: "Enter", preventDefault: () => {} });
  const chips = walk(form, "io-nf__chip");
  assert.equal(chips.length, 2, "второе Value не добавилось");
  assert.ok(chips.every(c => c.children[0]!.classList.contains("io-grip")), "у фишки нет ручки перед цветами");
  (chips[1]!.children[0] as StubNode).dispatch("dragstart", {});
  chips[0]!.dispatch("drop", { preventDefault: () => {} });
  assert.deepEqual(walk(form, "io-nf__chiptext").map(n => String(n.textContent)), ["#busy", "#calm"], "перетаскивание не сменило порядок");
  (walk(form, "io-nf__chip")[1]!.children[0] as StubNode).dispatch("dragstart", {});
  walk(form, "io-nf__chip")[0]!.dispatch("drop", { preventDefault: () => {} });
  (walk(form, "io-nf__x")[1] as StubNode).click();
  /* Предпросмотр внизу (его замечание к тесту 3 цикла 98): две половины одной
     формы — в tagWheel на месте Field его имя и скроллер Values, в строке Value. */
  const text = (n: StubNode): string => n.children.map(c => String(c.textContent || "") + text(c)).join("");
  const panes = walk(form, "io-nf__pline") as StubNode[];
  assert.equal(panes.length, 2, "половин предпросмотра не две");
  const [wheelLine, line] = panes as [StubNode, StubNode];
  assert.ok(/#calm/.test(text(line)) && /::/.test(text(line)) && /your text/.test(text(line)), "строка предпросмотра без Value, разделителя и текста: " + text(line));
  assert.ok(walk(line, "io-line__side--left").length === 1, "Tag встал не в левый Block");
  const active = walk(wheelLine, "io-wheelcell--active")[0] as StubNode;
  assert.equal(String(active.textContent), "[mood]", "ячейка tagWheel — не имя Field");
  assert.ok(/::/.test(text(wheelLine)) && /your text/.test(text(wheelLine)), "строка tagWheel не той формы: " + text(wheelLine));
  assert.deepEqual(walk(wheelLine, "io-wheelval").map(n => String(n.textContent)), ["#calm"], "скроллер не показывает Values");
  assert.equal(walk(wheelLine, "io-wheelval--on").length, 1, "курсора в скроллере нет");
  assert.ok(walk(form, "io-nf__bottom").length === 1 && walk(walk(form, "io-nf__bottom")[0]!, "io-btn--cta").length === 1,
    "предпросмотр не внизу рядом с кнопками");
  /* Block — кнопкой; свой блок в ряду. */
  const blockBtns = walk(form, "io-seg__btn");
  assert.deepEqual(blockBtns.map(b => String(b.textContent)), ["Left", "Right", "Inbox"]);
  addBtn.click();
  assert.deepEqual(answer, { name: "mood", kind: "tag", setup: { side: "left", values: [{ token: "calm" }] } }, "ответ окна не тот");

  /* Element: знак обязателен, вид значения задаёт формат. */
  askNewFieldModal(FakeModal as never, {}, () => {}, say, opts(true));
  const f2 = opened[2]!;
  walk(f2, "io-nf__type")[2]!.click();
  const name2 = walk(f2, "io-text").find(x => x.getAttribute("aria-label") === "Name of the new Field") as StubNode;
  name2.value = "when";
  name2.dispatch("input");
  assert.equal((walk(f2, "io-btn--cta")[0] as StubNode).disabled, true, "Element без знака нажимается");
  const kinds = walk(f2, "io-seg__btn").map(b => String(b.textContent));
  assert.ok(kinds.includes("Counter") && kinds.includes("Random") && kinds.includes("Steps") && kinds.includes("The moment"),
    "видов значения нет: " + kinds.join(", "));
  assert.ok(kinds.includes("List"), "у Element нет вида `List` (`В-247`): " + kinds.join(", "));
  const marker2 = walk(f2, "io-text").find(x => x.getAttribute("aria-label") === "Emoji of the new Field") as StubNode;
  assert.ok(!/\p{Extended_Pictographic}/u.test(String(marker2.getAttribute("placeholder") || "")), "заглушка знака — эмодзи, читается как выбранный");
  assert.ok(walk(f2, "io-text").some(x => x.getAttribute("aria-label") === "Amount"), "у даты, которая шагает, нет шага");
  const own = BLOCK_TEXTS["field-editor"] as Record<string, string>;
  assert.ok(own.NEW_FIELD_NAME_TIP && own.NF_BLOCK_TIP && own.NEW_FIELD_MARKER_TIP, "у подсказок окна нет текста в каталоге");
  /* Н-2: строка окна — общий `itemRow`; переключатель Block под подписью, имя — в ряд. */
  const rowOf = (name: string): StubNode | undefined => walk(f2, "io-item")
    .find(r => String(walk(r, "io-item__name")[0]?.textContent || "").trim() === name);
  assert.ok(rowOf(say("NF_BLOCK"))?.classList.contains("io-item--stack"), "Block окна не под подписью");
  assert.ok(!rowOf(say("NEW_FIELD_NAME"))?.classList.contains("io-item--stack"), "имя окна ушло под подпись");
  /* `В-247`: `List` — Values со своим знаком каждое; знака и формата у Field нет. */
  let answer3: Any = "не звали";
  askNewFieldModal(FakeModal as never, {}, a => { answer3 = a; }, say, opts(true));
  const f3 = opened[opened.length - 1]!;
  walk(f3, "io-nf__type")[2]!.click();
  const name3 = walk(f3, "io-text").find(x => x.getAttribute("aria-label") === "Name of the new Field") as StubNode;
  name3.value = "mood";
  name3.dispatch("input");
  (walk(f3, "io-seg__btn").find(b => String(b.textContent) === "List") as StubNode).click();
  assert.ok(!walk(f3, "io-text").some(x => x.getAttribute("aria-label") === "Emoji of the new Field"), "у списка осталось поле знака");
  assert.ok(!walk(f3, "io-text").some(x => x.getAttribute("aria-label") === "Value format"), "у списка осталось поле формата");
  const add3 = walk(f3, "io-btn--cta")[0] as StubNode;
  assert.equal(add3.disabled, false, "список без знака не нажимается — знак стоит в каждом Value");
  for (const t of ["\u{1F642}‍↕️yes", "\u{1F4A1}"]) {
    const vi = walk(f3, "io-text").find(x => x.getAttribute("aria-label") === "New Value") as StubNode;
    vi.value = t;
    vi.dispatch("keydown", { key: "Enter", preventDefault: () => {} });
  }
  assert.deepEqual(walk(f3, "io-nf__chiptext").map(n => String(n.textContent)), ["\u{1F642}‍↕️yes", "\u{1F4A1}"], "фишки списка не как есть");
  /* Н-11: знак из выбиралки встаёт у каретки, как в редакторе Fields, а не в конец. */
  {
    const vi = walk(f3, "io-text").find(x => x.getAttribute("aria-label") === "New Value") as StubNode;
    vi.value = "ab";
    vi.selectionStart = 1;
    (vi as unknown as { selectionEnd: number }).selectionEnd = 1;
    vi.dispatch("click");
    const cell = walk(f3, "io-pick__item")[0] as StubNode;
    cell.click();
    assert.equal(String(vi.value), "a" + String(cell.textContent) + "b", "знак выбиралки окна встал не у каретки");
    vi.value = "";
  }
  (walk(f3, "io-btn--cta")[0] as StubNode).click();
  assert.deepEqual(answer3, { name: "mood", kind: "element", setup: { side: "right", element: { mode: "list", format: "", list: ["\u{1F642}‍↕️yes", "\u{1F4A1}"] } } },
    "ответ окна для списка не тот");
  /* BUGHUNT A14: ссылка с подписью — фишка показывает то, что запишется, с подписью. */
  let answer4: Any = "не звали";
  askNewFieldModal(FakeModal as never, {}, a => { answer4 = a; }, say, opts(true));
  const f4 = opened[opened.length - 1]!;
  walk(f4, "io-nf__type")[1]!.click();
  const name4 = walk(f4, "io-text").find(x => x.getAttribute("aria-label") === "Name of the new Field") as StubNode;
  name4.value = "client";
  name4.dispatch("input");
  const vi4 = walk(f4, "io-text").find(x => x.getAttribute("aria-label") === "New Value") as StubNode;
  vi4.value = "[[Alias Target|Shown]]";
  vi4.dispatch("keydown", { key: "Enter", preventDefault: () => {} });
  assert.deepEqual(walk(f4, "io-nf__chiptext").map(n => String(n.textContent)), ["[[Alias Target|Shown]]"], "A14: фишка ссылки прячет подпись");
  /* Его `💬` к тесту 5 цикла 114: скроллер предпросмотра подписывает ссылку подписью. */
  assert.deepEqual(walk(f4, "io-wheelval").map(n => String(n.textContent)), ["Shown"], "скроллер окна показывает цель вместо подписи");
  (walk(f4, "io-btn--cta")[0] as StubNode).click();
  assert.equal(String(answer4?.kind), "wikilink", "контроль: окно ответило ссылкой");
  assert.ok(JSON.stringify(answer4).includes("Alias Target|Shown"), "контроль: в ответе ссылка с подписью: " + JSON.stringify(answer4));
  /* BUGHUNT A13: Value-ссылка, занятая другим Field, — отказ вслух до `Add`, а не молчаливая потеря. */
  const lv = makeLinkView();
  const lm = createFieldsModel({ plugin: { getConfig: () => lv.cfg, setConfigPatch: () => {} } as never, normalizePkmOrder, pkmOrderFields: [], cfg: lv.cfg, deepState: deepState as never });
  assert.equal(lm.valueTaken("[[clienta]]", "wikilink"), true, "A13: занятое написание без регистра не узнано");
  assert.equal(lm.valueTaken("#clienta", "tag"), false, "тег того же слова — другой род (S5)");
  let answer5: Any = "не звали";
  askNewFieldModal(FakeModal as never, {}, a => { answer5 = a; }, say, { ...opts(true), valueTaken: (t: string, k: Any) => lm.valueTaken(t, k) });
  const f5 = opened[opened.length - 1]!;
  walk(f5, "io-nf__type")[1]!.click();
  const name5 = walk(f5, "io-text").find(x => x.getAttribute("aria-label") === "Name of the new Field") as StubNode;
  name5.value = "client";
  name5.dispatch("input");
  const vi5 = walk(f5, "io-text").find(x => x.getAttribute("aria-label") === "New Value") as StubNode;
  vi5.value = "CLIENTA";
  vi5.dispatch("keydown", { key: "Enter", preventDefault: () => {} });
  const add5 = walk(f5, "io-btn--cta")[0] as StubNode;
  assert.equal(add5.disabled, true, "A13: Add нажимается с занятым Value");
  assert.ok(JSON.stringify(walk(f5, "io-nf__problem").map(n => String(n.textContent))).includes("Another Field already has"),
    "A13: окно молчит, почему: " + JSON.stringify(walk(f5, "io-nf__problem").map(n => String(n.textContent))));
  add5.click();
  assert.equal(answer5, "не звали", "A13: окно ответило с занятым Value");
  passed++;
  console.log("  ok окно `Add a Field`: тип карточками, Block, Values с Enter, предпросмотр и ответ");
}

/* ---- custom block (PRD 10.13.260) --------------------------------------- */
{
  const v = makeView();
  const byLabel = (label: string): StubNode | undefined => all(v.host, "io-btn")
    .concat(all(v.host, "io-icon"))
    .find(n => String(n.getAttribute("aria-label") || "") === label);
  const addBlock = byLabel("Add a custom block") as StubNode;
  assert.ok(addBlock, "кнопки `Add Block` нет");
  assert.ok(!addBlock.classList.contains("io-btn--cta"),
    "`Add Block` акцентная — его слово: цвет обязан отличаться от `Add Field`");
  assert.equal(all(v.host, "io-side").length, 2, "положительный контроль: до блока разделов два");
  addBlock.click();
  assert.deepEqual(v.writes.map(w => w.reason), ["pkm:behavior:order:block-add:b1"]);
  const sides = all(v.host, "io-side");
  assert.equal(sides.length, 3, "раздел блока не появился");
  assert.equal(String(one(sides[2] as StubNode, "io-side__label").textContent), "Custom block 1");
  assert.ok(byLabel("Rename the block Custom block 1") && byLabel("Delete the block Custom block 1"),
    "у раздела блока нет карандаша или корзины");
  /* Его пункт 2026-09-24: `Add Block` первой, значки на строке имени, корзина красная. */
  const addRow = one(v.host, "io-fields__add") as StubNode;
  assert.deepEqual(addRow.children.map(n => String(n.getAttribute("aria-label"))),
    ["Add a custom block", "Add a Field"], "порядок кнопок: `Add Block`, затем `Add Field`");
  const cap = one(sides[2] as StubNode, "io-side__cap") as StubNode;
  assert.ok(cap.classList.contains("io-side__cap--block"), "подпись блока не строкой — значки уедут под имя");
  const bin = byLabel("Delete the block Custom block 1") as StubNode;
  assert.ok(bin.classList.contains("io-icon--danger") && all(bin, "io-danger__icon").length === 1,
    "корзина блока не красная");
  assert.equal(String(bin.textContent || ""), "", "корзина — эмодзи, `color` её не красит");
  ok("`Add Block` не акцентная и заводит раздел `Custom block 1` с карандашом и корзиной");

  /* Стрелка вниз с низа Right уводит в блок, с низа блока — в начало Left. */
  const dueRow = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  const down = arrowsOf(dueRow).find(b => String(b.getAttribute("aria-label") || "").startsWith("Move Due down")) as StubNode;
  down.click();
  const inBlock = (): string[] => rowsOf(all(v.host, "io-side")[2] as StubNode).map(nameIn);
  assert.deepEqual(inBlock(), ["Due"], "стрелка с края Right не увела Field в custom block");
  assert.deepEqual(v.model.listBlocks()[0]?.keys, ["due"], "ключ не записан в блок");
  assert.ok(!v.model.orderState.right.includes("due"), "Field остался и в Right: блок копирует, а не переносит");
  ok("стрелка с края Right переносит Field в custom block, а не копирует");

  /* В блоке у Field нет `Prefix behavior`. */
  const pick = all(dueRow.parent ? v.host : v.host, "io-fields__pick")
    .find(n => String(n.getAttribute("aria-label") || "").indexOf("Due") >= 0) as StubNode;
  pick.click();
  assert.ok(!all(v.host, "io-select").some(n => String(n.getAttribute("aria-label") || "").startsWith("Behavior for")),
    "у Field в custom block показан `Prefix behavior`");
  ok("у Field в custom block строки `Prefix behavior` нет");

  const dueNow = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  (arrowsOf(dueNow).find(b => String(b.getAttribute("aria-label") || "").startsWith("Move Due down")) as StubNode).click();
  assert.equal(nameIn(rowsOf(all(v.host, "io-side")[0] as StubNode)[0] as StubNode), "Due",
    "с края последнего раздела стрелка не ушла в начало Left");
  ok("разделы идут кольцом: с края последнего блока — в начало Left");
}
{
  /* Удаление блока с Field спрашивает окно и называет Field. */
  const v = makeView();
  v.model.addBlock();
  v.model.moveKey("custom:b1", "due");
  v.draw();
  const before = v.writes.length;
  v.blockAnswer({ confirm: false });
  (all(v.host, "io-icon").find(n => String(n.getAttribute("aria-label")) === "Delete the block Custom block 1") as StubNode).click();
  assert.deepEqual(v.asksBlock.map(a => a.fields), [["due"]], "окно не назвало Field блока");
  assert.equal(v.writes.length, before, "отказ в окне всё равно что-то записал");
  v.blockAnswer({ confirm: true });
  (all(v.host, "io-icon").find(n => String(n.getAttribute("aria-label")) === "Delete the block Custom block 1") as StubNode).click();
  assert.equal(v.model.listBlocks().length, 0, "блок не удалён");
  assert.ok(!rowsOf(v.host).some(r => nameIn(r) === "Due"), "Field блока пережил его удаление");
  /* Строки нет и тогда, когда Field просто остался без раздела: спрашивается
     запись, которой Field снимается. */
  assert.ok(v.writes.some(w => w.reason === "pkm:behavior:delete-field:due"),
    "Field блока не снят путём deleteField");
  ok("удаление блока спрашивает окно с именами Field, отказ ничего не пишет, согласие уносит и Field");
}
{
  /* Имя блока: повтор отказывает ошибкой, пустое не пишется. */
  const v = makeView();
  v.model.addBlock();
  v.model.addBlock();
  v.draw();
  v.blockAnswer({ rename: "custom block 1" });
  (all(v.host, "io-icon").find(n => String(n.getAttribute("aria-label")) === "Rename the block Custom block 2") as StubNode).click();
  assert.equal(v.notices.length, 1, "повтор имени блока прошёл молча");
  assert.equal(v.model.listBlocks()[1]?.name, "Custom block 2");
  v.blockAnswer({ rename: "Inbox" });
  (all(v.host, "io-icon").find(n => String(n.getAttribute("aria-label")) === "Rename the block Custom block 2") as StubNode).click();
  assert.equal(v.model.listBlocks()[1]?.name, "Inbox");
  assert.equal(v.model.listBlocks()[1]?.id, "b2", "переименование сменило id — хоткей бы отвязался");
  assert.equal(v.model.renameBlock("b2", "   ").ok, false, "пустое имя записалось");
  ok("имя блока: повтор отказывает, пустое не пишется, id не меняется");
}
{
  /* `В-209`: одно написание Value — у одного Field. */
  const v = makeView();
  const writes = v.writes.length;
  const res = v.model.valuesEditor("due").addToken("todo");
  assert.equal(res.ok, false, "Value `todo` второго Field записалось");
  assert.equal(v.writes.length, writes, "отказ всё равно записал");
  assert.ok(String(res.error || "").length > 0, "отказ без слов");
  const own = v.model.valuesEditor("status");
  const tree = own.cloneTree();
  assert.equal(own.saveTree(tree, "same").ok, true, "положительный контроль: сохранение без нового написания отказало");
  ok("Value с написанием чужого Field не заводится, прежние правки не заперты");
}
{
  /* Ревизия Д-5: переименование отвечает тем же правилом имени, что заведение. */
  const v = makeView();
  const add = v.model.addField("status_sub", "tag");
  const ren = v.model.setStrictName("due", "status_sub");
  assert.equal(add.ok, false, "контроль: завести имя с `_sub` окно не даёт");
  assert.equal(ren.ok, false, "Д-5: переименование в `status_sub` прошло");
  assert.equal(ren.error, add.error, "Д-5: текст отказа у переименования другой");
  assert.equal(v.model.setStrictName("due", "Deadline").ok, true, "отрицательный контроль: законное имя");
  ok("переименование и заведение Field отказывают одним правилом имени");
}
{
  /* BUGHUNT S4: знак Element из окна добавления доходит до конфига. */
  const v = makeView();
  assert.equal(v.model.addField("Start", "element", "🛫").ok, true, "Element не завёлся");
  const cfgNow = v.writes.length ? v.writes : [];
  const all = JSON.stringify(cfgNow.map((w) => w.patch));
  assert.ok(/"emoji":"🛫"/.test(all), "знак Element не записан в byField: " + all.slice(0, 200));
  assert.ok(/"marker":"🛫"/.test(all), "знак Element не записан в определение Field");
  ok("знак нового Element записан сразу");
}
{
  /* BUGHUNT S5: написание сравнивается в своём роде — Value-ссылка `todo`
     рядом с тегом `#todo` заводится; повтор в том же роде — нет. */
  const lv = makeLinkView();
  const writes: Write[] = [];
  const plugin = {
    getConfig: () => lv.cfg,
    setConfigPatch(patch: Any, reason: string) { writes.push({ reason: String(reason || ""), patch }); },
  };
  const model = createFieldsModel({ plugin: plugin as never, normalizePkmOrder, pkmOrderFields: [], cfg: lv.cfg, deepState: deepState as never });
  const tagTok = String(lv.cfg.pkm.fields.tags.fields.find((f: Any) => Array.isArray(f.values) && f.values.some((x: Any) => x && x.token)).values.find((x: Any) => x && x.token).token).replace(/^#/, "");
  const res = model.valuesEditor("project").addToken(tagTok);
  assert.notEqual(String(res.error || ""), String(model.valuesEditor("project").addToken("ClientA").error || "x"), "контроль отказа");
  assert.ok(!res.error, "S5: Value-ссылку `" + tagTok + "` не пустили из-за тега `#" + tagTok + "`: " + res.error);
  ok("Value-ссылка с написанием тега заводится: роды не спорят");
}

{
  /* BUGHUNT 2026-09-30, Q3: написание Value проверяется при заведении и при
     переименовании — пробел в теге (A4) и повтор внутри Field (A12). */
  const v = makeView();
  const own = v.model.valuesEditor("status");
  const tree: Any[] = own.cloneTree();
  const first = String(tree[0].token);
  const second = String(tree[1].token);
  const writes = v.writes.length;
  const spaced = own.addToken("at work");
  assert.equal(spaced.ok, false, "A4: тег с пробелом записался");
  assert.ok(String(spaced.error || "").length > 0, "A4: отказ без слов");
  const twice = own.addToken(first.replace(/^#/, "").toUpperCase());
  assert.equal(twice.ok, false, "A12: повтор Value в своём Field записался: " + first);
  assert.equal(v.writes.length, writes, "отказ всё равно записал");
  const renamed = own.saveTree(own.editRow(own.cloneTree(), { level: 0, token: second, parentToken: "" }, { token: first }), "rename");
  assert.equal(renamed.ok, false, "A12: переименование в соседнее Value своего Field прошло");
  const renamedSpace = own.saveTree(own.editRow(own.cloneTree(), { level: 0, token: first, parentToken: "" }, { token: "#at work" }), "rename");
  assert.equal(renamedSpace.ok, false, "A4: переименование в тег с пробелом прошло");
  assert.equal(own.addToken("fresh-one").ok, true, "отрицательный контроль: законное Value");
  ok("Value с пробелом в теге и повтор в своём Field не заводятся ни добавлением, ни переименованием");
}
{
  /* A11: отказ переименования в поле Value говорит словами, а не молчит. */
  const v = makeView();
  const first = String((v.model.valuesEditor("status").cloneTree() as Any[])[0].token);
  const input = all(v.host, "io-text").find(n => String(n.getAttribute("aria-label") || "") === "Value " + first + " of status") as StubNode;
  assert.ok(input, "контроль: поле Value " + first + " найдено");
  const before = v.notices.length;
  input.value = "at work";
  input.dispatch("change");
  assert.equal(v.notices.length, before + 1, "A11: отказ переименования прошёл молча");
  ok("отказ переименования Value сказан вслух");
}
{
  /* A5: Value Element-списка — одно слово; `✅ done` строка читала двумя, и
     круг копил половины в тексте. Отказ вслух, уже лежащее правок не запирает. */
  const v = makeView();
  const dueKey = (v.model.listFields() as Array<{ key: string; label: string }>).find(f => f.label === "Due")!.key;
  const ed = () => v.model.elementEditor(dueKey);
  assert.equal(ed().setList("\u{1F642}\n\u{1F4A1}").ok, true, "контроль: законный список");
  const writes = v.writes.length;
  const spaced = ed().setList("\u{1F642}\n✅ done");
  assert.equal(spaced.ok, false, "A5: Value списка с пробелом записалось");
  assert.ok(String(spaced.error || "").length > 0, "A5: отказ без слов");
  assert.equal(v.writes.length, writes, "отказ всё равно записал");
  v.draw();
  const due = rowsOf(v.host).find(r => nameIn(r) === "Due") as StubNode;
  one(due, "io-fields__pick").click();
  const foot = one(one(v.host, "io-elist"), "io-elist__foot");
  const before = v.notices.length;
  one(foot, "io-text").value = "✅ done";
  one(foot, "io-btn").click();
  assert.equal(v.notices.length, before + 1, "A5: отказ в панели прошёл молча");
  assert.deepEqual(ed().list, ["\u{1F642}", "\u{1F4A1}"], "A5: панель записала Value с пробелом");
  const say = (name: string): string => String((BLOCK_TEXTS["field-editor"] as Record<string, string>)[name] || name);
  const draft = (kind: string, value: string, tokens: string[]) =>
    ({ ...freshDraft(), name: "Mood", kind, value, marker: "x", values: tokens.map(token => ({ token })) }) as Any;
  assert.equal(draftProblem(draft("element", "list", ["✅ done"]), () => "", say), say("ERR_LIST_VALUE_SPACE"), "A5: окно Add Field приняло Value списка с пробелом");
  assert.equal(draftProblem(draft("tag", "", ["at work"]), () => "", say), say("ERR_VALUE_SPACE"), "A4: окно Add Field приняло тег с пробелом");
  assert.equal(draftProblem(draft("element", "list", ["✅done"]), () => "", say), "", "отрицательный контроль: слово без пробела");
  ok("Value Element-списка с пробелом не заводится ни панелью, ни окном Add Field");
}

console.log("");

{
  /* Н-3 ревизии 2026-10-03: шаг предпросмотра — функциями движка; копия не знала секунд. */
  const at = new Date(2026, 9, 3, 23, 59, 58);
  const texts = (format: string) => previewValues({ ...freshDraft(), kind: "element", format, marker: "" } as Any, at).map(v => v.text);
  assert.deepEqual(texts("HH:mm:ss").slice(0, 3), ["23:59:58", "23:59:59", "00:00:00"], "секунды шагают секундами");
  assert.deepEqual(texts("YYYY-MM-DD").slice(0, 2), ["2026-10-03", "2026-10-04"], "контроль: дата шагает днями");
  ok("предпросмотр Element шагает той же единицей, что движок");
}

{
  /* Н-9: окно нового Field красит скроллер тем же домом, что предпросмотр строки. */
  const cfg: Record<string, unknown> = { "visual.tagWheel.scroller.fillColor": "#000000", "visual.tagWheel.textColor": "#336699" };
  const ctx = { get: (p: string) => cfg[p], set: async () => {}, run: async () => {}, watch: () => () => {} } as Any;
  const host = makeNode("div");
  const d = { ...freshDraft(), kind: "tag", name: "Mood", values: [{ token: "calm" }, { token: "busy" }] } as Any;
  drawNewFieldPreview(host as Any, ctx, d, (k: string) => k, new Date(2026, 9, 3));
  const panel = host.querySelector(".io-wheelpanel") as StubNode;
  const cell = host.querySelector(".io-wheelcell--active") as StubNode;
  assert.ok(panel && cell, "контроль: панель и ячейка нарисованы");
  const fg = panel.style.getPropertyValue("--io-wheel-fg");
  assert.ok(fg && fg.toLowerCase() !== "#000000", "на чёрной заливке без своего текста текст не читаемый: " + fg);
  assert.equal(cell.style.getPropertyValue("--io-wheel-cell-active"), "#336699", "у ячейки нет запасного цвета текста панели");
  ok("окно нового Field: читаемый текст скроллера на своей заливке и запасной цвет ячейки");
}

console.log("\n" + passed + " проверок пройдено");
