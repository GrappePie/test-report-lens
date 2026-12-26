# Test intelligence
## User Scenarios & Testing
### US1 Diagnose (P1)
QA loads one or many files and drills from pattern or suite to original trace, output and attempts. A 120-failure input exposes all 120. Incomplete totals warn.
### US2 Compare (P1)
An engineer loads a baseline, distinguishes new, fixed, persistent, added, missing and slower cases, investigates retries or alternating results and optionally saves, restores, transfers or deletes project history.
### US3 Automate (P2)
A CI owner applies configurable thresholds, exports reports, adds a PR summary and supplies bound checks to Release Lane. Missing required evidence blocks approval.
### Edge cases
Reject malformed, oversized or unsupported files. Avoid inferring instability from skipped cases or ambiguous IDs.
## Requirements
### Functional requirements
F1 Preserve XML support and add NUnit, xUnit, Jest, Playwright, Mochawesome and pytest. Group similar messages and suggest causes.
F2 Eight responsive views with search, filters, charts, five scenarios plus original examples, light/dark, keyboard and six portfolio locales. Show top ten, suite sums, distribution, percentiles and trends.
F3 Compare and save locally by choice. Provide CLI, gates, JSON/CSV/HTML/Markdown, Actions, PR and Release Lane handoff.
### Key entities
Project, run, case, attempt, threshold, check.
## Success Criteria
All eight formats tested, six languages fit mobile, no upload, legacy tests pass, CI differentiates invalid, blocked and passing results. Real Release Lane accepts generated evidence.
## Assumptions
English machine output. Explicit baseline and project selection determine comparability. Publication separate.
