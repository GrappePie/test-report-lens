"use strict";
(function (root) {
  const MAX_BYTES = 2 * 1024 * 1024;
  const MAX_NODES = 50000;
  const suiteName = t => clean(t) || "(no suite)";
  function clean(t, max = 500) {
    return (typeof t === "string" ? t.trim() : "").slice(0, max);
  }
  function first(element, name) {
    return Array.from(element.children).find(n => n.localName === name);
  }
  function failureText(node) {
    return clean(node?.getAttribute("message"), 800) || clean(node?.textContent, 800) || "No failure message supplied.";
  }
  function parseReport(xml, parser) {
    if (typeof xml !== "string" || new TextEncoder().encode(xml).length > MAX_BYTES)
      throw new Error("Report exceeds the 2 MiB limit.");
    if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml))
      throw new Error("DTD and entity declarations are not supported.");
    const doc = parser.parseFromString(xml, "application/xml");
    if (!doc.documentElement || doc.getElementsByTagNameNS("*", "parsererror").length)
      throw new Error("This file is not well-formed XML.");
    const root = doc.documentElement;
    if (doc.getElementsByTagName("*").length > MAX_NODES)
      throw new Error("Report exceeds the 50,000-element limit.");
    const counts = { passed: 0, failed: 0, skipped: 0, other: 0 };
    const failures = [];
    const add = (status, test, suite, message) => {
      ++counts[status];
      if (status === "failed") failures.push({ test: clean(test) || "(unnamed test)", suite: suiteName(suite), message });
    };
    let format;
    if (["testsuite", "testsuites"].includes(root.localName)) {
      format = "JUnit";
      const suites = doc.getElementsByTagNameNS("*", "testsuite");
      for (const suite of suites) {
        for (const item of suite.children) {
          if (item.localName !== "testcase") continue;
          const failure = first(item, "failure") ?? first(item, "error");
          const status = failure ? "failed" : first(item, "skipped") ? "skipped" : "passed";
          add(status, item.getAttribute("name"), item.getAttribute("classname") || suite.getAttribute("name"),
              failure ? failureText(failure) : "");
        }
      }
    } else if (root.localName === "TestRun") {
      format = ".NET TRX";
      const classes = new Map();
      for (const definition of doc.getElementsByTagNameNS("*", "UnitTest")) {
        const id = definition.getAttribute("id");
        if (id) classes.set(id, first(definition, "TestMethod")?.getAttribute("className"));
      }
      for (const result of doc.getElementsByTagNameNS("*", "UnitTestResult")) {
        const outcome = (result.getAttribute("outcome") || "").toLowerCase();
        const status = outcome === "passed" ? "passed"
          : ["failed", "error", "timeout", "aborted"].includes(outcome) ? "failed"
          : ["notexecuted", "skipped", "inconclusive", "notrunnable"].includes(outcome) ? "skipped" : "other";
        const output = first(result, "Output");
        const errorInfo = output && first(output, "ErrorInfo");
        const message = errorInfo && first(errorInfo, "Message");
        add(status, result.getAttribute("testName"), classes.get(result.getAttribute("testId")),
            message ? failureText(message) : "No failure message supplied.");
      }
    } else {
      throw new Error("Unsupported report. Expected a JUnit testsuite/testsuites or .NET TRX TestRun root.");
    }
    return { format, counts, failures };
  }
  const api = { parseReport, MAX_BYTES };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TestReportLens = api;
})(typeof window === "object" ? window : undefined);
