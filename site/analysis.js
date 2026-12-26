"use strict";
(function (root) {
  const key = (c) => JSON.stringify([c.format, c.suite, c.test]);
  const statusNames = ["passed", "failed", "skipped", "other"];
  function group(rows, get) {
    const map = new Map();
    for (const c of rows) {
      const k = get(c);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(c);
    }
    return map;
  }
  function category(s) {
    if (/selector|locator|element|visible|click/i.test(s)) return "ui";
    if (/timeout|timed out|connection|econn|dns|socket/i.test(s))
      return "infra";
    if (/http|api|status code|unauthorized/i.test(s)) return "api";
    if (/assert|expected|equal|mismatch/i.test(s)) return "logic";
    return "other";
  }
  function signature(s) {
    return s
      .split("\n")[0]
      .replace(/\b\d{4}-\d\d-\d\d(?:T[\d:.Z+-]+)?/gi, "<date>")
      .replace(/(?:[a-z]:)?[\\/](?:[^\\/\s]+[\\/])+[^\s]*/gi, "<path>")
      .replace(
        /\b[a-f\d]{8}-[a-f\d-]{27,}\b|\b[a-f\d]{12,}\b|\b(?:id|request|order)[ :=#-]+\d+|\b\d{5,}\b/gi,
        "<id>",
      )
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }
  function metrics(run) {
    const counts = { passed: 0, failed: 0, skipped: 0, other: 0 },
      times = [];
    for (const c of run.cases) {
      counts[c.status]++;
      if (c.ms != null) times.push(c.ms);
    }
    times.sort((a, b) => a - b);
    const n = counts.passed + counts.failed;
    const pct = (p) => times[Math.ceil(p * times.length) - 1] ?? null;
    return {
      ...counts,
      rate: n ? (100 * counts.passed) / n : null,
      total: times.length ? times.reduce((a, b) => a + b, 0) : null,
      timed: times.length,
      max: times.at(-1) ?? null,
      p50: pct(0.5),
      p95: pct(0.95),
      p99: pct(0.99),
    };
  }
  function analyze(run, previous = []) {
    const baseline = previous.at(-1),
      base = baseline ? metrics(baseline) : null,
      stats = metrics(run);
    const maps = previous.map((r) => group(r.cases, key)),
      current = group(run.cases, key),
      prior = maps.at(-1);
    const missing = baseline?.cases.filter((c) => !current.has(key(c))) || [];
    const rows = run.cases.map((c) => {
      const id = key(c),
        ambiguous = current.get(id).length > 1 || prior?.get(id)?.length > 1;
      const series = maps.map((m, i) =>
        !previous[i].incomplete && m.get(id)?.length === 1
          ? m.get(id)[0]
          : null,
      );
      if (current.get(id).length > 1) series.fill(null);
      const old = series.at(-1);
      series.push(c);
      const observed = series.filter(
        (x) => x && ["passed", "failed"].includes(x.status),
      );
      const times = observed.flatMap((x) => (x.ms == null ? [] : [x.ms]));
      const passes = observed.filter((x) => x.status === "passed").length;
      let flips = 0;
      for (let i = 1; i < observed.length; i++)
        if (observed[i].status !== observed[i - 1].status) flips++;
      const flaky =
        flips >= 2 ||
        series.some((x) => x?.retries > 0 && x.status === "passed");
      const changes = [];
      if (baseline && !baseline.incomplete && !run.incomplete && !ambiguous) {
        if (!old) changes.push("added");
        if (c.status === "failed")
          changes.push(old?.status === "failed" ? "persistent" : "newFail");
        if (old?.status === "failed" && c.status === "passed")
          changes.push("fixed");
        if (old?.ms != null && c.ms != null && c.ms > old.ms)
          changes.push("slower");
      }
      return {
        ...c,
        mean: times.length
          ? times.reduce((a, b) => a + b, 0) / times.length
          : null,
        ambiguous: Boolean(ambiguous),
        changes,
        flaky,
        previousMs: old?.ms ?? null,
        series: series.map((x) => x?.status || null),
        rate: observed.length ? (passes * 100) / observed.length : null,
        category: category(c.message),
        pattern: signature(c.message),
      };
    });
    const ambiguous = rows.some((c) => c.ambiguous);
    const comparable =
      !!baseline &&
      !run.incomplete &&
      !baseline.incomplete &&
      !ambiguous &&
      rows.some((c) => prior.has(key(c)));
    return {
      demo: !!run.demo,
      name: run.name,
      format: run.format,
      incomplete: run.incomplete,
      stats,
      base,
      baseline: baseline?.name,
      comparable,
      ambiguous,
      rows,
      missing,
      flaky: rows.filter((c) => c.flaky).length,
      newFailures: comparable
        ? rows.filter((c) => c.changes.includes("newFail")).length
        : null,
    };
  }
  const rules = [
    "min_pass_rate",
    "max_new_failures",
    "max_flaky_tests",
    "max_test_duration_ms",
    "max_duration_regression_percent",
  ];
  function gates(a, quality = { min_pass_rate: 100 }) {
    if (!quality || typeof quality !== "object" || !Object.keys(quality).length)
      throw Error("Invalid quality");
    const s = a.stats,
      b = a.base;
    const values = [
      s.rate,
      a.comparable ? a.newFailures : null,
      a.flaky,
      s.timed === s.passed + s.failed + s.other + s.skipped ? s.max : null,
      a.comparable &&
      b.total > 0 &&
      b.timed === a.rows.length &&
      s.timed === a.rows.length &&
      !a.missing.length &&
      !a.rows.some((c) => c.changes.includes("added"))
        ? ((s.total - b.total) * 100) / b.total
        : null,
    ];
    const checks = Object.entries(quality).map(([name, limit]) => {
      const i = rules.indexOf(name),
        value = values[i];
      if (
        i < 0 ||
        !Number.isFinite(limit) ||
        limit < 0 ||
        (i === 0 && limit > 100) ||
        ([1, 2].includes(i) && !Number.isInteger(limit))
      )
        throw Error("Invalid threshold " + name);
      return {
        name,
        limit,
        value,
        passed: value != null && (i === 0 ? value >= limit : value <= limit),
      };
    });
    const complete = !a.incomplete && s.rate != null && !s.other;
    return {
      complete,
      checks,
      passed: complete && checks.every((c) => c.passed),
    };
  }
  function evidence(a, g, { service, commit, artifact, name }) {
    const token = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/;
    if (
      a.demo ||
      ![service, name].every((v) => typeof v === "string" && token.test(v)) ||
      !/^[0-9a-f]{40}$/.test(commit) ||
      !/^sha256:[0-9a-f]{64}$/.test(artifact)
    )
      throw Error("Invalid Release Lane binding");
    const binding = { service, commit, artifact };
    return {
      ...binding,
      checks: [
        {
          ...binding,
          name,
          status: g.passed && !a.stats.failed ? "passed" : "failed",
        },
      ],
    };
  }
  const esc = (x) =>
    String(x ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const csv = (x) =>
    '"' +
    String(x ?? "")
      .replace(/^(\s*[=+@-]|[\t\r\n])/, "'$1")
      .replaceAll('"', '""') +
    '"';
  function serialize(a, g, fmt) {
    const cols = [
      "format",
      "file",
      "suite",
      "test",
      "status",
      "ms",
      "retries",
      "flaky",
      "category",
      "message",
      "changes",
      "trace",
      "output",
    ];
    if (fmt === "json") return JSON.stringify({ ...a, quality: g }, null, 2);
    if (fmt === "csv")
      return [
        cols.join(","),
        ...a.rows.map((c) => cols.map((k) => csv(c[k])).join(",")),
      ].join("\r\n");
    const s = a.stats;
    const title = "Test Report Lens · " + (g.passed ? "PASS" : "BLOCKED");
    const summary = [
      ...statusNames.map((k) => k + " " + s[k]),
      "pass rate " + (s.rate == null ? "—" : s.rate.toFixed(2) + "%"),
      "flaky " + a.flaky,
      "new failures " + (a.newFailures ?? "—"),
      "missing " + a.missing.length,
      "Σ ms " + (s.total ?? "—"),
    ].join(" · ");
    const results = [
      !g.complete ? "Incomplete evidence" : "",
      ...g.checks.map((c) =>
        [
          c.passed ? "PASS" : "BLOCKED",
          c.name,
          c.value ?? "unknown",
          "limit",
          c.limit,
        ].join(" "),
      ),
    ].filter(Boolean);
    if (fmt === "summary" || fmt === "markdown") {
      const lines = [
        "## " + title,
        "",
        summary,
        "",
        ...results.map((x) => "- " + x),
      ];
      if (fmt === "markdown")
        for (const c of a.rows.filter((c) => c.status === "failed"))
          lines.push(
            "",
            "<pre>" +
              esc(c.suite + " / " + c.test + "\n" + c.message).replaceAll(
                "@",
                "&#64;",
              ) +
              "</pre>",
          );
      return lines.join("\n") + "\n";
    }
    if (fmt === "html")
      return (
        '<!doctype html><meta charset="utf-8"><title>' +
        title +
        "</title><style>body{background:#fffbf2;color:#251d17;margin:5%;font:1rem/1.6 system-ui;overflow-wrap:anywhere}h1{font:3rem Georgia;color:#982d1d}pre{white-space:pre-wrap}details{border-top:1px solid #c9aa90;padding:.5rem}</style><h1>" +
        title +
        "</h1><p>" +
        esc(summary) +
        "</p><pre>" +
        esc(results.join("\n")) +
        "</pre>" +
        a.rows
          .map(
            (c) =>
              "<details><summary>" +
              esc(
                [
                  c.status,
                  c.suite,
                  c.test,
                  c.ms != null ? c.ms + " ms" : "",
                ].join(" · "),
              ) +
              "</summary><pre>" +
              esc([c.message, c.trace, c.output].join("\n")) +
              "</pre></details>",
          )
          .join("")
      );
    throw Error("Unsupported export");
  }
  const api = {
    group,
    analyze,
    metrics,
    rules,
    gates,
    evidence,
    serialize,
    statusNames,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LensAnalysis = api;
})(globalThis);
