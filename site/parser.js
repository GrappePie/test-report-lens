"use strict";
(function (root) {
  const MAX_BYTES = 2 * 1024 * 1024,
    MAX_NODES = 50000;
  const clean = (x, max = 500) =>
    typeof x === "string" ? x.trim().slice(0, max) : "";
  const first = (n, key) =>
    Array.from(n?.children || []).find((c) => c.localName === key);
  const attr = (n, k) => n?.getAttribute(k);
  const txt = (n, k) => first(n, k)?.textContent || "";
  const join = (xs) => xs.filter(Boolean).join("\n");
  const number = (x) =>
    (typeof x === "number" || typeof x === "string") &&
    String(x).trim() !== "" &&
    Number.isFinite(+x) &&
    +x >= 0
      ? +x
      : null;
  const ms = (x) =>
    number(x) == null ? null : Math.round(+x * 1000000) / 1000;
  const sum = (xs) =>
    xs.length && xs.every((x) => x != null)
      ? xs.reduce((a, b) => a + b, 0)
      : null;
  function duration(t) {
    const a = /^(?:(\d+)\.)?(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(t);
    return a
      ? ms((+(a[1] || 0) * 24 + +a[2]) * 3600 + +a[3] * 60 + +a[4])
      : null;
  }
  function verdict(x) {
    x = String(x).toLowerCase();
    if (
      ["passed", "pass", "success", "expected", "flaky", "xfailed"].includes(x)
    )
      return "passed";
    if (
      [
        "failed",
        "fail",
        "failure",
        "error",
        "timeout",
        "timedout",
        "unexpected",
        "aborted",
        "interrupted",
        "xpassed",
      ].includes(x)
    )
      return "failed";
    if (
      [
        "skipped",
        "skip",
        "inconclusive",
        "notexecuted",
        "notrunnable",
        "todo",
        "pending",
        "ignored",
        "disabled",
        "excluded",
      ].includes(x)
    )
      return "skipped";
    return "other";
  }
  function decode(raw) {
    if (raw.byteLength > MAX_BYTES)
      throw Error("Report exceeds the 2 MiB limit.");
    const [a, b] = new Uint8Array(
      raw.buffer || raw,
      raw.byteOffset || 0,
      Math.min(2, raw.byteLength),
    );
    return new TextDecoder(
      a === 255 && b === 254
        ? "utf-16le"
        : a === 254 && b === 255
          ? "utf-16be"
          : "utf-8",
      { fatal: true },
    ).decode(raw);
  }
  function parseReport(xml, parser) {
    if (
      typeof xml !== "string" ||
      new TextEncoder().encode(xml).length > MAX_BYTES
    )
      throw Error("Report exceeds the 2 MiB limit.");
    let format,
      incomplete = false,
      budget = 0;
    const cases = [],
      failures = [],
      counts = { passed: 0, failed: 0, skipped: 0, other: 0 };
    function add(
      suite,
      test,
      status,
      time,
      message = "",
      trace = "",
      output = "",
      attempts = [],
      retries = 0,
    ) {
      if (!clean(test) || (time != null && !Number.isFinite(time)))
        incomplete = true;
      const row = {
        format,
        suite: clean(suite, 4096) || "(no suite)",
        test: clean(test, 4096) || "(unnamed test)",
        status,
        ms: time,
        message: clean(message, 16384),
        trace: clean(trace, 32768),
        output: clean(output, 32768),
        attempts,
        retries,
      };
      if (status === "failed" && !row.message)
        row.message = clean(trace, 800) || "No failure message supplied.";
      if (
        (budget += JSON.stringify(row).length) > 12 * MAX_BYTES ||
        cases.length >= MAX_NODES
      )
        throw Error("Report exceeds the 50,000-element limit.");
      counts[status]++;
      cases.push(row);
      if (status === "failed")
        failures.push({
          test: row.test,
          suite: row.suite,
          message: row.message.slice(0, 800),
        });
    }
    function totals(total, failed) {
      if (
        (total != null && +total !== cases.length) ||
        (failed != null && +failed !== counts.failed)
      )
        incomplete = true;
    }
    if (/^\s*\{/.test(xml)) {
      const j = JSON.parse(xml);
      if (Array.isArray(j.testResults)) {
        format = "Jest";
        for (const s of j.testResults) {
          if (
            s.testExecError ||
            (s.status === "failed" && !s.assertionResults?.length)
          )
            incomplete = true;
          for (const t of s.assertionResults) {
            const msg = join(t.failureMessages || []);
            add(
              [s.name, ...(t.ancestorTitles || [])].filter(Boolean).join(" › "),
              t.title || t.fullName,
              verdict(t.status),
              number(t.duration),
              msg.split("\n")[0],
              msg,
              s.console?.map((c) => c.message).join("\n"),
              (t.retryReasons || []).map((message) => ({
                status: "failed",
                message: clean(message),
              })),
              Math.max(
                0,
                (number(t.invocations) || 1) - 1,
                t.retryReasons?.length || 0,
              ),
            );
          }
        }
        totals(j.numTotalTests, j.numFailedTests);
        if (j.success === false && !counts.failed) incomplete = true;
      } else if (Array.isArray(j.suites)) {
        format = "Playwright";
        if (j.errors?.length) incomplete = true;
        function visit(s, path, depth = 0) {
          if (depth > 64) throw Error("Too deep");
          const names = [...path, s.title].filter(Boolean);
          for (const spec of s.specs || [])
            for (const t of spec.tests) {
              const attempts = t.results.map((r) => ({
                status: verdict(r.status),
                ms: number(r.duration),
                message: clean(
                  r.error?.message || r.errors?.[0]?.message,
                  4096,
                ),
                trace: clean(r.error?.stack || r.errors?.[0]?.stack, 8192),
                output: clean(
                  join(
                    [...(r.stdout || []), ...(r.stderr || [])].map(
                      (o) => o.text,
                    ),
                  ),
                  8192,
                ),
              }));
              const last = attempts.at(-1),
                error = attempts.find((a) => a.message) || last;
              if (!last || last.status === "other") incomplete = true;
              add(
                [...names, t.projectName || t.projectId]
                  .filter(Boolean)
                  .join(" › ") || spec.file,
                spec.title,
                verdict(t.status || last?.status),
                sum(attempts.map((a) => a.ms)),
                error?.message,
                error?.trace,
                join(attempts.map((a) => a.output)),
                attempts,
                Math.max(t.status === "flaky" ? 1 : 0, attempts.length - 1),
              );
            }
          for (const child of s.suites || []) visit(child, names, depth + 1);
        }
        visit(j, []);
        totals(null, j.stats?.unexpected);
      } else if (Array.isArray(j.results) && j.stats) {
        format = "Mochawesome";
        function visit(s, path, depth) {
          if (depth > 64) throw Error("Too deep");
          const name = [path, s.title].filter(Boolean).join(" › ") || s.file;
          if (
            [...(s.beforeHooks || []), ...(s.afterHooks || [])].some(
              (t) => t.fail,
            )
          )
            incomplete = true;
          for (const t of s.tests || [])
            add(
              name,
              t.title || t.fullTitle,
              verdict(
                t.skipped
                  ? "skipped"
                  : t.pending
                    ? "pending"
                    : t.state ||
                      (t.pass ? "passed" : t.fail ? "failed" : "other"),
              ),
              number(t.duration),
              t.err?.message,
              t.err?.stack,
              "",
              [],
              Math.max(0, (number(t.attempts) || 1) - 1),
            );
          for (const sub of s.suites || []) visit(sub, name, depth + 1);
        }
        for (const s of j.results) visit(s, "", 0);
        totals(j.stats.tests, j.stats.failures);
        if (j.stats.other) incomplete = true;
      } else if (Array.isArray(j.tests) || (j.summary && "exitcode" in j)) {
        format = "pytest";
        for (const t of j.tests || []) {
          const parts = t.nodeid.split("::"),
            name = parts.pop(),
            stages = [t.setup, t.call, t.teardown].filter(Boolean);
          const err = stages.find((s) => s.outcome === "failed") || t.call;
          add(
            parts.join("::"),
            name,
            verdict(t.outcome),
            sum(stages.map((s) => ms(s.duration))),
            err?.crash?.message || err?.longrepr,
            join(stages.map((s) => s.longrepr)),
            join(stages.flatMap((s) => [s.stdout, s.stderr])),
          );
        }
        totals(j.summary?.total);
        if (
          j.collectors?.some((s) => s.outcome === "failed") ||
          j.exitcode > 1 ||
          (j.exitcode === 1 && !counts.failed)
        )
          incomplete = true;
      } else throw Error("Unsupported report");
    } else {
      if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml))
        throw Error("DTD and entity declarations are not supported.");
      const doc = parser.parseFromString(xml, "application/xml"),
        r = doc.documentElement;
      const all = (k) => Array.from(doc.getElementsByTagNameNS("*", k));
      if (!r || all("parsererror").length)
        throw Error("This file is not well-formed XML.");
      if (doc.getElementsByTagName("*").length > MAX_NODES)
        throw Error("Report exceeds the 50,000-element limit.");
      const msg = (n) =>
        attr(n, "message") || txt(n, "message") || n?.textContent;
      if (["testsuite", "testsuites"].includes(r.localName)) {
        format = "JUnit";
        for (const s of all("testsuite")) {
          const before = cases.length,
            failedBefore = counts.failed;
          for (const t of s.children) {
            if (t.localName !== "testcase") continue;
            const f = first(t, "failure") || first(t, "error");
            const attempts = Array.from(t.children)
              .filter((c) => /^(flaky|rerun)(Failure|Error)$/.test(c.localName))
              .map((c) => ({
                status: "failed",
                message: clean(msg(c)),
                trace: clean(c.textContent, 8192),
              }));
            add(
              attr(t, "classname") || attr(s, "name"),
              attr(t, "name"),
              f ? "failed" : first(t, "skipped") ? "skipped" : "passed",
              ms(attr(t, "time")),
              msg(f) || attempts[0]?.message,
              f?.textContent,
              join([txt(t, "system-out"), txt(t, "system-err")]),
              attempts,
              attempts.length,
            );
          }
          if (!first(s, "testsuite")) {
            if (
              attr(s, "tests") != null &&
              +attr(s, "tests") !== cases.length - before
            )
              incomplete = true;
            if (
              +(attr(s, "failures") || 0) + +(attr(s, "errors") || 0) >
              counts.failed - failedBefore
            )
              incomplete = true;
          }
        }
        totals(attr(r, "tests"));
        if (
          +(attr(r, "failures") || 0) + +(attr(r, "errors") || 0) >
          counts.failed
        )
          incomplete = true;
      } else if (r.localName === "TestRun") {
        format = ".NET TRX";
        const classes = new Map(
          all("UnitTest").map((t) => [
            attr(t, "id"),
            attr(first(t, "TestMethod"), "className"),
          ]),
        );
        for (const t of all("UnitTestResult")) {
          const o = first(t, "Output"),
            err = first(o, "ErrorInfo");
          add(
            classes.get(attr(t, "testId")),
            attr(t, "testName"),
            verdict(attr(t, "outcome")),
            duration(attr(t, "duration")),
            txt(err, "Message"),
            txt(err, "StackTrace"),
            join([txt(o, "StdOut"), txt(o, "StdErr")]),
          );
        }
        const c = all("Counters")[0];
        totals(attr(c, "total"));
        if (
          +attr(c, "failed") > counts.failed ||
          (attr(all("ResultSummary")[0], "outcome") === "Failed" &&
            !counts.failed)
        )
          incomplete = true;
      } else if (
        ["test-run", "test-results", "assemblies", "assembly"].includes(
          r.localName,
        )
      ) {
        const n = r.localName.startsWith("test-");
        format = n ? "NUnit" : "xUnit";
        for (const t of all(n ? "test-case" : "test")) {
          const f = first(t, "failure");
          add(
            attr(t, "classname") ||
              attr(t, "type") ||
              attr(t.parentNode, "fullname") ||
              attr(t.parentNode, "name"),
            attr(t, "name") || attr(t, "fullname"),
            f ? "failed" : verdict(attr(t, "result")),
            ms(attr(t, "duration") ?? attr(t, "time")),
            txt(f, "message"),
            txt(f, "stack-trace"),
            txt(t, "output"),
          );
        }
        totals(attr(r, "total"));
        if (
          +attr(r, "failed") > counts.failed ||
          +attr(r, "failures") > counts.failed ||
          all("errors").some((s) => first(s, "error")) ||
          all("assembly").some((s) => +attr(s, "errors") > 0)
        )
          incomplete = true;
        if (!n)
          for (const assembly of all("assembly")) {
            const tests = Array.from(
              assembly.getElementsByTagNameNS("*", "test"),
            );
            if (
              (attr(assembly, "total") != null &&
                +attr(assembly, "total") !== tests.length) ||
              +attr(assembly, "failed") >
                tests.filter((t) => attr(t, "result") === "Fail").length
            )
              incomplete = true;
          }
      } else throw Error("Unsupported report");
    }
    return {
      format,
      counts,
      failures,
      cases,
      incomplete: incomplete || !cases.length,
    };
  }
  function merge(inputs, parser) {
    if (
      !inputs.length ||
      inputs.length > 64 ||
      inputs.reduce((n, i) => n + i.raw.byteLength, 0) > MAX_BYTES * 8
    )
      throw Error("Batch limit");
    const cases = [],
      formats = new Set();
    let incomplete = false;
    for (const { raw, name } of inputs) {
      const r = parseReport(decode(raw), parser);
      incomplete ||= r.incomplete;
      formats.add(r.format);
      for (const c of r.cases) cases.push({ ...c, file: clean(name) });
      if (cases.length > MAX_NODES) throw Error("Batch limit");
    }
    return {
      name: inputs.map((i) => i.name).join(", "),
      format: [...formats].join(" + "),
      cases,
      incomplete,
    };
  }
  const api = { parseReport, merge, MAX_BYTES };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TestReportLens = api;
})(globalThis);
