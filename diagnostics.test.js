"use strict";
const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { DOMParser } = require("@xmldom/xmldom");
const { parseReport, merge } = require("./site/parser");
const { analyze, gates, evidence, serialize } = require("./site/analysis");
const parse = (x) =>
  parseReport(typeof x === "string" ? x : JSON.stringify(x), new DOMParser());
const run = (tag = "", time = "1", n = "checkout") =>
  parse(
    '<testsuite name="cart"><testcase name="' +
      n +
      '" time="' +
      time +
      '">' +
      tag +
      "</testcase></testsuite>",
  );
const fail = '<failure message="Timeout request 12345">Trace</failure>';
test("XML formats, trace, console, durations and retries", () => {
  const r = run(
    '<flakyFailure message="timeout"/><system-out>log</system-out>',
  );
  assert.equal(r.cases[0].output, "log");
  assert.equal(analyze(r).flaky, 1);
  const trx = parse(
    '<TestRun><UnitTestResult testName="login" outcome="Timeout" duration="00:00:01.2510000"><Output><ErrorInfo><StackTrace>trace</StackTrace></ErrorInfo></Output></UnitTestResult></TestRun>',
  );
  assert.equal(trx.cases[0].trace, "trace");
  assert.equal(trx.cases[0].ms, 1251);
  for (const [format, xml] of [
    [
      "NUnit",
      '<test-run><test-case name="A" result="Failed" duration="1.2"><failure><message>no</message></failure></test-case></test-run>',
    ],
    [
      "xUnit",
      '<assemblies><assembly><collection><test type="A" name="b" result="Fail" time="1.2"><failure><message>no</message></failure></test></collection></assembly></assemblies>',
    ],
  ]) {
    const r = parse(xml);
    assert.equal(r.format, format);
    assert.equal(r.cases[0].message, "no");
    assert.equal(r.cases[0].ms, 1200);
    assert.equal(r.counts.failed, 1);
  }
});
test("Jest, Playwright, Mochawesome and pytest native JSON", () => {
  const inputs = [
    [
      "Jest",
      {
        testResults: [
          {
            name: "foo",
            assertionResults: [
              {
                title: "login",
                status: "failed",
                failureMessages: ["network"],
                duration: 50,
              },
            ],
          },
        ],
      },
    ],
    [
      "Playwright",
      {
        suites: [
          {
            title: "a",
            suites: [
              {
                specs: [
                  {
                    title: "cart",
                    tests: [
                      {
                        projectName: "edge",
                        status: "flaky",
                        results: [
                          {
                            status: "failed",
                            duration: 20,
                            error: { message: "network" },
                          },
                          { status: "passed", duration: 30 },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
    [
      "Mochawesome",
      {
        stats: { tests: 1 },
        results: [
          {
            suites: [
              {
                tests: [
                  {
                    state: "failed",
                    title: "test",
                    duration: 50,
                    err: { message: "network" },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
    [
      "pytest",
      {
        tests: [
          {
            nodeid: "unit.py::test[3]",
            outcome: "failed",
            setup: { duration: 0.01 },
            call: {
              duration: 0.04,
              outcome: "failed",
              crash: { message: "network" },
            },
          },
        ],
      },
    ],
  ];
  for (const [name, data] of inputs) {
    const r = parse(data);
    assert.equal(r.format, name);
    assert.equal(r.cases[0].ms, 50);
    assert.equal(r.cases[0].message, "network");
    assert.equal(analyze(r).flaky, name === "Playwright" ? 1 : 0);
  }
});
test("UTF-16, multi-file, no silent 50-row truncation", () => {
  const raw = Buffer.from(
    "\ufeff<testsuite>" +
      Array.from(
        { length: 60 },
        (_, i) => '<testcase name="' + i + '">' + fail + "</testcase>",
      ).join("") +
      "</testsuite>",
    "utf16le",
  );
  const r = merge(
    [
      { raw, name: "1" },
      { raw, name: "2" },
    ],
    new DOMParser(),
  );
  const a = analyze(r, [run()]);
  assert.equal(a.stats.failed, 120);
  assert(a.ambiguous);
  assert(!a.comparable);
  assert.equal(a.rows[0].category, "infra");
  assert.equal(a.rows[0].pattern, "timeout <id>");
});
test("incomplete or missing evidence cannot pass", () => {
  for (const r of [
    parse('<testsuite tests="8" failures="2"/>'),
    run("<skipped/>"),
    parse({ summary: { total: 2 }, exitcode: 0 }),
  ])
    assert(!gates(analyze(r)).passed);
  assert(!gates(analyze(run()), { max_new_failures: 0 }).passed);
  assert(!gates(analyze(run("", "")), { max_test_duration_ms: 0 }).passed);
  assert.throws(() => gates(analyze(run()), { min_pass_rate: 101 }));
});
test("comparison, changes and flakiness require evidence", () => {
  const a = analyze(run(fail, "2"), [run(fail), run()]);
  assert.equal(a.flaky, 1);
  assert.deepEqual(a.rows[0].changes, ["newFail", "slower"]);
  assert.equal(a.stats.p95, 2000);
  assert(!gates(a, { max_duration_regression_percent: 20 }).passed);
  assert.equal(analyze(run(), [run(fail)]).flaky, 0);
  assert.deepEqual(analyze(run(), [run(fail)]).rows[0].changes, ["fixed"]);
  assert.deepEqual(analyze(run(fail), [run(fail)]).rows[0].changes, [
    "persistent",
  ]);
  const b = analyze(run("", "1", "new"), [run()]);
  assert.equal(b.missing.length, 1);
  assert.deepEqual(b.rows[0].changes, ["added"]);
});
test("exports escape report data and Release Lane requires explicit binding", () => {
  const a = analyze(run(fail, "1", "=SUM(1)&lt;script&gt;")),
    g = gates(a);
  assert(!serialize(a, g, "html").includes("<script>"));
  assert(serialize(a, g, "csv").includes("'=SUM"));
  assert(!serialize(a, g, "summary").includes("SUM"));
  assert.throws(() => evidence(a, g, {}));
  const binding = {
    name: "unit",
    service: "catalog-api",
    commit: "1234567890".repeat(4),
    artifact: "sha256:" + "0123456789abcdef".repeat(4),
  };
  assert.equal(evidence(a, g, binding).checks[0].status, "failed");
});
test("CLI returns 0/1/2 and emits summaries", (t) => {
  const fs = require("node:fs"),
    os = require("node:os"),
    path = require("node:path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lens-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const cli = (...args) =>
    require("node:child_process").spawnSync(
      process.execPath,
      ["cli.js", ...args],
      { encoding: "utf8" },
    );
  const f = path.join(dir, "r.xml"),
    summary = path.join(dir, "summary.md");
  fs.writeFileSync(f, '<testsuite><testcase name="A" time="1"/></testsuite>');
  assert.equal(
    cli("compare", f, f, "--config", "quality.yml", "--summary", summary)
      .status,
    0,
  );
  assert.match(fs.readFileSync(summary, "utf8"), /PASS/);
  fs.writeFileSync(
    f,
    '<testsuite><testcase name="B"><failure/></testcase></testsuite>',
  );
  assert.equal(cli("analyze", dir).status, 1);
  fs.writeFileSync(f, "<broken>");
  assert.equal(cli("analyze", f).status, 2);
});
