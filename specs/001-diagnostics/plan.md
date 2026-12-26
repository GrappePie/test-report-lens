# Implementation Plan
## Summary
Extend the DOM-based parser with adapters, shared analysis and serializers. Preserve native DOMParser in Pages and use xmldom in Node.
## Technical Context
Plain JS, IndexedDB on request, Node 22+, YAML, composite GitHub Action, Release Lane JSON. No web dependencies.
## Constitution Check
Maintain current safeguards and classify unsupported data explicitly. Verify in Edge and Node. Only explicit saves persist reports.
## Project Structure
site contains adapters, analysis, scenarios, localization and presentation. Root contains CLI, action, tests, docs. See contracts and quickstart.
## Complexity Tracking
No backend or build step.
