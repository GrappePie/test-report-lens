# Test Report Lens

![Test Report Lens wordmark](docs/wordmark.svg)

**[Open the live report reader](https://grappepie.github.io/test-report-lens/)**

Read the failures, not the whole XML file. Test Report Lens groups failing tests by suite and brings their messages forward in a local, searchable report. JUnit and .NET TRX are supported.

Open index.html from a static server (for example, run `python -m http.server 8000 --directory site` here and visit `http://localhost:8000/`). The two synthetic examples show counts, suite groupings and searchable failure details. Import a local report with the file picker; the tool has no backend, network calls, persistent storage or external dependencies.

Supported input:
- JUnit XML: root testsuite/testsuites; concrete testcase entries, including nested suites. A direct failure or error element marks failure; otherwise skipped marks skipped, and remaining cases count as passed. Group by testcase classname, falling back to suite name. Aggregate attributes are not used.
- .NET TRX: root TestRun, namespace prefix independent; UnitTestResult entries and matching UnitTest/TestMethod class names. Passed → passed; Failed/Error/Timeout/Aborted → failed; NotExecuted/Skipped/Inconclusive/NotRunnable → skipped; remaining outcomes → Other. The summary uses Output/ErrorInfo/Message; stack traces and stdout are not displayed.
- UTF-8 or BOM-marked UTF-16. Limits: 2 MiB, 50,000 XML elements. DTD/entity declarations rejected. Messages are shortened to 800 characters; the rendered list displays at most 100 suites with up to 50 matching failures each. Search before interpreting limits.

Static files are in the site/ directory. In GitHub Pages settings, choose GitHub Actions to publish that directory. Test locally: `node --test parser.test.js`. This suite uses DOM-shape doubles to test mapping and explicit guards; it is not a browser integration test. Manual browser smoke: switch between both examples, search "duplicate" in TRX, import malformed XML and confirm old results stay visible, and tab through controls at desktop and narrow widths.
