Run npm ci and npm test. Serve site on localhost. Load examples, inspect traces and comparison, save and restore a project, switch locales and themes. Check README examples against the CLI.

## Local validation · 2026-12-26

- Node 24 on Windows passed all 11 tests including four legacy mappings and eight input families with representative synthetic fixtures.
- Edge desktop and 320 CSS pixel emulation checked eight routes in en, es, ja, pt, fr and de. Spanish screenshots reviewed in both themes. Exercised comparisons, case drawer, retry detection, incomplete input, pagination through 120 failures, search, invalid input retention, downloads and saved project round trip. No external request observed during multi-file, storage and export test.
- Ran the composite action shell locally under Git Bash with two files and the sample thresholds. Confirmed summary generation. Hosted runner and actual PR comment remain untested.
- Verified exported check against sibling Release Lane catalog-ready fixture. Complete evidence toggled ready/blocked with passing/failing reports. Check alone remained blocked.
- No publication or physical mobile device testing.
