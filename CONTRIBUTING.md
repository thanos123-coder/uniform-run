# Contributing

Run the offline sample before proposing changes. Describe the affected decision and include a minimal fictional example with a verifiable expected outcome.

Use Node.js 22 or newer. No packages need to be installed. Keep engine.mjs pure and self-contained. Add domain checks to engine.test.mjs and input boundary checks to workspace.test.mjs. Update product.json, scenario.json and REPORT.md when changing field names, assumptions or limitations. Avoid network calls, hidden storage and nondeterminism.

Run `npm run build` then `npm test`. Open the rebuilt index.html and check keyboard interaction, CSV import, result downloads and narrow layouts. Include generated files with your pull request. Never edit the generated page by hand. Keep each change focused and explain any effect on older workspaces.
