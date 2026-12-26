# Test Report Lens 2.0

![Test Report Lens wordmark](docs/wordmark.svg)

Investigate failed tests, compare runs and check quality thresholds in a static, local-first workspace. [Public site](https://grappepie.github.io/test-report-lens/) follows the deployed main branch.

## Browser

Run `python -m http.server 3151 --bind 127.0.0.1 --directory site` and open http://127.0.0.1:3151/. No build, account or remote assets required. English, Spanish, Japanese, Portuguese, French and German follow browser preferences. The language switch and theme remember explicit choices. Raw reports, code, technical identifiers and machine exports retain their original language.

1. Try the five simulated timelines or the two original XML examples. Select or drop files together to build a single run. Loading a new run resets the comparison. Invalid input leaves the previous results visible.
2. Open Failures for suite and pattern grouping. Pattern matching normalizes paths, dates and identifiers. Suggestions are heuristics. Tests searches names, suites and messages and filters by format, status, suite, time, category and instability. Select a case to inspect output and traces. Escape closes the drawer.
3. Use Compare to select a prior run, including multiple shards. History saves snapshots to IndexedDB only when requested. Save each run under the same project in chronological order, then open a saved run to analyze earlier runs or use a saved baseline with current data. Use separate projects for branches and environments. Export a project before clearing browser data. Import adds saved IDs atomically and rejects duplicates. History imports are limited to 64 MiB. Treat downloaded files and stored logs as sensitive. Review them before sharing.
4. Performance shows the slowest ten cases, suite sums, duration buckets and nearest-rank percentiles. Select bars to drill down. Integrations applies numeric gates, exports HTML, Markdown, JSON, CSV and YAML, and creates a bound Release Lane check from an imported report.

## Input contract

- JUnit XML testsuite/testsuites with concrete nested testcase entries. Failure/error takes precedence over skipped. Includes flakyFailure, flakyError, rerunFailure and rerunError markers. Class name falls back to suite name.
- .NET TRX TestRun maps UnitTestResult via TestMethod. Passed succeeds. Failed, Error, Timeout and Aborted fail. NotExecuted, Skipped, Inconclusive and NotRunnable are skipped. Other outcomes remain visible.
- NUnit test-run/test-results with test-case. xUnit.net assemblies/assembly with test records.
- Jest JSON testResults/assertionResults, Playwright JSON suites/specs/tests/results, Cypress via Mochawesome results/suites/tests and pytest via pytest-json-report tests with setup/call/teardown.
- UTF-8 or BOM-marked UTF-16. Each file and its UTF-8 representation must fit 2 MiB. Up to 64 files, 16 MiB per batch, 50,000 XML elements per file and 50,000 cases per run. DTD/entity declarations are rejected. Large expanded records are bounded. Case labels are capped at 4,096 characters, messages at 16,384 and traces/output at 32,768. Lists paginate at 50 rows. Framework versions and custom reporters can differ. Check summary warnings and compare representative reports before enforcing a policy.

Counts use concrete cases. A missing or empty report cannot pass. Pass rate uses passed / (passed + failed). Skips and unknown outcomes are separate. Unknown outcomes, detected incomplete data or no executed cases block quality approval. Duration totals sum reported case times, including parallel tests, and may differ from wall time. Missing timings stay unknown.

An exact format, suite and test name identifies a case. Keep paths and parameters stable. Duplicate identities are ambiguous. A newly introduced failing case can be both added and a new failure. Only an explicit pass fixes a failure. A potential flaky result requires a recovered retry or two changes between passed and failed across supplied runs. A single regression alone does not qualify. Historic timelines follow the order selected.

## CLI

Node 22 or later. Install with `npm ci --ignore-scripts`. Run `npm test`. Use `node cli.js` or link the checkout via `npm link` to use the executable name. Point directories at report files only. The reader descends into subdirectories and accepts .xml, .trx and .json files.

```sh
test-report-lens analyze results.xml
test-report-lens analyze reports/ --format markdown
test-report-lens compare previous.xml current.xml --config quality.yml
test-report-lens compare oldest/ previous/ current/ --format json --output result.json --summary summary.md
```

Formats are markdown, html, csv, json and summary. Summary contains numbers and gate names only. Exit codes are 0 for accepted, 1 for blocked, 2 for invalid input or configuration. Default minimum pass rate is 100%. Supplying a quality YAML replaces the default. See [quality.yml](quality.yml) for all five options. Enable only the thresholds you need. New failure gates require an overlapping baseline. Duration gates require timing data for every case. Total regression also requires identical case sets and a positive baseline duration. A missing required measurement blocks the check.

## GitHub Actions

The composite action runs on Ubuntu with Bash. Run it after producing reports. Example with this repository checked out under .github/test-report-lens alongside the application. Pin the checkout to your reviewed revision containing action.yml. For this repository itself use `uses: ./` after checkout.

```yaml
permissions:
  contents: read
  pull-requests: write
steps:
  - uses: actions/checkout@v4
  # Run project tests and retrieve the baseline here
  - uses: actions/checkout@v4
    with:
      repository: GrappePie/test-report-lens
      ref: YOUR_REVIEWED_COMMIT
      path: .github/test-report-lens
      persist-credentials: false
  - uses: ./.github/test-report-lens
    if: always()
    with:
      reports: reports/
      baseline: previous/
      config: quality.yml
      comment: 'true'
```

The job summary always uses aggregate metrics for valid reports. Commenting defaults to off and only targets same-repository pull requests. Remove the write permission when comments are disabled. Omit baseline and config for the default single-run check. Keep the trusted action and policy separate from untrusted report inputs. Pages uses .github/workflows/pages.yml and publishes only site/ after tests on main.

## Release Lane

```sh
node cli.js analyze reports/ --lane unit.json --name unit --service catalog-api --commit "$TESTED_COMMIT" --artifact "$TESTED_DIGEST"
```

Supply the tested 40-character lowercase commit and sha256: digest with 64 lowercase hex characters. The generated envelope contains one check. Merge that check into the matching candidate's checks array once, preserving other checks and genuine rollout and rollback evidence. Unrelated candidates must never be merged. A failing test or blocked quality rule yields a failed check. The web demo disables check export for synthetic runs. Binding values come from the operator or CI and are not signed proof.

## Development

Run `npm test` for legacy and new mappings, comparisons, limits, exports and CLI exit codes. See [design](DESIGN.md) and [validation](specs/001-diagnostics/quickstart.md).
