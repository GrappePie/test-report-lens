"use strict";
const $ = (id) => document.getElementById(id),
  B = $("body"),
  L = LensAnalysis;
const langs = ["en", "es", "ja", "pt", "fr", "de"];
let locale =
  navigator.languages
    .map((x) => x.split("-")[0])
    .find((x) => langs.includes(x)) || "en";
try {
  if (langs.includes(localStorage.lensLanguage))
    locale = localStorage.lensLanguage;
} catch {}
let dark = matchMedia("(prefers-color-scheme:dark)").matches;
try {
  if (localStorage.lensTheme) dark = localStorage.lensTheme === "dark";
} catch {}
function local(s) {
  const k = new Map([
    ["(no suite)", "unknownSuite"],
    ["(unnamed test)", "unnamed"],
    ["No failure message supplied.", "noMessage"],
  ]).get(s);
  return k ? t(k) : s;
}
const t = (k) =>
  Object.hasOwn(labels, k) ? labels[k][langs.indexOf(locale)] : k;
const num = (n) =>
  n == null ? "—" : n.toLocaleString(locale, { maximumFractionDigits: 2 });
const ms = (n) =>
  n == null ? "—" : n >= 1000 ? num(n / 1000) + " s" : num(n) + " ms";
const pct = (n) => (n == null ? "—" : num(n) + "%");
function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function btn(text, fn, cls) {
  const e = el("button", text, cls);
  e.onclick = fn;
  return e;
}
function field(title, input) {
  const label = el("label", title);
  label.append(input);
  return label;
}
function box(cls = "controls") {
  return el("div", null, cls);
}
const note = (s) => el("p", s, "note");
const heading = (s) => B.append(el("h3", s));
const line = (...items) => {
  const div = box("row");
  div.append(...items);
  return div;
};
function input(type, value = "") {
  const e = el("input");
  e.type = type;
  e.value = value;
  return e;
}
function select(title, entries) {
  const e = el("select");
  e.setAttribute("aria-label", title);
  for (const [k, v] of entries) e.add(new Option(v, k));
  return e;
}
function bar(label, val, max, display, onClick) {
  const e = btn("", onClick, "bar"),
    p = el("progress");
  p.max = max || 1;
  p.value = val || 0;
  e.append(el("span", label), p, el("span", display));
  return e;
}
function download(name, text) {
  const a = el("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "application/octet-stream" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
const views = [
  "overview",
  "failures",
  "tests",
  "compare",
  "flaky",
  "performance",
  "history",
  "integrations",
];
let current,
  previous = [],
  a,
  view = "overview",
  generation = 0,
  project = "QA",
  records = [],
  quality = { min_pass_rate: 100 };
function show(run, prev = [], target = "overview") {
  generation++;
  current = run;
  previous = prev;
  a = L.analyze(run, prev);
  $("error").hidden = true;
  $("file").value = "";
  go(target);
}
function go(next, filter = {}, focus = false) {
  view = next;
  render(filter);
  if (focus) $("report").focus();
}
function example(key) {
  if (examples[key])
    show(
      {
        ...TestReportLens.parseReport(examples[key], new DOMParser()),
        name: key === "junit" ? "JUnit" : "TRX",
        demo: true,
      },
      [],
      "failures",
    );
  else {
    const runs = scenario(key);
    show(runs.pop(), runs);
  }
}
function fail(message = "invalid") {
  $("error").hidden = false;
  $("error").textContent = t(message);
}
async function load(files, base = false) {
  if (!files.length) return;
  const ticket = ++generation;
  try {
    if (
      files.length > 64 ||
      files.some((f) => f.size > TestReportLens.MAX_BYTES) ||
      files.reduce((n, f) => n + f.size, 0) > 16 * 1024 * 1024
    )
      throw Error();
    const inputs = await Promise.all(
      Array.from(files, async (f) => ({
        name: f.name,
        raw: await f.arrayBuffer(),
      })),
    );
    if (ticket !== generation) return;
    const run = TestReportLens.merge(inputs, new DOMParser());
    if (base) show(current, [run], "compare");
    else show(run);
  } catch {
    if (ticket === generation) fail();
  }
}
$("file").onchange = (e) => load([...e.target.files]);
$("drop").ondragover = (e) => {
  e.preventDefault();
  $("drop").classList.add("over");
};
$("drop").ondragleave = () => $("drop").classList.remove("over");
$("drop").ondrop = (e) => {
  e.preventDefault();
  $("drop").classList.remove("over");
  load([...e.dataTransfer.files]);
};
$("lang").value = locale;
$("lang").onchange = (e) => {
  locale = e.target.value;
  try {
    localStorage.lensLanguage = locale;
  } catch {}
  render();
};
$("theme").onclick = () => {
  dark = !dark;
  try {
    localStorage.lensTheme = dark ? "dark" : "light";
  } catch {}
  theme();
};
function theme() {
  document.documentElement.toggleAttribute("data-dark", dark);
  $("theme").textContent = (dark ? "☀ " : "☾ ") + t(dark ? "light" : "dark");
}
const samplePanel = document.querySelector(".samples");
samplePanel.open = !matchMedia("(max-width:44rem)").matches;
for (const key of ["junit", "trx", ...Object.keys(scenarios)]) {
  const b = btn(key === "junit" ? "JUnit" : key === "trx" ? "TRX" : key, () =>
    example(key),
  );
  b.id = key;
  $("examples").append(b);
}
for (const key of views) {
  const b = btn("", () => go(key, {}, true));
  b.dataset.t = key;
  $("tabs").append(b);
}
function render(filter = {}) {
  if (!current) return;
  document.documentElement.lang = locale;
  theme();
  $("lang").setAttribute("aria-label", t("language"));
  document
    .querySelectorAll("[data-t]")
    .forEach((n) => (n.textContent = t(n.dataset.t)));
  for (const b of $("tabs").children)
    if (b.dataset.t === view) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  $("report-title").textContent = t(view);
  $("source").textContent = [
    current.demo ? t("demo") : "",
    current.format,
    current.name,
  ]
    .filter(Boolean)
    .join(" · ");
  $("warning").textContent = [
    (a.incomplete || previous.at(-1)?.incomplete) && t("incomplete"),
    (a.ambiguous || (a.base && !a.comparable)) && t("ambiguous"),
  ]
    .filter(Boolean)
    .join(" ");
  $("counts").replaceChildren(
    ...L.statusNames.map((k) => {
      const div = el("div");
      div.append(el("dt", t(k)), el("dd", num(a.stats[k])));
      return div;
    }),
  );
  B.replaceChildren();
  if (["tests", "failures", "flaky"].includes(view)) explore(filter);
  else if (view === "compare") compare(filter.change);
  else
    ({ overview, performance: timing, history: historyView, integrations })[
      view
    ]();
}
function drill(c) {
  const d = $("drawer"),
    title = el("h2", local(c.test));
  title.id = "case-title";
  d.replaceChildren(
    btn("× " + t("close"), () => d.close()),
    note([c.file, c.format, local(c.suite)].filter(Boolean).join(" · ")),
    title,
    el(
      "strong",
      [t(c.status), ms(c.ms), t("retry") + " " + c.retries].join(" · "),
      c.status,
    ),
  );
  if (c.series) {
    d.append(
      el("h3", t("history")),
      note(
        t("rate") +
          " · " +
          pct(c.rate) +
          " · " +
          t("mean") +
          " · " +
          ms(c.mean),
      ),
    );
    c.series.forEach((s, i) =>
      d.append(
        line(
          el("span", previous[i]?.name || current.name),
          el("strong", s ? t(s) : "—", s),
        ),
      ),
    );
  }
  if (c.message) d.append(el("pre", local(c.message)));
  const hint = {
    api: "hintApi",
    logic: "hintLogic",
    infra: "hintInfra",
    ui: "hintUi",
  }[c.category];
  if (hint) d.append(note(t(hint)));
  for (const k of ["trace", "output"])
    if (c[k]) d.append(el("h3", t(k)), el("pre", c[k]));
  if (c.attempts.length) d.append(el("h3", t("attempts")));
  c.attempts.forEach((x, i) =>
    d.append(
      el("h3", "#" + (i + 1) + " · " + t(x.status) + " · " + ms(x.ms)),
      el("pre", [x.message, x.trace, x.output].filter(Boolean).join("\n")),
    ),
  );
  d.showModal();
}
function overview() {
  const s = a.stats;
  // A native segmented chart keeps the proportions independent of inline styles.
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 1000 14");
  svg.setAttribute("width", "100%");
  let x = 0;
  for (const k of L.statusNames)
    if (s[k]) {
      const label = t(k) + " · " + s[k],
        open = () => go("tests", { status: k });
      const rect = document.createElementNS(svg.namespaceURI, "rect"),
        w = (1000 * s[k]) / a.rows.length;
      rect.setAttribute("x", x);
      rect.setAttribute("width", w);
      rect.setAttribute("height", 14);
      rect.setAttribute("class", k);
      rect.onclick = open;
      rect.setAttribute("role", "button");
      rect.setAttribute("tabindex", 0);
      rect.setAttribute("aria-label", label);
      rect.onkeydown = (e) => {
        if (["Enter", " "].includes(e.key)) {
          e.preventDefault();
          open();
        }
      };
      const title = document.createElementNS(svg.namespaceURI, "title");
      title.textContent = label;
      rect.append(title);
      svg.append(rect);
      x += w;
    }
  B.append(
    svg,
    line(
      el("strong", t("rate") + " · " + pct(s.rate)),
      btn(t("flaky") + " · " + a.flaky, () => go("flaky")),
      btn(t("total") + " · " + ms(s.total), () => go("performance")),
    ),
  );
  if (a.base) {
    heading(t("compare") + " · " + a.baseline);
    const links = box("actions");
    for (const k of ["newFail", "fixed", "persistent", "slower"])
      links.append(
        btn(
          t(k) + " · " + a.rows.filter((c) => c.changes.includes(k)).length,
          () => go("compare", { change: k }),
        ),
      );
    B.append(links);
  }
  heading(t("pattern"));
  const groups = [
    ...L.group(
      a.rows.filter((c) => c.status === "failed"),
      (c) => c.pattern,
    ),
  ].sort((x, y) => y[1].length - x[1].length);
  if (!groups.length) B.append(note(t(a.incomplete ? "incomplete" : "clean")));
  for (const [name, rows] of groups.slice(0, 5))
    B.append(
      bar(name, rows.length, s.failed, num(rows.length), () =>
        go("failures", { pattern: name }),
      ),
    );
  if (groups.length) B.append(btn(t("failures") + " ↗", () => go("failures")));
  slow();
}
function paged(rows, draw) {
  const container = box("pages");
  let page = 0;
  function update() {
    const start = page * 50,
      end = Math.min(start + 50, rows.length);
    const p = note(
      rows.length ? start + 1 + "–" + end + " / " + rows.length : t("none"),
    );
    if (["tests", "failures", "flaky"].includes(view)) p.id = "result-status";
    p.setAttribute("role", "status");
    container.replaceChildren(p);
    if (start)
      container.append(
        btn("← " + page, () => {
          page--;
          update();
        }),
      );
    if (end < rows.length)
      container.append(
        btn(page + 2 + " →", () => {
          page++;
          update();
        }),
      );
    const list = box("list");
    if (["tests", "failures", "flaky"].includes(view)) list.id = "groups";
    draw(rows.slice(start, end), list);
    container.append(list);
  }
  update();
  return container;
}
function explore(filter) {
  if (view === "flaky") B.append(note(t("flakyNote")));
  const controls = box(),
    query = input("search"),
    out = box("results"),
    fields = {};
  query.id = "query";
  query.placeholder = t("search");
  query.maxLength = 200;
  query.setAttribute("aria-label", t("search"));
  B.append(query, controls, out);
  const rows = a.rows.filter(
    (c) =>
      view === "tests" || (view === "flaky" ? c.flaky : c.status === "failed"),
  );
  function choice(k, options) {
    const e = select(t(k), [
      ["", t(k)],
      ...options.map((v) => [v, ["suite", "Format"].includes(k) ? v : t(v)]),
    ]);
    fields[k] = e;
    e.value = filter[k] || "";
    controls.append(e);
    e.onchange = update;
  }
  if (view !== "failures") choice("status", L.statusNames);
  choice("suite", [...new Set(rows.map((c) => c.suite))]);
  choice("Format", [...new Set(rows.map((c) => c.format))]);
  choice("category", ["api", "logic", "infra", "ui", "other"]);
  choice("duration", ["<100 ms", "100–999 ms", "≥1 s", "—"]);
  if (view === "tests") choice("flaky", ["flaky"]);
  const grouping = select(t("pattern"), [
    ["pattern", t("pattern")],
    ["suite", t("suite")],
  ]);
  if (view === "failures") {
    controls.append(grouping);
    grouping.onchange = update;
    if (!filter.pattern) grouping.value = "suite";
  }
  if (filter.pattern)
    controls.append(btn("× " + filter.pattern, () => go("failures")));
  query.oninput = update;
  function update() {
    const q = query.value.trim().toLowerCase(),
      values = Object.fromEntries(
        Object.entries(fields).map(([k, e]) => [k, e.value]),
      );
    const found = rows.filter(
      (c) =>
        (!q ||
          [c.suite, c.test, c.message].some((x) =>
            x.toLowerCase().includes(q),
          )) &&
        (!filter.pattern || filter.pattern === c.pattern) &&
        (!values.status || values.status === c.status) &&
        (!values.suite || values.suite === c.suite) &&
        (!values.Format || values.Format === c.format) &&
        (!values.category || values.category === c.category) &&
        (!values.flaky || c.flaky) &&
        (!values.duration ||
          values.duration ===
            (c.ms == null
              ? "—"
              : c.ms < 100
                ? "<100 ms"
                : c.ms < 1000
                  ? "100–999 ms"
                  : "≥1 s")),
    );
    const groups = L.group(found, (c) =>
      view === "failures" ? c[grouping.value] : c.suite,
    );
    out.replaceChildren(
      paged([...groups.values()].flat(), (page, list) => {
        for (const [key, items] of L.group(page, (c) =>
          view === "failures" ? c[grouping.value] : c.suite,
        )) {
          const d = el("details");
          d.open = groups.size <= 8;
          d.append(el("summary", local(key) + " · " + groups.get(key).length));
          const ul = el("ul");
          for (const c of items) {
            const li = el("li");
            li.append(
              btn(local(c.test), () => drill(c)),
              note(
                [
                  local(c.suite),
                  t(c.status),
                  ms(c.ms),
                  c.retries ? t("retry") + " " + c.retries : "",
                  c.flaky ? t("flaky") : "",
                  view === "flaky" ? pct(c.rate) : "",
                ]
                  .filter(Boolean)
                  .join(" · "),
              ),
            );
            if (c.message) li.append(el("p", local(c.message).slice(0, 800)));
            ul.append(li);
          }
          d.append(ul);
          list.append(d);
        }
      }),
    );
  }
  update();
}
function compare(change = "newFail") {
  const file = input("file");
  file.multiple = true;
  file.accept = ".xml,.trx,.json";
  file.id = "baseline";
  file.onchange = () => load([...file.files], true);
  B.append(field(t("baseline"), file));
  if (!a.base) {
    B.append(note(t("noBase")));
    return;
  }
  B.append(
    note(a.baseline + " → " + a.name),
    btn(t("clear"), () => show(current, [], "compare")),
  );
  const b = a.base,
    s = a.stats;
  for (const k of [...L.statusNames, "rate", "total"]) {
    const format = k === "rate" ? pct : k === "total" ? ms : num;
    const delta = s[k] != null && b[k] != null ? s[k] - b[k] : null;
    B.append(
      line(
        el("strong", t(k)),
        el("span", format(b[k]) + " → " + format(s[k])),
        el("small", (delta > 0 ? "+" : "") + format(delta)),
      ),
    );
  }
  for (const k of [
    "newFail",
    "fixed",
    "persistent",
    "added",
    "missing",
    "slower",
  ]) {
    const rows =
      k === "missing" ? a.missing : a.rows.filter((c) => c.changes.includes(k));
    const d = el("details");
    d.open = !!rows.length && k === change;
    d.append(el("summary", t(k) + " · " + rows.length));
    if (rows.length)
      d.append(
        paged(rows, (items, list) =>
          items.forEach((c) =>
            list.append(
              line(
                btn(c.suite + " / " + c.test, () => drill(c)),
                note(
                  k === "slower"
                    ? ms(c.previousMs) + " → " + ms(c.ms)
                    : t(c.status),
                ),
              ),
            ),
          ),
        ),
      );
    B.append(d);
  }
}
function slow() {
  const rows = a.rows
    .filter((c) => c.ms != null)
    .sort((x, y) => y.ms - x.ms)
    .slice(0, 10);
  if (rows.length) heading(t("slow") + " · " + rows.length);
  for (const c of rows)
    B.append(
      bar(c.suite + " / " + c.test, c.ms, a.stats.max, ms(c.ms), () =>
        drill(c),
      ),
    );
}
function trends(runs, open) {
  for (const k of ["rate", "total"]) {
    const stats = runs.map(L.metrics),
      max =
        k === "rate"
          ? 100
          : stats.reduce((n, s) => Math.max(n, s.total || 0), 0);
    heading(t(k));
    runs.forEach((r, i) =>
      B.append(
        bar(
          r.name,
          stats[i][k],
          max,
          (k === "rate" ? pct : ms)(stats[i][k]),
          () => open(i),
        ),
      ),
    );
  }
}
function timing() {
  const s = a.stats;
  B.append(note(t("timed") + " · " + s.timed + " / " + a.rows.length));
  if (!s.timed) {
    B.append(note(t("noTiming")));
    return;
  }
  B.append(
    line(
      ...["p50", "p95", "p99"].map((k) =>
        el("strong", k.toUpperCase() + " · " + ms(s[k])),
      ),
    ),
  );
  heading(t("distribution"));
  for (const [duration, count] of [
    ["<100 ms", a.rows.filter((c) => c.ms != null && c.ms < 100).length],
    ["100–999 ms", a.rows.filter((c) => c.ms >= 100 && c.ms < 1000).length],
    ["≥1 s", a.rows.filter((c) => c.ms >= 1000).length],
  ])
    B.append(
      bar(duration, count, s.timed, num(count), () =>
        go("tests", { duration }),
      ),
    );
  slow();
  heading(t("total") + " · " + t("suite"));
  const suites = [...L.group(a.rows, (c) => c.suite)]
    .map(([name, cases]) => [name, L.metrics({ cases }).total])
    .sort((x, y) => y[1] - x[1]);
  B.append(
    paged(suites, (items, list) =>
      items.forEach(([suite, n]) =>
        list.append(
          bar(suite, n, s.total, ms(n), () => go("tests", { suite })),
        ),
      ),
    ),
  );
  if (previous.length) {
    const runs = [...previous, current];
    trends(runs, (i) => show(runs[i], runs.slice(0, i), "performance"));
  }
}
async function historyView() {
  B.append(note(t("privacy")));
  const name = input("text", project);
  name.maxLength = 80;
  name.id = "project";
  const tools = box(),
    area = box("saved");
  tools.append(field(t("project"), name));
  B.append(tools, area);
  const refresh = async (fn) => {
    try {
      await fn();
      if (area.isConnected) render();
    } catch {
      fail("error");
    }
  };
  tools.append(
    btn(t("save"), () =>
      refresh(async () => {
        project = name.value.trim();
        await archive.save(project, current);
      }),
    ),
  );
  const upload = input("file");
  upload.accept = ".json";
  upload.onchange = () =>
    refresh(async () => {
      const f = upload.files[0];
      if (!f || f.size > 64 * 1024 * 1024) throw Error();
      const data = JSON.parse(await f.text());
      if (data.version !== 2) throw Error();
      await archive.add(data.records);
      project = data.records[0].project;
    });
  tools.append(field(t("import"), upload));
  try {
    records = await archive.list();
  } catch {
    fail("error");
    return;
  }
  if (!area.isConnected) return;
  const projects = [...new Set([...records.map((r) => r.project), project])];
  const pick = select(
    t("project"),
    projects.map((p) => [p, p]),
  );
  pick.value = project;
  pick.onchange = () => {
    project = pick.value;
    render();
  };
  tools.append(pick);
  const items = records.filter((r) => r.project === project);
  if (!items.length) {
    area.append(note(t("none")));
    return;
  }
  tools.append(
    btn(t("export") + " JSON", () =>
      download("history.json", JSON.stringify({ version: 2, records: items })),
    ),
  );
  const runs = items.map((r) => r.run);
  function open(i) {
    show(runs[i], runs.slice(0, i));
  }
  for (const [i, r] of items.entries()) {
    area.append(
      line(
        el("strong", r.run.name),
        note(new Date(r.date).toLocaleString(locale)),
        btn(t("restore"), () => open(i)),
        btn(t("baseline"), () =>
          show(current, runs.slice(0, i + 1), "compare"),
        ),
        btn(t("remove"), () => {
          if (confirm(t("remove") + " · " + r.run.name + "?"))
            refresh(() => archive.remove(r.id));
        }),
      ),
    );
  }
  trends(runs, open);
}
function integrations() {
  const g = L.gates(a, quality);
  heading(t("quality") + " · " + t(g.passed ? "accepted" : "blocked"));
  const controls = box(),
    fields = {};
  const keys = ["rate", "newFail", "flaky", "duration", "regression"];
  L.rules.forEach((name, i) => {
    const e = input("number", quality[name] ?? "");
    e.min = 0;
    e.step = [1, 2].includes(i) ? 1 : "any";
    if (i === 0) e.max = 100;
    e.title = name;
    e.id = name;
    fields[name] = e;
    controls.append(
      field(
        (i === 0 ? "≥ " : "≤ ") + t(keys[i]) + [" %", "", "", " ms", " % Σ"][i],
        e,
      ),
    );
  });
  controls.append(
    btn(t("apply"), () => {
      const next = Object.fromEntries(
        Object.entries(fields)
          .filter(([, e]) => e.value !== "")
          .map(([k, e]) => [k, +e.value]),
      );
      try {
        L.gates(a, next);
        quality = next;
        $("error").hidden = true;
        render();
      } catch {
        fail("error");
      }
    }),
  );
  B.append(controls);
  if (!g.complete) B.append(note(t("incomplete")));
  for (const c of g.checks)
    B.append(
      line(
        el("strong", t(keys[L.rules.indexOf(c.name)])),
        el("span", num(c.value) + " / " + num(c.limit)),
        el("span", t(c.passed ? "accepted" : "blocked")),
      ),
    );
  const actions = box("actions");
  heading(t("export"));
  B.append(note(t("privacy")), actions);
  for (const fmt of ["html", "markdown", "csv", "json"])
    actions.append(
      btn(fmt.toUpperCase(), () =>
        download(
          "test-report." + (fmt === "markdown" ? "md" : fmt),
          L.serialize(a, g, fmt),
        ),
      ),
    );
  const yaml =
    "quality:\n" +
    Object.entries(quality)
      .map(([k, v]) => "  " + k + ": " + v)
      .join("\n");
  actions.append(btn("YAML", () => download("quality.yml", yaml)));
  heading("Release Lane");
  B.append(note(t("binding")));
  const binding = {},
    form = box();
  for (const k of ["service", "name", "commit", "artifact"]) {
    const e = input("text");
    e.placeholder = {
      service: "catalog-api",
      name: "unit",
      commit: "Git SHA · 40",
      artifact: "sha256:…",
    }[k];
    e.id = k;
    binding[k] = e;
    form.append(field(t(k === "name" ? "check" : k), e));
  }
  if (current.demo) form.replaceChildren(note(t("demoWarning")));
  else
    form.append(
      btn(t("export") + " JSON", () => {
        try {
          const data = L.evidence(
            a,
            g,
            Object.fromEntries(
              Object.entries(binding).map(([k, v]) => [k, v.value.trim()]),
            ),
          );
          download("release-lane.json", JSON.stringify(data, null, 2));
          $("error").hidden = true;
        } catch {
          fail("error");
        }
      }),
    );
  B.append(form);
  heading("CLI · GitHub Actions");
  B.append(
    el(
      "pre",
      "npm ci\nnode cli.js analyze reports/\nnode cli.js compare base/ reports/ --config quality.yml\n\n" +
        yaml +
        "\n\n- uses: ./.github/test-report-lens\n  with:\n    reports: reports/\n    baseline: base/\n    config: quality.yml",
    ),
  );
}
example("E-commerce API");
