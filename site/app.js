"use strict";
const $ = id => document.getElementById(id);
const { parseReport, MAX_BYTES } = window.TestReportLens;
const examples = {
  junit: `<testsuites>
  <testsuite name="Orders"><testcase classname="Orders.Api" name="creates draft"/>
  <testcase classname="Orders.Api" name="rejects expired quote"><failure message="Expected HTTP 409; got HTTP 200."/></testcase>
  <testcase classname="Orders.Api" name="uses premium tax rules"><skipped/></testcase></testsuite>
  <testsuite name="Billing"><testcase classname="Billing.Worker" name="retries on slow queue"><error message="Timed out after two retries."/></testcase></testsuite>
  </testsuites>`,
  trx: `<TestRun xmlns="http://microsoft.com/schemas/VisualStudio/TeamTest/2010"><TestDefinitions>
  <UnitTest id="a"><TestMethod className="Catalog.ContractTests"/></UnitTest>
  <UnitTest id="b"><TestMethod className="Billing.InvoiceTests"/></UnitTest></TestDefinitions><Results>
  <UnitTestResult testId="a" testName="returns active products" outcome="Passed"/>
  <UnitTestResult testId="a" testName="returns retired product" outcome="NotExecuted"/>
  <UnitTestResult testId="b" testName="rejects duplicate invoice" outcome="Failed"><Output><ErrorInfo><Message>Expected DuplicateInvoiceError.</Message></ErrorInfo></Output></UnitTestResult>
  </Results></TestRun>`
};
let epoch = 0, current;
function element(tag, content) {
  const n = document.createElement(tag);
  n.textContent = content;
  return n;
}
function renderFailures() {
  const query = $("query").value.toLowerCase().trim();
  const matched = current.failures.filter(f => [f.suite, f.test, f.message].some(s => s.toLowerCase().includes(query)));
  const grouped = new Map();
  for (const failure of matched) {
    if (!grouped.has(failure.suite)) grouped.set(failure.suite, []);
    grouped.get(failure.suite).push(failure);
  }
  $("result-status").textContent = current.failures.length === 0 ? "No failures in this report."
    : `${matched.length} of ${current.failures.length} failures shown.`;
  const fragment = document.createDocumentFragment();
  for (const [suite, failures] of Array.from(grouped).sort(([a], [b]) => a.localeCompare(b)).slice(0, 100)) {
    const details = document.createElement("details");
    details.open = grouped.size <= 8;
    details.append(element("summary", `${suite} · ${failures.length}`));
    const list = document.createElement("ul");
    for (const f of failures.slice(0, 50)) {
      const item = element("li", "");
      item.append(element("strong", f.test), element("p", f.message));
      list.append(item);
    }
    details.append(list);
    if (failures.length > 50) details.append(element("p", "Showing the first 50. Search to narrow results."));
    fragment.append(details);
  }
  if (grouped.size > 100) fragment.append(element("p", "Showing the first 100 suites. Search to narrow results."));
  $("groups").replaceChildren(fragment);
}
function show(xml, source) {
  const next = parseReport(xml, new DOMParser());
  current = next;
  $("source").textContent = `${next.format} · ${source}`;
  const names = { passed: "Passed", failed: "Failed", skipped: "Skipped", other: "Other" };
  $("counts").replaceChildren(...Object.keys(names).map(k => {
    const div = document.createElement("div");
    div.append(element("dt", names[k]), element("dd", next.counts[k]));
    return div;
  }));
  $("query").value = "";
  renderFailures();
}
function showError(e) {
  $("error").hidden = !e;
  $("error").textContent = e ? e.message : "";
}
for (const key of Object.keys(examples)) {
  $(key).addEventListener("click", () => {
    epoch++; $("file").value = ""; showError(null);
    show(examples[key], "Synthetic example");
  });
}
$("file").addEventListener("change", async () => {
  const ticket = ++epoch, file = $("file").files[0];
  if (!file) return;
  showError(null);
  try {
    if (file.size > MAX_BYTES) throw new Error("Report exceeds the 2 MiB limit.");
    const raw = await file.arrayBuffer();
    const bytes = new Uint8Array(raw);
    const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le"
      : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
    const xml = new TextDecoder(encoding, { fatal: true }).decode(raw);
    if (ticket === epoch) show(xml, file.name);
  } catch (err) {
    if (ticket === epoch) showError(err instanceof TypeError ? new Error("Use a UTF‑8 or BOM-marked UTF‑16 report.") : err);
  }
});
$("query").addEventListener("input", renderFailures);
show(examples.junit, "Synthetic example");
