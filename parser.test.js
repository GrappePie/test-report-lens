"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseReport, MAX_BYTES } = require("./site/parser.js");

// Purpose-built DOM stubs for mapping and rejection paths, not XML parser emulation.
function node(localName, attrs = {}, children = [], textContent = "") {
  return { localName, children, textContent, getAttribute: k => attrs[k] ?? null };
}
function dom(root, countOverride) {
  function flatten(n) { return [n, ...n.children.flatMap(flatten)]; }
  const all = flatten(root);
  return { parseFromString: () => ({
    documentElement: root,
    getElementsByTagName: () => countOverride ? { length: countOverride } : all,
    getElementsByTagNameNS: (_, name) => all.filter(n => n.localName === name)
  }) };
}
test("JUnit counts concrete cases, not declared totals, and groups nested cases once", () => {
  const root = node("testsuite", {name:"root", tests:"999"}, [
    node("testcase", {name:"top"}),
    node("testsuite", {name:"nested"}, [
      node("testcase", {name:"failed", classname:"Data.Service"}, [
        node("failure", {message:"<img src=x>"}), node("skipped")
      ]),
      node("testcase", {name:"ignored"}, [node("skipped")])
    ])
  ]);
  const report = parseReport("<synthetic/>", dom(root));
  assert.deepEqual(report.counts, {passed:1, failed:1, skipped:1, other:0});
  assert.deepEqual(report.failures, [{test:"failed",suite:"Data.Service",message:"<img src=x>"}]);
});
test("TRX resolves class names, counts explicit outcomes, and preserves unknowns", () => {
  const result = (outcome, children) => node("UnitTestResult",{testId:"x",testName:outcome,outcome},children);
  const root = node("TestRun", {}, [
    node("UnitTest",{id:"x"},[node("TestMethod",{className:"Billing.Tests"})]),
    result("Passed"), result("NotExecuted"), result("Warning"),
    result("Timeout",[node("Output",{},[node("ErrorInfo",{},[node("Message",{},[],"timed out")])])])
  ].map(n => ({...n, children:n.children ?? []})));
  const report = parseReport("<synthetic/>", dom(root));
  assert.deepEqual(report.counts, {passed:1, failed:1, skipped:1, other:1});
  assert.deepEqual(report.failures, [{test:"Timeout",suite:"Billing.Tests",message:"timed out"}]);
});
test("rejects declarations and over-limit bytes before creating a document", () => {
  const noParse = {parseFromString:()=>assert.fail("should not parse")};
  assert.throws(()=>parseReport('<!DOCTYPE testsuite SYSTEM "https://example.invalid/payload"><testsuite/>', noParse), /DTD/);
  assert.throws(()=>parseReport("<!ENTITY x 'foo'><testsuite/>", noParse), /entity declarations/);
  assert.throws(()=>parseReport("a".repeat(MAX_BYTES + 1), noParse), /2 MiB/);
});
test("rejects malformed/unsupported documents and too many elements", () => {
  assert.throws(()=>parseReport("<broken", dom(node("parsererror"))), /well-formed/);
  assert.throws(()=>parseReport("<unknown/>", dom(node("unknown"))), /Unsupported/);
  assert.throws(()=>parseReport("<testsuite/>", dom(node("testsuite"),50001)), /50,000/);
});
