"use strict";

/**
 * Документ, читаемый целиком до первого действия, и то, что из него уехало
 * (`Р-10`).
 *
 * **Его слово 2026-09-18 (В-146): «ок, главное, чтобы работало надёжно и
 * эффективно».** Разрешение с условием, и условие задаёт приёмку: критерий не
 * «стало короче», а «работает надёжно». Отсюда три требования, и все три
 * спрашиваются здесь.
 *
 *   1. **Ничего не выброшено — всё переехало.** У каждого переезда две стороны,
 *      и спрашиваются обе: в `CLAUDE.md` предмета больше нет **и** в новом файле
 *      он есть. Одна сторона зеленела бы сама: запрет молчит именно тогда, когда
 *      искать стало нечего (У-94).
 *   2. **Каждая ссылка проверяется, а не предполагается.** Правило, уехавшее в
 *      файл, которого нет, — это правило, которого нет. Обход сплошной по тексту,
 *      а не список имён рядом (У-111), и у него положительный контроль: путей он
 *      обязан найти много, иначе проверяет пустоту.
 *   3. **Объём называет прогон, а не документ.** Число в тексте стареет от
 *      первой же правки (У-145), поэтому оно печатается здесь.
 *
 * **Порог размера — нарочно, по просьбе владельца 2026-12-05.** Прежде здесь
 * стояло «размер порогом не сторожится»; это решение отменено сознательно:
 * `CLAUDE.md` сокращён до того, что нужно в каждой сессии, всё остальное уехало
 * в `docs/dev/guide/*.md` по событию, и бюджет 20 000 байт не даёт ему снова
 * вырасти. Проверка по-прежнему печатает число и следит за тем, чтобы у
 * переехавшего был **один** дом и живая ссылка.
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const claude = read("CLAUDE.md");
/* Полный текст правил переехал в `docs/dev/RULES.md` (Э-4), разделы по событию —
   в `docs/dev/guide/` (2026-12-05): их ссылки на файлы и уроки проверяются вместе
   с `CLAUDE.md`, иначе ушли бы из-под проверки. */
const GUIDE = "docs/dev/guide";
const guideFiles = fs.readdirSync(path.join(root, GUIDE))
  .filter((n) => n.endsWith(".md")).map((n) => GUIDE + "/" + n);
assert.ok(guideFiles.length >= 10,
  "контроль: в " + GUIDE + " нашлось " + guideFiles.length + " файлов — обход смотрит не туда");
const linked = [claude, read("docs/dev/RULES.md")].concat(guideFiles.map(read)).join("\n");

/* Бюджет входного документа — решение владельца 2026-12-05 (см. шапку). */
const CLAUDE_BUDGET = 20000;
const claudeBytes = Buffer.byteLength(claude, "utf8");
assert.ok(claudeBytes <= CLAUDE_BUDGET,
  "CLAUDE.md — " + claudeBytes + " байт при бюджете " + CLAUDE_BUDGET
  + ": новое по событию кладётся в docs/dev/guide/, сюда — строка таблицы");

/* Каждый файл гида назван в таблице `CLAUDE.md` и говорит, когда его открывать. */
for (const g of guideFiles) {
  assert.ok(claude.indexOf("`" + g + "`") >= 0, g + ": в CLAUDE.md нет строки таблицы для этого файла");
  assert.ok(read(g).indexOf("Когда открывать") >= 0, g + ": в файле не сказано, по какому событию его открывать");
}

/* ---------- 1. у переехавшего один дом, и обе стороны спрошены ---------- */

/**
 * `gone` — образец, которого в `CLAUDE.md` быть не должно; `home` — файл, где
 * предмет теперь живёт, и образец, которым он там узнаётся.
 */
