# Shared property control browser gate

This isolated fixture renders the actual shared `MetaRow`, fields, `FormField`, linked action, and date-slot calendar. It reuses the Console Vite configuration, including the named breakpoint ordering plugin, and uses a separate cache at `node_modules/.vite-property-controls` and build directory under `output/property-controls-dist`. All values are local fixtures. The fixture makes no API requests.

Run from the repository root.

```sh
node node_modules/vite/bin/vite.js --config test/fixtures/property-controls/vite.config.ts
playwright-cli -s=property-controls open http://127.0.0.1:5196/test/fixtures/property-controls/index.html
playwright-cli -s=property-controls run-code --filename test/scripts/property-controls.browser-test.js
```

The browser gate checks content edges, control dimensions, and document overflow at 1440, 1024, 768, 481, 390, and 320 pixels in light and dark themes. It then checks generated visible-label association, mobile Select selected-option keyboard focus and access to the final option, and selected calendar month, deliberate browsing, equivalent Date instances, and changed external selection. Screenshots are written to `output/playwright/property-controls`; raw measurements are saved in browser localStorage as `property-control-matrix-final`.

An isolated production build and preview use the same entry:

```sh
node node_modules/vite/bin/vite.js build --config test/fixtures/property-controls/vite.config.ts
node node_modules/vite/bin/vite.js preview --config test/fixtures/property-controls/vite.config.ts --port 5196
```

This fixture gate complements the Console and Request browser checks; those checks establish behavior on actual product routes.

The production fixture build, isolated server, browser and cleanup are also available through `npm run test:browser -- property-controls`.
