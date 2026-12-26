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
  </Results></TestRun>`,
};
const scenarios = {
  "E-commerce API": [
    "Checkout",
    "process payment",
    "Expected HTTP 201, got HTTP 502",
  ],
  "Authentication Service": [
    "Session",
    "refresh token",
    "HTTP 401 Unauthorized",
  ],
  "Frontend E2E": ["Cart", "submit order", "Element #confirm not visible"],
  "Microservices Pipeline": [
    "Gateway",
    "connect to inventory",
    "Connection timeout",
  ],
  "Healthy Build": ["Catalog", "load product", ""],
};
function scenario(name) {
  const [suite, action, reason] = scenarios[name];
  return Array.from({ length: 5 }, (_, i) => {
    let xml = "<testsuites>";
    for (const section of [suite, "Contract", "Storage"]) {
      xml += '<testsuite name="' + section + '">';
      for (let n = 1; n <= 12; n++) {
        if (i === 4 && reason && n === 12 && section === "Storage") continue;
        if (i < 4 && reason && n === 11 && section === "Storage") continue;
        const fail =
          reason &&
          ((n === 1 &&
            (section === suite || (i === 4 && section === "Contract"))) ||
            (n === 2 && section === suite && i % 2) ||
            (n === 3 && i === 3));
        const retry = reason && i === 4 && n === 2 && section === suite;
        const seconds =
          ((n * 57 + (n % 4 === 0 ? i * 11 : (4 - i) * 6)) *
            (section === suite ? 3 : 1) +
            (n === 1 && i === 4 && reason ? 2500 : 0)) /
          1000;
        xml +=
          '<testcase name="' +
          (section === suite
            ? action
            : section === "Contract"
              ? "validate schema"
              : "read cache") +
          " [" +
          n +
          ']" time="' +
          seconds +
          '">';
        if (fail || retry) {
          const tag = fail ? "failure" : "flakyFailure";
          xml +=
            "<" +
            tag +
            ' message="' +
            reason +
            " · request " +
            (71000 + n + i) +
            '">' +
            reason +
            "\n    at " +
            section +
            ".run (tests/" +
            section +
            ".ts:42:8)</" +
            tag +
            "><system-out>GET /v1/items/" +
            n +
            " · " +
            seconds +
            "s</system-out>";
        }
        xml += "</testcase>";
      }
      xml += "</testsuite>";
    }
    return {
      ...TestReportLens.parseReport(xml + "</testsuites>", new DOMParser()),
      name: name + " #" + (i + 1),
      demo: true,
    };
  });
}
