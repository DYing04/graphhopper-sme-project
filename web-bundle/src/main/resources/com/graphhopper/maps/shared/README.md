# Shared style for the demo pages

One look for the three demo pages (Isochrone, Map Matching, Public Transport). Dark mode follows the
device setting. Please do not change these files in your own branch: ask the owner of `b1-shared`, so
all three pages stay the same.

## Add it to a page

The files are served at `/maps/shared/`. From a page in `maps/<page>/`:

```html
<link rel="stylesheet" href="../shared/demo.css">
<script src="../shared/demo.js"></script>
```

## CSS classes (`demo.css`)

| Class | Use it for |
|---|---|
| `gh-panel` | The box with the inputs. At the top left on a laptop, along the bottom on a phone (700px wide or less). |
| `gh-title` | The page title inside the panel. |
| `gh-hint` | A short grey help line under the title. |
| `gh-field` | Wraps one `<label class="gh-label">` and one input, label above input. |
| `gh-input`, `gh-select` | Text, number and select inputs. |
| `gh-group` | A `<fieldset>` of checkboxes or radio buttons; put the group name in its `<legend>`. |
| `gh-check` | A `<label>` that wraps one checkbox or radio button and its text. |
| `gh-button` | A normal button. Add `gh-button--primary` for the one main action on the page. |
| `gh-status` | An empty `<div class="gh-status" role="status">` for loading and error messages. |

Colours come from the `--gh-*` variables at the top of `demo.css`. Use those instead of new colour
values, so dark mode keeps working.

## JavaScript helpers (`demo.js`)

`demo.js` defines one global object, `GHDemo`. It needs no library.

| Function | What it does |
|---|---|
| `GHDemo.showLoading(statusEl, text)` | Shows a spinner and `text` (default "Loading…"). |
| `GHDemo.showError(statusEl, text)` | Shows `text` as an error that screen readers announce. |
| `GHDemo.showInfo(statusEl, text)` | Shows a grey note. |
| `GHDemo.clearStatus(statusEl)` | Hides the status line. |
| `GHDemo.fetchJson(url)` | Like `fetch(url).then(r => r.json())`, but a failed request throws an `Error` with GraphHopper's own message (for example "Point 0 is out of bounds"). |
| `GHDemo.fetchChecked(url)` | The same, but returns the response, for answers that are not JSON (such as CSV). |
| `GHDemo.serverUrl(path)` | A full URL on the same server with the page's own `http:` or `https:`, for libraries that need a full URL. |

**Vue or React pages:** keep the `gh-status` element outside the part that Vue or React renders (for
example just after the Vue form, inside the same `gh-panel`). Vue and React replace the elements they
control, so a status element inside them is lost and its messages never show.

Example:

```js
var status = document.getElementById('status');
GHDemo.showLoading(status, 'Calculating…');
GHDemo.fetchJson('/route?point=43.73,7.42&point=43.74,7.43&profile=car')
    .then(function (json) { GHDemo.clearStatus(status); /* draw json */ })
    .catch(function (e) { GHDemo.showError(status, 'Could not calculate the route: ' + e.message); });
```