const MOVED = [
  {
    what: "таблица исключений к З3",
    gone: /^\s*\|\s*\d+\s*\|\s*20\d\d-\d\d-\d\d/m,
    home: "docs/dev/Z3_EXCEPTIONS.md",
    there: /^\|\s*130\s*\|\s*2026-09-18/m,
  },
  {
    what: "подробности седьмого шага",
    gone: /Ставится шаг двумя командами/,
    home: "docs/dev/BROWSER_GATE.md",
    there: /Ставится шаг двумя командами/,
  },
  {
    what: "полный текст правил «Проверок»",
    gone: /Свой файл гоняется через `node tools\/panel_dry_run\.mjs/,
    home: "docs/dev/RULES.md",
    there: /Свой файл гоняется через `node tools\/panel_dry_run\.mjs/,
  },
  {
    what: "указатели на архив",
    gone: /^\| `docs\/(dev\/)?archive\/(?!INDEX)/m,
    home: "docs/dev/archive/INDEX.md",
    there: /^\| `docs\/dev\/archive\/OWNER_REMARKS_session1\.md`/m,
  },
  /* 2026-12-05: разделы, нужные по событию, — в `docs/dev/guide/`, дословно. */
  ...[
    ["подробная карта документов", "DOCS_MAP.md", /полторы сотни уроков по разделам/],
    ["форма заметки тестов", "TESTING_NOTE.md", /Форма карточки теста выписана им самим/],
    ["прототип и генерация", "PROTOTYPE_AND_GENERATION.md", /функциями целиком по имени/],
    ["ритм прогонов", "CHECKS_AND_RUNS.md", /Ритм прогонов — его решение 2026-09-21/],
    ["правила текстов и каталог", "TEXT_RULES.md", /Гейты Г10 и Г17–Г19 проверяют это механически/],
    ["слой настроек", "SETTINGS_LAYER.md", /Пятнадцать вещей, на которых легко обжечься/],
    ["модули и карта main.js", "MODULES.md", /Где что лежит после разбора `src\/main\.js`/],
    ["конфиг и стенды", "CONFIG.md", /Карта чтений собирается, а не вспоминается/],
    ["ID и имена команд", "COMMANDS.md", /Схема идентификатора — \*\*один модуль\*\*/],
    ["окружение", "ENVIRONMENT.md", /Heredoc в bash съедает обратные слэши/],
    ["что не трогать", "DO_NOT_TOUCH.md", /Постоянное разрешение на уборку с нулевым расхождением/],
    ["отказы", "REFUSALS.md", /Пустой `catch` обязан нести объяснение на своём месте/],
    ["цикл и общение", "WORK_CYCLE.md", /Вопрос формулируется тем, что человек видит/],
  ].map(([what, file, re]) => ({ what, gone: re, home: "docs/dev/guide/" + file, there: re })),
];

for (const m of MOVED) {
  assert.ok(!m.gone.test(claude),
    m.what + ": копия вернулась в CLAUDE.md — у предмета должен быть один дом (У-32)");
  const there = read(m.home);
  assert.ok(m.there.test(there),
    m.what + ": в " + m.home + " предмета нет — значит он не переехал, а пропал");
  assert.ok(claude.indexOf(m.home) >= 0,
    m.what + ": в CLAUDE.md нет ссылки на " + m.home + " — правило уехало в файл, о котором не сказано");
  /*
   * Триггер, а не просто ссылка: файл, о котором не сказано **когда** его
   * открывать, читается «когда-нибудь», то есть никогда. Так уже сделано с
   * `docs/dev/SESSION_END.md`, и это единственное, что отличает переезд от потери.
   */
  assert.ok(there.indexOf("Когда открывать") >= 0,
    m.home + ": в файле не сказано, по какому событию его открывать");
}

/* ---------- 2. каждая ссылка ведёт в существующий файл ---------- */

/*
 * **Что считается адресом, решает свойство, а не список примеров** (У-201).
 * Первая версия этого обхода брала всё, что похоже на путь, и назвала мёртвыми
 * четыре живые ссылки: `test-vault/Test.md` (это vault заказчика, он лежит
 * рядом с репозиторием, а не внутри), `custom/dom.ts` и `custom/keepview.ts`
 * (документ называет их коротко, от папки слоя настроек) и
 * `build/release_entry.js` (файл снят, и документ говорит именно об этом).
 * Поймал её положительный контроль — прогон на известном ответе: ссылки в
 * `CLAUDE.md` были в порядке, а обход нашёл четыре «поломки».
 *
 * Свойство: первый кусок пути — **папка верхнего уровня самого репозитория**, и
 * список их читается с диска, а не пишется рядом (У-111). Шаблоны (`src/**`,
 * `<версия>`, `%APPDATA%`) адресами не являются и пропускаются.
 */
const TOP = new Set(fs.readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== "node_modules" && !d.name.startsWith("."))
  .map((d) => d.name));

/**
 * Снятое, о котором документ говорит нарочно. Список именной и с причиной:
 * молчаливое исключение — тот самый способ, каким «проверено автоматически»
 * превращается в «проверено ничего».
 */
const GONE_ON_PURPOSE = {};

const pathRe = /`([A-Za-z0-9_][A-Za-z0-9_./-]*\/[A-Za-z0-9_./-]+\.[a-z]{2,4})`/g;
const seen = new Set();
const missing = [];
for (let m = pathRe.exec(linked); m; m = pathRe.exec(linked)) {
  const rel = m[1];
  if (rel.indexOf("*") >= 0 || rel.indexOf("<") >= 0) continue;
  if (!TOP.has(rel.split("/")[0])) continue;
  if (seen.has(rel)) continue;
  seen.add(rel);
  if (GONE_ON_PURPOSE[rel]) continue;
  if (!fs.existsSync(path.join(root, rel))) missing.push(rel);
}

/*
 * Отрицательный контроль к списку исключений: снятое обязано и правда
 * отсутствовать. Иначе строка в списке переживёт возвращение файла и будет
 * молчать о нём.
 */
for (const rel of Object.keys(GONE_ON_PURPOSE)) {
  assert.ok(!fs.existsSync(path.join(root, rel)),
    rel + " снова существует — снимите его из списка снятого нарочно");
  assert.ok(seen.has(rel),
    rel + " в CLAUDE.md больше не назван — снимите его из списка снятого нарочно");
}

assert.ok(seen.size > 40,
  "обход нашёл всего " + seen.size + " путей — он проверяет не то (положительный контроль)");
assert.deepStrictEqual(missing, [],
  "CLAUDE.md ссылается на файлы, которых нет: " + missing.join(", "));

/* ---------- 3. каждая ссылка на урок разрешается ---------- */

/*
 * `CLAUDE.md` держит правило одной строкой и ссылается номером в `LESSONS.md`.
 * Ссылка, которая никуда не ведёт, — это правило без истории: следующая сессия
 * прочтёт «почему» и не найдёт его. Проверяется по заголовкам книги уроков, а
 * не по тому, что номер выглядит номером.
 */
const lessons = read("docs/dev/LESSONS.md");
const haveLessons = new Set(
  [...lessons.matchAll(/^### (У-\d+)\./gm)].map((m) => m[1]));
const usedLessons = new Set(
  [...linked.matchAll(/У-(\d+)/g)].map((m) => "У-" + m[1]));

assert.ok(haveLessons.size > 100,
  "контроль: заголовков уроков нашлось " + haveLessons.size + " — образец их не находит");
assert.ok(usedLessons.size > 50,
  "контроль: ссылок на уроки нашлось " + usedLessons.size + " — образец их не находит");

const brokenLessons = [...usedLessons].filter((u) => !haveLessons.has(u));
assert.deepStrictEqual(brokenLessons, [],
  "в CLAUDE.md есть ссылки на уроки, которых нет в docs/dev/LESSONS.md: " + brokenLessons.join(", "));

/*
 * **Книга уроков держит одну копию себя** (У-252, 2026-09-21).
 *
 * Она росла двумя копиями: первой лежал устаревший снимок на сто уроков
 * короче, и дописывали всегда его — урок прошлой сессии попал ровно туда, то
 * есть в половину, которую никто не открывает. Снаружи это неотличимо от
 * порядка: ссылка из `CLAUDE.md` разрешалась (номер-то в файле есть), объём
 * рос как положено, и ни один прогон не краснел.
 *
 * Спрашивается свойство, а не размер: заголовок файла один, и номер урока не
 * повторяется. Второе сильнее первого — оно ловит и половинную копию, у
 * которой своего заголовка нет.
 */
const lessonHeads = [...lessons.matchAll(/^# Уроки:/gm)].length;
assert.strictEqual(lessonHeads, 1,
  "в docs/dev/LESSONS.md заголовков файла " + lessonHeads + ": книга держит копию себя");

const lessonNumbers = [...lessons.matchAll(/^### (У-\d+)\./gm)].map((m) => m[1]);
const twice = lessonNumbers.filter((u, i) => lessonNumbers.indexOf(u) !== i);
assert.deepStrictEqual([...new Set(twice)], [],
  "номер урока объявлен дважды — значит часть книги лежит копией: " + [...new Set(twice)].join(", "));

/* ---------- 4. в `docs/` только то, на что смотрит человек ---------- */

/*
 * Его пункт о виде репозитория 2026-09-20: «много лишнего в `docs` — там файлы,
 * которые не нужны для пользователя». Рабочие документы уехали в `docs/dev/`, и
 * правило это держится **списком того, что осталось**, а не списком уехавшего:
 * иначе следующий заведённый документ лёг бы в `docs/` молча.
 *
 * Оставшееся названо поимённо вместе с причиной — у каждого есть читатель
 * снаружи:
 *   `SHOWCASE.md` и `media/` — на них ведёт `README.md`;
 *   `COMMAND_IDS_V1_V2.md` — на него ведёт уведомление самого плагина о
 *   переименовании команд (из документов для людей ссылки сняты его словом 2026-09-30);
 *   `prototype/` — нормативен (Р8), и на него ссылается половина кода;
 *   `TUTORIAL.md` и `SETTINGS.md` — учебник и справочник панели, заведены
 *   2026-09-20 по бренд-буку; на оба ведёт таблица «Where to go next» в `README.md`;
 *   `brand/` — знак и социальное превью; шапка `README.md` берёт картинку
 *   оттуда, и без неё первый экран пуст;
 *   `dev/` — всё остальное.
 */
const DOCS_FOR_PEOPLE = new Set([
  "dev", "media", "prototype", "SHOWCASE.md", "COMMAND_IDS_V1_V2.md",
  "TUTORIAL.md", "SETTINGS.md", "brand",
]);
const docsEntries = fs.readdirSync(path.join(root, "docs"));
assert.ok(docsEntries.length >= 4,
  "контроль: в docs/ нашлось " + docsEntries.length + " записей — обход смотрит не туда");
const strangers = docsEntries.filter((name) => !DOCS_FOR_PEOPLE.has(name));
assert.deepStrictEqual(strangers, [],
  "эти файлы в `docs/` человеку не нужны — их место в `docs/dev/`: " + strangers.join(", "));
assert.ok(fs.existsSync(path.join(root, "docs", "dev", "PRD_Settings_Overhaul_v1.md")),
  "контроль: `docs/dev/` пуст — значит правило проверяется на пустоте");

/* ---------- 5. правило здесь — правило, признак и номер урока ---------- */

/*
 * **Его решение 2026-09-21.** Раздел «Проверки» был 80 139 знаков из 137 297 —
 * 61% файла, который читается целиком каждую сессию, — и лежала в нём не
 * механика, а история: у 168 правил из 170 уже стояла ссылка `У-N` на урок с
 * полным разбором, и та же история рассказывалась второй раз здесь. Правила
 * переписаны в форму **правило + признак + номер урока**; раздел стал 58 352
 * знака, файл — 115 828.
 *
 * Эта проверка держит форму, а не размер. Размер порогом здесь не стережётся
 * по той же причине, что в разделе 3: число правил растёт каждую сессию, и
 * порог на сумме пришлось бы двигать каждый раз. А вот длина **одного** правила
 * от их количества не зависит — она зависит ровно от того, вернулась ли в него
 * история, и потому стережётся.
 *
 * **Порог проверен прежней версией** (правило 145): на `CLAUDE.md` до
 * переписывания правил длиннее 700 знаков было **13**, длиннее 800 — **4**;
 * после переписывания — **ноль** и самое длинное 676. То есть порог краснеет на
 * том состоянии, которое чинили, и не краснеет на нынешнем.
 *
 * Второе требование — **номер урока**: правило без него теряет свою историю
 * совсем, потому что здесь её больше нет. Исключение названо свойством, а не
 * списком номеров: правило, купленное не дефектом, а словом заказчика, несёт
 * вместо урока дату этого слова.
 */

/*
 * **С 2026-12-05 полный список правил живёт только в `docs/dev/RULES.md`**
 * (по просьбе владельца: входной документ — только то, что нужно в каждой
 * сессии). В `CLAUDE.md` остаются не больше двенадцати правил одной строкой
 * `- N — …`, каждое под номером, который есть в `RULES.md`. Чтобы правило не
 * потерялось из виду, каждый номер обязан стоять в указателе «что делаете →
 * номера правил» в шапке `RULES.md`, а указатель — ссылаться только на
 * существующие номера.
 */
const rulesDoc = read("docs/dev/RULES.md");
const rules = rulesDoc.split(/\n(?=\d+\. \*\*)/).slice(1)
  .map((t) => ({ num: Number(t.match(/^(\d+)\./)[1]), text: t.trim() }));
const ruleNums = new Set(rules.map((r) => r.num));

assert.ok(rules.length > 100,
  "контроль: правил разобрано " + rules.length + " — разбор читает не тот раздел");
assert.strictEqual(ruleNums.size, rules.length, "в docs/dev/RULES.md номер правила повторяется");

assert.ok(!/^\d+\. \*\*/m.test(claude),
  "в CLAUDE.md вернулся список правил с заголовками — его дом docs/dev/RULES.md");
const kept = [...claude.matchAll(/^- (\d+) — /gm)].map((m) => Number(m[1]));
assert.ok(kept.length >= 5 && kept.length <= 12,
  "в CLAUDE.md правил одной строкой " + kept.length + " — нужно от 5 до 12 (контроль разбора и бюджет)");
const keptUnknown = kept.filter((n) => !ruleNums.has(n));
assert.deepStrictEqual(keptUnknown, [],
  "CLAUDE.md называет правила, которых нет в docs/dev/RULES.md: " + keptUnknown.join(", "));

const indexEnd = rulesDoc.search(/\n\d+\. \*\*/);
const indexTable = rulesDoc.slice(0, indexEnd).split("\n").filter((l) => /^\| [^-|]/.test(l));
const indexed = new Set();
for (const row of indexTable) {
  const cells = row.split("|");
  for (const m of (cells[2] || "").matchAll(/\d+/g)) indexed.add(Number(m[0]));
}
assert.ok(indexed.size > 100,
  "контроль: в указателе RULES.md найдено " + indexed.size + " номеров — разбор смотрит не туда");
const indexUnknown = [...indexed].filter((n) => !ruleNums.has(n));
assert.deepStrictEqual(indexUnknown, [],
  "указатель RULES.md называет номера, которых нет: " + indexUnknown.join(", "));
const notIndexed = rules.map((r) => r.num).filter((n) => !indexed.has(n));
assert.deepStrictEqual(notIndexed, [],
  "этих правил нет в указателе «что делаете → номера правил» в docs/dev/RULES.md: " + notIndexed.join(", "));

const OWNER_WORD = /(его слово|его решение)[^.]{0,40}20\d\d-\d\d-\d\d/;
const noSource = rules
  .filter((r) => !/У-\d+/.test(r.text) && !OWNER_WORD.test(r.text))
  .map((r) => r.num);
assert.deepStrictEqual(noSource, [],
  "у этих правил нет ни номера урока, ни даты его слова — их историю прочесть негде: "
  + noSource.join(", "));

const RULE_CAP = 700;
const tooLong = rules.filter((r) => r.text.length > RULE_CAP)
  .map((r) => r.num + " (" + r.text.length + ")");
assert.deepStrictEqual(tooLong, [],
  "эти правила длиннее " + RULE_CAP + " знаков — в них вернулась история."
  + " Здесь живёт правило, признак и номер урока; разбор — в docs/dev/LESSONS.md: "
  + tooLong.join(", "));

const rulesChars = rules.reduce((sum, r) => sum + r.text.length, 0);
const longest = rules.reduce((a, b) => (b.text.length > a.text.length ? b : a));

/* ---------- 6. объём называет прогон ---------- */

const sizes = ["docs/dev/Z3_EXCEPTIONS.md", "docs/dev/BROWSER_GATE.md", "docs/dev/archive/INDEX.md"]
  .concat(guideFiles).map((f) => [f, read(f).length]);

console.log("ok: читается целиком каждую сессию — CLAUDE.md " + claudeBytes + " байт ("
  + claude.length + " знаков, " + claude.split("\n").length + " строк) при бюджете " + CLAUDE_BUDGET + " байт");
console.log("ok: по событию: " + sizes.map((s) => s[0] + " " + s[1]).join(", "));
console.log("ok: путей в CLAUDE.md, docs/dev/RULES.md и docs/dev/guide/ " + seen.size + ", все ведут в существующие файлы; "
  + "ссылок на уроки " + usedLessons.size + " из " + haveLessons.size + ", все разрешаются; "
  + "переездов с двусторонней сверкой " + MOVED.length);
console.log("ok: правил " + rules.length + ", все в указателе RULES.md; в CLAUDE.md одной строкой — " + kept.length
  + "; полный текст в docs/dev/RULES.md — " + rulesChars + " знаков; самое длинное — "
  + longest.num + " на " + longest.text.length + " при пороге " + RULE_CAP);
