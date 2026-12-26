# Routing regression report (A2)

Generate a standalone report with Node.js 18 or later. From the repository root:

```sh
node tools/route-report/generate.mjs core/target/results.json route-report.html
```

Open the generated HTML directly in a browser. It embeds its data, styling and
JavaScript and requests no external resources. The maps plot the supplied
coordinates on a common scale for each before/after pair and mark the start and
finish. They have no street tiles.

Use optional third and fourth arguments to label the baseline and candidate.
For example, append `v0-baseline hppc-trial` when rendering the original HPPC
trial. A3 can retain the generated HTML as an artifact after a passing or failing
route test.

## Input from A1

- The root has `checked`, `same`, `changed` and `routes`. The generator checks
  the totals against the routes' `same` and `changed` statuses.
- Each route has a name, vehicle, status, test messages in `changes`, and up to
  three numbered `choices`. The report shows the test messages so details such
  as instruction and weight changes remain visible.
- Each choice has a `before` and `after` value. Each is either `null` or contains
  distance in metres, time in milliseconds, and points in latitude, longitude,
  elevation order. The maps use latitude and longitude. Deltas are candidate
  minus baseline and appear only when the choice has data on both sides.

Use `tools/route-report/sample-results.json` as input for a four-route
illustration. It follows the A1 format and adds `sample: true` so the report labels
the data as illustrative.
