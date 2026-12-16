# Story Steps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let people make a dated, step-by-step map story in Studio and let readers step through it anywhere a globe works.

**Architecture:** The scene gets an optional `story` field. One pure function, `resolveStep`, turns a scene and a step number into the map to draw; the viewer and Studio both use it. The store always holds the story as written, the controller holds the current step, and Studio changes stories only through pure functions in `src/story/edit.js`.

**Tech Stack:** Plain JavaScript (ES modules), Three.js 0.183, `node --test`, jsdom, esbuild, Playwright for browser checks. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-15-story-steps-design.md` (approved 2026-12-16). Read it with this plan. Where this plan says "my call", the spec left the point open.

## Before starting

- The plan builds on work that isn't committed yet: BUG46, BUG39d/e, `tests/helpers/mountViewer.js`, `src/scene/visibility.js` and the spec. Commit that first.
- Work on branch `feature/story-steps` in its own worktree. Other sessions pull into the main checkout.

## Global Constraints

- The scene stays at `version: 1`. Scenes without a story behave exactly as today, and `story` is absent from their output, not `null`.
- All existing examples and tests pass unchanged. Where a task must change an existing test, it says so.
- **Index or number:** an *index* starts at 0 and is what every internal function takes and returns: `resolveStep`, the controller, the `step` option of `setScene`, everything in `edit.js` (including the lists from `laterSteps` and `affectedSteps`) and Studio. A *number* starts at 1 and exists only in `goToStep`, `getStoryState().number` and text people read.
- Zoom in the format is always the globe's own scale, 0.3 to 2.7.
- Step text never accepts HTML and is never inserted as markup.
- JavaScript's `Date` never parses story dates.
- Studio has no rules of its own about what a step shows. It calls `resolveStep`.
- Reader-facing words exist in English, German, French and Italian. Other languages fall back to English.
- Tests come first. Every task ends with `npm run check` passing and an atomic commit that names each path.
- Bugs get a unique id in `BUGFIXES.md` and in a comment in their test. Take the next free number on `main` and on open branches.
- Never edit `.env`, `CLAUDE.md`, `AGENT.md` or `AGENTS.md`. Never delete a file without asking the user. Scripts go in `tools/`.
- Don't name AI tools in code comments or commit messages, and add no co-author line.
- User docs use plain words for non-technical readers.
- A task that readers or authors will notice adds its line to `RELEASE_NOTES.md`. Re-read that file and `BUGFIXES.md` right before editing, since other sessions write to them too.

## Review Focus

Inputs the spec implies but doesn't spell out, most likely first. Each has a test in the task named.

1. Typing in the card while Studio is open: the letter "m" must be typed, not switch to the marker tool (Task 11).
2. Clicking Next five times quickly: the globe ends on the exact state of the last step, with no marker left half-way (Task 7).
3. A route or marker that crosses the date line: it glides the short way round (Task 7).
4. An edit, a theme change or undo at step 7: the reader or author stays at step 7 and the view doesn't jump (Tasks 5 and 10).
5. Removing a data source that steps cite, or renaming its id: the story stays valid (Task 9).

## File Structure

| File | Responsibility |
|---|---|
| `src/scene/entities.js` (new) | Normalise and check one marker, path, arc or region. Moved out of `schema.js` so a changed item can be checked alone. |
| `src/story/dates.js` (new) | Read, sort and write story dates; understand typed dates |
| `src/story/format.js` (new) | Normalise and check the `story` field |
| `src/story/resolve.js` (new) | `resolveStep`: scene + step → map |
| `src/story/edit.js` (new) | Every change to a story, as pure functions |
| `src/story/view.js` (new) | Zoom conversion and framing |
| `src/story/text.js` (new) | Step text → page elements; safe links |
| `src/components/readingCard.js` (new) | The card, for readers and for editing |
| `studio/components/storyStrip.js` (new) | The step strip |
| `tools/convert-midway.mjs`, `tools/check-story.mjs` (new) | Midway conversion; browser acceptance run |
| `src/scene/schema.js`, `store.js`, `src/controller/globeController.js`, `src/components/globi-viewer.js`, both renderers, `studio/app.js` | Wiring |

---

# Phase 1: The format

### Task 1: Check one item on its own

**Files:** Create `src/scene/entities.js`, `tests/entities.test.js`. Modify `src/scene/schema.js` (normalisers at lines 40–165, item loops in `validateScene`), `src/renderer/attributionManager.js:257`, `studio/components/dataSourceEditor.js`.

**Interfaces:**
- Produces: `ITEM_KINDS = ['markers', 'paths', 'arcs', 'regions']`; `normalizeEntity(kind, item)`; `validateEntity(kind, item, pointer, errors, { dataSourceIds, raw })`; `fieldsOf(kind) → Set<string>`, the fields the format knows, with `visible` and `visibility` included. `ID_PATTERN` is exported from here.
- Produces in `src/story/text.js`: `safeHttpUrl(url) → string | null`, which returns the address only for `http:` and `https:`.

- [ ] **Step 1: Write the failing tests**

```js
test('a single item is checked with its own pointer', () => {
  const errors = [];
  const item = normalizeEntity('markers', { id: 'a', lat: 200, lon: 0 });
  validateEntity('markers', item, 'x.y', errors, { dataSourceIds: new Set() });
  assert.deepEqual(errors, ['x.y.lat must be within [-90, 90]']);
});
test('a source without a link is valid', () => {
  const scene = { version: 1, dataSources: [{ id: 'b', name: 'A book', shortName: 'Book' }] };
  assert.equal(validateScene(scene).valid, true);
});
test('only web addresses become links', () => {
  assert.equal(safeHttpUrl('https://example.org/a'), 'https://example.org/a');
  for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:1', 'data:text/html,x', '', undefined]) assert.equal(safeHttpUrl(bad), null);
});
```

In `tests/attribution-manager.test.js` add: a source with `url: ''` or `url: 'javascript:alert(1)'` produces no `.attribution-link`.

- [ ] **Step 2:** Run `node --test tests/entities.test.js`. Expected: fails, module missing.
- [ ] **Step 3:** Move the code, keep every existing error text, make `url` optional, use `safeHttpUrl` in the attribution panel. Log the `javascript:` link as a bug. Label the Studio field "URL (optional)".
- [ ] **Step 4:** Run `npm run check`. Expected: all pass, `tests/schema.test.js` unchanged.
- [ ] **Step 5:** Commit `refactor: check scene items one at a time, allow sources without a link`.

### Task 2: Dates

**Files:** Create `src/story/dates.js`, `tests/story/dates.test.js`.

**Interfaces:**
- Produces: `parseStoryDate(text) → { year, month?, day?, hour?, minute?, from, to } | null`. `year` is the historian's number with `bc: true` for BC. `from` and `to` are sortable numbers for the first and last moment the text covers; each value lies below the next year's number.
- Produces: `formatStoryDate(date, locale) → string`, where `date` is `{ start, end?, approximate?, label? }`.
- Produces: `readTypedDate(text) → { date: { start, approximate? } } | { choices: [start, start] } | { label: text }`.

- [ ] **Step 1: Write the failing tests**

```js
const p = parseStoryDate;
// reading
for (const ok of ['1942', '1942-06', '1942-06-04', '1942-06-04T10:22', '218 BC', '0218-08 BC', '10000 BC', '1700-02-29']) assert.ok(p(ok), ok);
for (const bad of ['0', '0 BC', '-217', '1942-13', '1942-02-30', '1942-06-04T25:00', '4 June 1942', 'BC', '', null]) assert.equal(p(bad), null, String(bad));
// order
assert.ok(p('218 BC').from < p('217 BC').from && p('1 BC').to < p('1').from);
assert.ok(p('0218-03 BC').from < p('0218-08 BC').from);
assert.ok(p('1942').from <= p('1942-06').from && p('1942-06').to <= p('1942').to);
// writing: [date, en, de, fr, it]
[{ start: '1942-06-04' }, '4 June 1942', '4. Juni 1942', '4 juin 1942', '4 giugno 1942']
[{ start: '1942-06-01' }, '1 June 1942', '1. Juni 1942', '1er juin 1942', '1 giugno 1942']
[{ start: '1942-06-04T10:22' }, '4 June 1942, 10:22', '4. Juni 1942, 10:22', '4 juin 1942, 10:22', '4 giugno 1942, 10:22']
[{ start: '218 BC' }, '218 BC', '218 v. Chr.', '218 av. J.-C.', '218 a.C.']
[{ start: '1200', approximate: true }, 'c. 1200', 'um 1200', 'vers 1200', 'circa 1200']
[{ start: '218 BC', end: '201 BC' }, '218–201 BC', '218–201 v. Chr.', '218–201 av. J.-C.', '218–201 a.C.']
[{ start: '1942-06-04T10:22', end: '1942-06-04T12:05' }, '4 June 1942, 10:22–12:05', '4. Juni 1942, 10:22–12:05', '4 juin 1942, 10:22–12:05', '4 giugno 1942, 10:22–12:05']   // same day: only the time repeats
[{ start: '1942-06-04', end: '1942-06-05' }, '4 June 1942 – 5 June 1942', '4. Juni 1942 – 5. Juni 1942', '4 juin 1942 – 5 juin 1942', '4 giugno 1942 – 5 giugno 1942']   // anything else: written out twice
// label wins in its language; an unknown language falls back to English
assert.equal(formatStoryDate({ start: '218 BC', label: { en: 'Second Punic War' } }, 'ja'), 'Second Punic War');
// typing
assert.deepEqual(readTypedDate('4 June 1942'), { date: { start: '1942-06-04' } });
assert.deepEqual(readTypedDate('June 1942'), { date: { start: '1942-06' } });
assert.deepEqual(readTypedDate('c. 1200'), { date: { start: '1200', approximate: true } });
assert.deepEqual(readTypedDate('218 BC'), { date: { start: '218 BC' } });
assert.deepEqual(readTypedDate('4/6/1942'), { choices: ['1942-06-04', '1942-04-06'] });
assert.deepEqual(readTypedDate('the long winter'), { label: 'the long winter' });
```

Also cover: `readTypedDate` with `June 4, 1942`, `4 June 1942 10:22`, `4.6.1942` (day first), `25/6/1942` (only one reading, so no choice), `BCE`, `v. Chr.`, `AD 79`, month names in all four languages, and every format `formatStoryDate` writes for a single date.

- [ ] **Step 2:** Run the file. Expected: fails, module missing.
- [ ] **Step 3:** Implement. Month names are a table in the file. 29 February is valid in every fourth year, because dates are taken as written in either calendar.
- [ ] **Step 4:** Run the file, then `npm run check`. Expected: pass.
- [ ] **Step 5:** Commit `feat(story): read, sort and write historical dates`.

### Task 3: The story field and the rules

**Files:** Create `src/story/format.js`, `src/story/resolve.js`, `tests/story/format.test.js`, `tests/story/resolve.test.js`. Modify `src/scene/schema.js` (`normalizeScene`, `validateScene`), `src/index.js` (export `resolveStep`, `formatStoryDate`).

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces: `normalizeStory(story)`, `validateStory(rawStory, scene, errors, warnings)`. `validateScene` now returns `{ valid, errors, warnings, scene }`.
- Produces: `resolveStep(scene, index) → scene`. It has no `story`, contains **all** items with their current values, and carries `visible: false` on the ones this step doesn't show. Item order is the shared order. The input is never modified. `index` is clamped. A scene without a story is returned as it is.

Decisions: `normalizeStory` keeps unknown ids and wrong values, so validation can name them. An unknown field inside `change` is an error, because it would otherwise vanish silently. `resolveStep` runs changed items through `normalizeEntity` and recalculates label clusters with `clusterMarkers`.

- [ ] **Step 1: Write the failing tests.** Use the spec's JSON example as `EXAMPLE`, and `const shown = (scene, i) => ITEM_KINDS.flatMap((k) => shownEntities(resolveStep(scene, i)[k])).map((e) => e.id)`.

```js
assert.deepEqual(shown(EXAMPLE, 0), ['midway', 'akagi']);
assert.deepEqual(shown(EXAMPLE, 1), ['midway', 'akagi', 'yorktown', 'strike-1']);
const akagi = resolveStep(EXAMPLE, 1).markers.find((m) => m.id === 'akagi');
assert.deepEqual([akagi.lat, akagi.lon, akagi.color], [30.5, -178.6, '#9ca3af']);
assert.equal(EXAMPLE.markers[1].lat, 33.2, 'the shared list is untouched');
```

One test each for these rules:
  - `showOnce` is gone in the next step.
  - `fresh` keeps `always` and hides the rest; an item shown again after it keeps its earlier changes.
  - An id in both `hide` and `show` of one step is shown.
  - `change.name: { de: 'X' }` keeps the English name; `change.points` replaces the whole list.
  - `visible: false` in the shared list wins over `show`, `showOnce` and `always`.
  - `visibility` ranges have no effect, and are still there in the output.
  - A hidden marker never joins a label cluster.

Validation, exact messages:

```
story.steps[3].show: there is no item called "akagii"
story.always: there is no item called "x"
story.steps[0].sourceIds: there is no source called "x"
story.steps[1].id: duplicate step id "departure"
story.steps[0].date.start: can't read "June 1942"; write it like 1942, 1942-06, 1942-06-04, 1942-06-04T10:22 or 218 BC
story.steps[0].date.end: is before the start
story.steps[1].change.akagi.lat must be within [-90, 90]
story.steps[1].change.akagi: unknown field "colour"
story.steps[1].change.akagi: "visible" can't be changed here; use show or hide
story.steps[0].camera.zoom must be within [0.3, 2.7]
story.steps must contain at least one step
```

Warnings, exact messages: `item "x" is never shown by any step`, and `story.steps[4].date: is earlier than the step before it`. The second one only fires when the whole date lies before the previous one, so `1942` after `1942-06` doesn't warn.

- [ ] **Step 2:** Run `node --test tests/story/`. Expected: fails.
- [ ] **Step 3:** Implement. Order within a step: `fresh`, `hide`, `show`, `change`, and `showOnce` for the last step only.
- [ ] **Step 4:** Add a timing test: 100 steps, 500 items, 20 changes per step; `resolveStep(scene, 99)` takes under 100 ms. Run `npm run check`. Expected: pass.
- [ ] **Step 5:** Commit `feat(story): add the story field and work out each step`.

### Task 4: Nothing lost, and editing functions that know the story

**Files:** Create `src/story/edit.js` (first part), `tests/story/roundtrip.test.js`, `tests/story/edit-items.test.js`. Modify `src/scene/store.js`, `src/accessibility/agentInterface.js`.

**Interfaces:**
- Produces: `syncStoryToItems(previousScene, nextScene) → scene`. Items that are new in `nextScene` go into `story.always`, unless the story already mentions them. Removed items disappear from `always`, `show`, `hide`, `showOnce` and `change`. Without a story it returns `nextScene`.
- `SceneStore.setMarkers/setPaths/setArcs/setRegions/upsert*` use it. So do the agent API's add and remove functions, which keep calling `viewer.setScene`.

- [ ] **Step 1: Write the failing tests.** With `EXAMPLE`: the `story` is deep-equal after `setScene` → `exportScene`; after `exportSceneToJSON` → `importSceneFromJSON`; after `writeScene` → `readScene` from `studio/state/sessionTransfer.js`, also above 4 MB, where it's compressed. A scene without a story has no `story` key after `normalizeScene`. Adding a marker puts it in `always`; removing `akagi` leaves a valid scene with no mention of it.
- [ ] **Step 2:** Run both files. Expected: the round trips pass already from Task 3; the editing tests fail.
- [ ] **Step 3:** Implement. **Step 4:** Run `npm run check`. Expected: pass.
- [ ] **Step 5:** Commit `feat(story): keep stories valid when items are added or removed`.

---

# Phase 2: Reading a story

### Task 5: The viewer knows the current step

**Files:** Modify `src/controller/globeController.js`, `src/components/globi-viewer.js` (the `sceneChange` handler at line 843, `setScene`, `#buildVisibleScene`, `openStudio`), `src/accessibility/agentInterface.js`, `src/io/llmsTxt.js:125`, `studio/studioOverlay.js` (`_captureView`, `_restoreView`). Create `tests/story/viewer-steps.test.js`.

**Interfaces:**
- Controller: `getShownScene()` returns the resolved step, or the scene itself without a story. `setStep(idOrIndex)`, `getStep() → index | null`.
- Viewer: `goToStep(idOrNumber)`, where the number is the one on the card, so 1 is the first step; `nextStep()`, `previousStep()`; all three return `getStoryState()`. `getStoryState() → null | { id, number, total, date, title, text }`, with the last three as the reader sees them.
- Viewer: `setScene(scene, { step, keepView } = {})`. `step` is an id, an index or `'keep'`. The default is index 0, shown at once in its own view. `keepView: true` leaves the camera alone.
- Event `storyStepChange`, detail is `getStoryState()`. It isn't sent by `setScene`.
- The agent API gets the same four functions, listed in `AGENT_MANIFEST` and in the `llms.txt` action line.

Two kinds of reader, and mixing them up is the main risk:

| Uses the story as written | Uses `getShownScene()` |
|---|---|
| `exportScene`, `getScene`, `sceneChange`, `globi.scene()`, "Export full scene", opening Studio | both renderers, legend, search, marker and time filter, `#updateAttribution`, `describeView`, `formatLlmsTxt`, `applyHostAttributes`, `globi.visible/describe/llmsTxt`, "Export visible" |

Text outputs and "Export visible" also drop the hidden items, so "3 of 40 markers" can't give away later steps.

- [ ] **Step 1: Write the failing tests** with `mountViewer()` from `tests/helpers/mountViewer.js`:

```js
viewer.setScene(EXAMPLE);
assert.equal(viewer.getStoryState().number, 1);
assert.deepEqual(shownEntities(globe.scene.markers).map((m) => m.id), ['midway', 'akagi']);
assert.equal(globe.camera.centerLat, 32);
viewer.nextStep();
assert.deepEqual(viewer.exportScene().story, normalizeScene(EXAMPLE).story, 'export stays as written');
assert.equal(viewer.nextStep().number, 2, 'stops at the end');
viewer.setTheme('grayscale-flat');
viewer.globi.addMarker({ name: 'New', lat: 0, lon: 0 });
assert.equal(viewer.getStoryState().number, 2, 'edits stay on the step');
```

Also: `goToStep('nope')` and `goToStep(99)` change nothing. `viewer.globi.llmsTxt()` at step 1 doesn't contain "Yorktown". The legend follows the step. `keepView` leaves `globe.camera` unchanged. `StudioOverlay` open and close keep the step and the story. A mounted viewer without a story returns `null` and sends no event.

- [ ] **Step 2:** Run the file. Expected: fails, `getStoryState` missing.
- [ ] **Step 3:** Implement. Split the long `sceneChange` handler into one method that refreshes everything visible from `getShownScene()`, and call it on scene and step changes. `setTheme`, `setPlanet`, `setViewerUi`, the `language` attribute and the agent API pass `step: 'keep', keepView: true`. After a step change, apply the active search again. `openStudio` adds `_storyStep` next to `_cameraState`.
- [ ] **Step 4:** Run `npm run check`. Expected: pass. **Step 5:** Commit `feat(story): step through a story in the viewer`.

### Task 6: One zoom number for globe and flat map

**Files:** Create `src/story/view.js`, `tests/story/view.test.js`. Modify both renderers, `globeController.js` (`setProjection`, `flyTo`).

**Interfaces:**
- Produces: `coveredAngle(distance, share = 1)`, `globeZoomToFlat(zoom)`, `flatZoomToGlobe(zoom)`, `fitZoom(zoom, share)`, `unfitZoom(zoom, share)`, `freeShare({ width, height, left, bottom }) → number`.
- Renderers: `setViewInsets({ left, bottom })` in page pixels moves the centre into the free space. `flyTo(target, options)` on the flat map also accepts `options.zoom`; today it ignores it.
- Viewer, for Studio: `getAuthorView() → { lat, lon, zoom }`, the current view as it would be saved, whatever the projection and card.

The formulas, checked numerically (camera distance `d = 3 / zoom`, `T = 22.5°`):

```js
// half the angle of the earth that the author's frame covers, seen in share s of the height
function coveredAngle(d, s = 1) {
  const t = Math.atan(s * Math.tan(T));
  return d * Math.sin(t) < 1 ? Math.asin(d * Math.sin(t)) - t : Math.acos(1 / d);
}
globeZoomToFlat = (zoom) => Math.PI / coveredAngle(3 / zoom);
// fitZoom: whole frame on the earth
a = coveredAngle(d); fitted = Math.cos(a) + Math.sin(a) / (s * Math.tan(T));
// fitZoom: frame reaches past the edge (d * sin T >= 1)
fitted = Math.sqrt(1 + (d * d - 1) / (s * s));   // then zoom = 3 / fitted, limited to 0.3–2.7
```

`flatZoomToGlobe` and `unfitZoom` are their inverses. `freeShare` is `min(width − left, height − bottom) / height`, at most 1. On the flat map, the fitted zoom is `globeZoomToFlat(zoom) × share × height / min(width, height)`.

- [ ] **Step 1: Write the failing tests** (tolerance 0.01 unless given)

```js
near(globeZoomToFlat(2.7), 67.58, 0.1); near(globeZoomToFlat(1), 2.55); near(globeZoomToFlat(0.3), 2.14);
near(2 * coveredAngle(3 / 2.7) * 6371, 592, 2);             // "about 600 km"
near(fitZoom(2.7, 0.6), 2.53); near(fitZoom(1, 0.5), 0.522);
for (const z of [0.8, 1, 1.1, 1.2, 1.8, 2.7]) for (const s of [1, 0.6, 0.5]) near(unfitZoom(fitZoom(z, s), s), z);
near(flatZoomToGlobe(1), 0.3);                              // shows more than any globe view can
```

Flat map renderer: with `setViewInsets({ left: 300, bottom: 0 })`, the centre point lies at `left + (width − left) / 2`, and `screenToLatLon` of that pixel returns the centre. `flyTo({ lat, lon }, { zoom: 5 })` sets zoom 5. Switching projection at a story step keeps the same area in both directions; without a story, the zoom behaves as today.

- [ ] **Step 2:** Run. Expected: fails. **Step 3:** Implement. On the globe use `camera.setViewOffset`; `captureScreenshot` must clear it while capturing and restore it after.
- [ ] **Step 4:** Run `npm run check`. Expected: pass. **Step 5:** Commit `feat(story): show the same area on globe and flat map`.

### Task 7: Motion

**Files:** Modify `src/renderer/markerManager.js`, `calloutManager.js`, `threeGlobeRenderer.js`, `flatMapRenderer.js`, `arcPathManager.js`, `globi-viewer.js`. Create `src/story/glide.js`, `tests/story/glide.test.js`.

**Interfaces:**
- Both renderers: `moveMarkers(positions: Map<id, { lat, lon, alt }>)` moves markers and their labels without rebuilding the scene.
- `glideBetween(fromScene, toScene) → { ids, at(progress) → Map }`: markers shown in both steps whose position differs, moved along the great circle with the camera's easing.
- `renderScene(scene, { settled: Set<id> })`: arcs and paths in `settled` were already visible and don't draw themselves in again.

A step change renders the new step at once, then moves the gliding markers from their old place. That way an interrupted glide can always finish by rendering the new step. Duration 1600 ms (my call), same for camera (`zoomArc: true`) and markers.

- [ ] **Step 1: Write the failing tests**

```js
const g = glideBetween(sceneWith({ a: [10, 179] }), sceneWith({ a: [10, -179] }));
assert.ok(Math.abs(g.at(0.5).get('a').lon) > 179, 'short way across the date line');
assert.deepEqual(g.at(1).get('a'), { lat: 10, lon: -179, alt: 0 });
assert.deepEqual(glideBetween(fromHidden, toShown).ids, [], 'new items just appear');
```

With `mountViewer()` and a hand-driven `requestAnimationFrame` and `performance.now`:
  - Five quick `nextStep()` calls, then running all frames: the last `moveMarkers` call and `globe.camera` equal step 6 exactly.
  - `goToStep` two or more steps away, and any step when `matchMedia('(prefers-reduced-motion: reduce)')` matches: no `moveMarkers` call, camera in place at once.
  - A pointer drag during the glide stops the camera, while the markers still reach their place.
  - `MarkerManager.moveMarkers` keeps the same Three.js objects: `getMarkerMap().get(id).object` is identical before and after.

- [ ] **Step 2:** Run. Expected: fails. **Step 3:** Implement. Labels of clustered markers may stay at their target.
- [ ] **Step 4:** Run `npm run check`. Expected: pass. **Step 5:** Commit `feat(story): glide between steps`.

### Task 8: The reading card

**Files:** Create `src/components/readingCard.js`, add `renderStepText` to `src/story/text.js`, `tests/story/text.test.js`, `tests/story/reading-card.test.js`. Modify `globi-viewer.js` (template, styles, insets), `src/scene/viewerUi.js`, the dictionaries in `globeController.js:11-35`, `studio/components/propertiesPanel.js` (Viewer UI checkbox "Story Card").

**Interfaces:**
- `renderStepText(text, document) → DocumentFragment`. Blank line: new paragraph. Single line break: `<br>`. `**bold**`, `*italic*`, `[words](https://…)`. Everything else is plain text. Links open in a new tab with `rel="noopener noreferrer"`.
- `class ReadingCard { constructor({ root, t, onGo, onEdit }); update({ state, steps, sources, locale, editing }); get insets(); }`. `insets` is `{ left, bottom }` in pixels, zero for a hidden or collapsed card in that direction.
- `viewerUi.showStoryCard`, default `true`.
- Dictionary keys, English: `storyBack` "Back", `storyNext` "Next", `storySteps` "All steps", `storyStepOf` "Step {number} of {total}", `storySources` "Sources", `storyCollapse` "Collapse text", `storyExpand` "Show text".

Layout: at the left, at most 340 px wide, when the viewer is at least 640 px wide; otherwise at the bottom, at most 40% of the height (my calls). Measure the viewer, not the window, with the existing `ResizeObserver`. The legend, attribution and scale must not lie under the card.

- [ ] **Step 1: Write the failing tests**

```js
const html = (s) => { const d = document.createElement('div'); d.append(renderStepText(s, document)); return d.innerHTML; };
assert.equal(html('a **b** *c*'), '<p>a <strong>b</strong> <em>c</em></p>');
assert.equal(html('<img src=x onerror=alert(1)>'), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
assert.equal(html('[x](javascript:alert(1))'), '<p>[x](javascript:alert(1))</p>');
assert.equal(html('2 * 3 * 4 and **open'), '<p>2 * 3 * 4 and **open</p>');
```

Card, through `mountViewer()`:
  - Shows "27 May 1942", the title and "1/2". Back is disabled on the first step, Next on the last.
  - The counter opens a list of all steps; choosing one goes there. Escape closes it and returns focus to the counter.
  - Left and Right on the focused card change the step, and `panBy` isn't called. On the globe they still pan.
  - Swiping the card left by 50 px or more goes forward; a vertical swipe scrolls.
  - A step's source with a link is a link; without one it's text.
  - `setViewerUi({ showStoryCard: false })` hides it and sets the insets to zero, while `nextStep()` still works.
  - The live region reads "Step 2 of 2. 4 June 1942, 10:22. The dive bombers arrive. …" followed by the existing description.
  - With `language="de"`: "Zurück", "Weiter", "4. Juni 1942, 10:22".
  - A step with no title, text or date shows only the buttons. No story, no card.

- [ ] **Step 2:** Run. Expected: fails. **Step 3:** Implement with page elements only, never `innerHTML`.
- [ ] **Step 4:** Run `npm run check`. Expected: pass.
- [ ] **Step 5:** Look at it in a real browser at 1400×900 and 390×844, on the globe and the flat map, with long text and with the legend open. Nothing overlaps, and the marker the author centred is in the free space.
- [ ] **Step 6:** Commit `feat(story): add the reading card`.

---

# Phase 3: Making a story in Studio

### Task 9: Every story edit as a pure function

**Files:** Extend `src/story/edit.js`. Create `tests/story/edit.test.js`.

**Interfaces** (each returns a new, valid scene and never modifies its input; `k` is the step index; item functions on a scene without a story edit the shared item and ignore `k`):

```
addStep(scene, k, { fresh, camera }) → { scene, index }     duplicateStep(scene, k) → { scene, index }
removeStep(scene, k)    moveStep(scene, from, to)            setStepFields(scene, k, { title, text, date, camera, sourceIds })
setItemFields(scene, k, id, fields, reach)                   reach: 'step' | 'story'
resetItemField(scene, k, id, field)                          changedFields(scene, k, id) → string[]
laterSteps(scene, k, id, field) → number[]                   field may be 'visible'
addItem(scene, k, kind, item)    duplicateItem(scene, k, id) → { scene, id }
hideItem(scene, k, id)    showItem(scene, k, id)    showOnlyIn(scene, k, id)    showAlways(scene, id)
deleteItems(scene, ids)   affectedSteps(scene, id) → number[]
setDataSources(scene, sources)
```

Behaviour the names don't settle:
- `addStep` on an ordinary map makes two steps. Step 1 shows everything visible so far, and both get `camera`. Step ids are `step-` plus a random suffix.
- `removeStep` joins step A into the following B: `fresh = A.fresh || B.fresh`. If B is fresh, only A's changes move on. Otherwise `hide = A.hide ∪ B.hide` and `show = (A.show − B.hide) ∪ B.show`. B's changes win field by field, and language by language for text. B takes A's camera if it has none. A's `showOnce` goes. Removing the only step makes an ordinary map that looks like that step (my call).
- `setItemFields` with `'step'` drops a value that equals the one before this step. With `'story'` it also removes that field from all steps' changes; for text, only that language.
- `hideItem` on an item in `always`: take it out of `always`, add it to `show` in step 1 and in every fresh step before `k`, then hide it at `k`. At step 1 itself, just take it out.
- `showItem` on an item with `visible: false`: remove the flag, and take the item out of `always` and earlier steps, so those look the same.
- `showOnlyIn`: the item is visible in step `k` and nowhere else. `showAlways`: it leaves all `show`, `hide` and `showOnce` lists.
- `setDataSources`: if the list has the same length and one id differs, rename it everywhere, including items' `sourceId`. Otherwise drop mentions of sources that are gone.

- [ ] **Step 1: Write the failing tests.** The strongest check is a property test: build 200 random stories (seeded: 8 items, 6 steps, random `fresh`, `show`, `hide`, `showOnce`, `change`, `always`), and for each compare resolved steps before and after:

```js
removeStep(s, k)          // every step after k resolves the same
hideItem(s, k, id)        // every step before k resolves the same; hidden at k
showItem(s, k, id)        // every step before k resolves the same; shown at k
setItemFields(s, k, id, { lat: 5 }, 'step')   // steps before k the same; lat is 5 at k
setItemFields(s, k, id, { lat: 5 }, 'story')  // lat is 5 in every step
duplicateStep(s, k)       // step k+1 resolves like k; all later ones the same
// and after every call: validateScene(result).valid, and the input is deep-equal to its copy
```

Plus one plain example per rule above, and `addStep` on an ordinary map with one hidden item, which stays hidden.

- [ ] **Step 2:** Run. Expected: fails. **Step 3:** Implement. **Step 4:** `npm run check`. Expected: pass.
- [ ] **Step 5:** Commit `feat(story): add the story editing functions`.

### Task 10: Studio works on one step at a time

**Files:** Modify `studio/app.js`, `studio/state/undoRedo.js` (only its comment, snapshots become `{ scene, step }`), `studio/components/propertiesPanel.js`, `studio/components/sceneGraph.js`, `src/renderer/flatMapRenderer.js` (`hitTest`, `projectPointToClient`). Extend `tests/studio/studioBoot.test.js`, `propertiesPanel.test.js`, `sceneGraph.test.js`, `tests/flat-map-renderer.test.js`.

**Interfaces:**
- Consumes: Tasks 5 and 9.
- In `app.js`: `scene` is the story as written, `step` the selected index, and `shownScene()` is `resolveStep(scene, step)`. Panel, list, arc handle, "Zoom to Fit" and "Select All" read `shownScene()`. All writes go through `edit.js`, then `pushScene(newScene, { step })`.
- One helper, `showInViewer()`, makes every `viewer.setScene(scene, { step, keepView: true })` call: edits, undo, redo, leaving preview and the first render. The flag in Step 1 lives there.

First, three faults this would otherwise sit on:

- [ ] **Step 1: BUG39f.** Failing test: with Studio open, a `sceneChange` from the viewer that Studio didn't cause, containing one more marker, ends up in the list, survives the next edit and can be undone. Fix: set a flag inside `showInViewer()`, so undo isn't mistaken for an outside change. On any other `sceneChange`, take over items, `story`, `theme`, `planet`, `locale`, `viewerUi` and `dataSources`, and keep the rest of Studio's copy (`initialLat`, `initialLon` and `initialZoom` aren't in the event). This replaces the `themeChange` and `planetChange` listeners, so their tests send `sceneChange` instead. Keep `projectionChange`, since a projection switch sends no `sceneChange`.
- [ ] **Step 2: BUG54.** Failing test: an edit that makes the scene invalid isn't recorded, the last valid scene stays, and a message names the problem. "Visual Type" offers `dot`, `image`, `model`, `text`. "New from File" and "New from Clipboard" show validation errors in `showModal`, not only in the console.
- [ ] **Step 3: Map view** (found by reading the code; confirm it first, then log it with the next free id). `FlatMapRenderer.hitTest` returns a bare marker without `kind`, so Studio can't drag markers there, and `projectPointToClient` doesn't accept the single point object the controller passes. Failing tests: both answer in the globe's format, `{ kind: 'marker', id, entity, anchor }` and `{ clientX, clientY, visible }`. `ViewStateQuery` copes with both already.

Then the story behaviour:

- [ ] **Step 4: Write the failing tests.** Boot with `EXAMPLE` at step 2:
  - Dragging Akagi (index 1) changes `story.steps[1].change.akagi`, not `markers[1]`.
  - Delete and the eye icon hide it from this step on. The marker is still in `scene.markers`.
  - The panel shows `lat` 30.5, marked as changed here, with a reset button.
  - Name edits go to the shared item. Switching the first group to "Whole story" and dragging removes `lat` and `lon` from all changes.
  - "Step 5 also moves Akagi, so it stays as it is from there." appears when `laterSteps` finds one. Verbs: "moves" for position, "recolours" for colour, "resizes" for scale, "changes" otherwise. For visibility: "Step 5 shows Akagi again."
  - All five placing tools add an item that appears from this step on. Duplicate copies the values seen at this step.
  - The scene list's menu adds "Only in this step", "Always visible" and "Delete from whole story". The last one asks first and names the affected steps.
  - Undo returns the scene and the step. The view doesn't jump on any edit.
  - The text written by "Save as File", opened again with "New from File" and with "New from Clipboard" (a stand-in `navigator.clipboard`), gives a deep-equal `story`.
  - Without a story, every existing Studio test passes and the panel shows no switches.
- [ ] **Step 5:** Run. Expected: fails. **Step 6:** Implement. The panel has two groups in a story, each with its own switch: "In this step" (position, colour, size, shape; starts on "From this step on") and "About this item" (name, description, type, category, callout, source; starts on "Whole story"). Drags follow the first switch. Both reset when the selection changes.
- [ ] **Step 7:** Run `npm run check`. Expected: pass. Commit each bug fix by itself, then `feat(studio): edit items per story step`.

### Task 11: Editing in the card

**Files:** Modify `src/components/readingCard.js`, `globi-viewer.js` (`setStudioOptions`), `studio/app.js` (keyboard handler at line 524, viewport pointer handlers). Extend `tests/story/reading-card.test.js`, `tests/studio/studioBoot.test.js`.

**Interfaces:**
- `setStudioOptions({ storyEditing: true })` makes the card editable. Both renderers ignore the option.
- The card sends `storyStepEdit` with `{ field: 'title' | 'text' | 'date' | 'camera' | 'sourceIds', value }`. Studio answers with `setStepFields`, in the scene's language.

- [ ] **Step 1: Write the failing tests**
  - Clicking the text shows a text box with the raw text. Leaving it sends one `storyStepEdit`, so one undo step, and shows the formatted text again.
  - **Keys typed in the card do nothing else:** "m", Space and Delete in the title box leave the tool, the preview and the selection alone. Events from inside the viewer arrive with the viewer as `target`, so check `event.composedPath()[0]`.
  - **Clicks on the card or on the viewer's own buttons** with the marker tool active place no marker.
  - Date box: "4 June 1942" shows "Understood as 4 June 1942". "4/6/1942" offers both readings as buttons and saves nothing until one is chosen. "the long winter" keeps the text as the label and asks "Which year was that?". Emptying the box removes the date. A second, optional box "until" sets `end`.
  - Turning the globe shows "Use this view" and "Back to saved view". The first saves `getAuthorView()`; the second flies back. Both are hidden while the view matches within 0.01.
  - Sources: a list of the scene's data sources with checkboxes.
- [ ] **Step 2:** Run. Expected: fails. **Step 3:** Implement. **Step 4:** `npm run check`. Expected: pass.
- [ ] **Step 5:** Commit `feat(studio): edit title, text, date and view in the card`.

### Task 12: The step strip and preview

**Files:** Create `studio/components/storyStrip.js`, `tests/studio/storyStrip.test.js`. Modify `studio/app.js`, `studio/components/menuBar.js`, `studio/components/previewMode.js`, `studio/styles.css`.

**Interfaces:** `class StoryStrip { constructor(container, { onSelect, onAdd, onMove, onDuplicate, onDelete, onPreview }); update({ scene, step, warnings }) }`, drawn into the existing `#timeline` element of both `studio/index.html` and the overlay.

Keep the menu action name `toggleTimeline` and the T key, with the label "Toggle Story Steps". Remove the timeline from `app.js`, but leave `timeline.js`, `easingEditor.js` and their tests in place, and ask the user whether they may go. `animations` and `cameraAnimation` in files stay untouched.

- [ ] **Step 1: Write the failing tests**
  - An ordinary map shows one card, "Map". "+ Step" offers "Continue from here", focused, and "Start somewhere else", which sets `fresh`.
  - Cards show number, date and title ("Untitled" without one); a fresh start has a visible mark.
  - Clicking a card goes to that step in its saved view. Dragging reorders. Each card has a menu with Duplicate, Delete, Move left and Move right, so everything works without dragging.
  - Deleting selects the step that takes its place. One undo reverses a move.
  - Warnings from `validateScene` appear as a sign on the card they belong to, with the text as a tooltip.
  - Preview starts at the selected step with a card that can't be edited. Escape returns to the step it started from.
  - "Export GeoJSON" of a story first says "GeoJSON can't hold story steps. The file will contain all items, without the steps." with Export and Cancel. A map without a story exports straight away.
- [ ] **Step 2:** Run. Expected: fails. **Step 3:** Implement.
- [ ] **Step 4:** Run `npm run check` and `npm run build`. Expected: pass.
- [ ] **Step 5:** Commit `feat(studio): replace the timeline with story steps`.

---

# Phase 4: Proof and documents

### Task 13: Midway and Hannibal

**Files:** Create `tools/convert-midway.mjs`, `tests/fixtures/midway-steps.json`, `examples/stories/battle-of-midway.json`, `examples/stories/hannibal.json`, `examples/story-midway.html`, `examples/story-hannibal.html`, `tests/story/examples.test.js`. Modify `examples/index.html`, `tools/build-site.mjs` (copy `examples/stories/`).

`examples/battle-of-midway.html` must not change. The tool cuts the inline script from its first constant to the end of `STEPS`, runs it in `node:vm`, and writes two files:
- The fixture: for each of the 25 steps, the markers, paths and arcs as they are, and the view from `cameraFromMarkers(step.markers)` with the zoom limited to 2.7. The page's function allows 4.0, but the globe stops at 2.7, so that's what readers see.
- The story: items enter the shared list on first appearance; differences become `show`, `hide` and `change`. Midway and the five island regions go in `always`. Titles and texts come from each section's `<h2>` and `<p>`, with `<em>` as `*…*`. The numbered `<sup>` references become the step's `sourceIds` and leave the text. Dates come from `.step-time`. Keep a `label` only where the date format can't say it: "Mid-May 1942", "Late May 1942", "June 3–4, night".

Hannibal is written by hand from `HANNIBAL_WAYPOINTS` in `src/examples/loaders.js`, with one route per stage: Saguntum `219 BC`, Carthago Nova `218 BC` approximate, the Rhône and the Alps `218 BC`, Trebia `0218-12 BC`, Trasimene `0217-06 BC`, Cannae `0216-08 BC`. Its facts come from the descriptions there; add none.

- [ ] **Step 1: Write the failing tests.** For each of the 25 steps: shown ids, position, name, colour and icon of every marker, path and arc equal the fixture; the view equals the fixture. The story is valid with exactly one warning, because step 5 (28 May) follows step 4 (3 June). Spot checks read off the page by hand: step 3 has seven markers, and Akagi is at 33.2, 145.5; in step 25 Akagi is named "Akagi (sunk)". Hannibal is valid without warnings, its `from` values rise, and step 1 reads "219 BC" and "219 v. Chr.".
- [ ] **Step 2:** Run. Expected: fails. **Step 3:** Write the tool and the stories. **Step 4:** Run `npm run check` and `npm run build:site`. Expected: pass, and the site output contains both stories.
- [ ] **Step 5:** Commit `feat(examples): add Midway and Hannibal as stories`.

### Task 14: The community keeps stories

**Files:** `globi-community/src/backend.test.js` (a separate repository; check with whoever is working there before starting, and commit there).

- [ ] **Step 1:** Add a test: create a globe with `sceneJson: EXAMPLE`, read it back, remix it as Bob with the returned `sceneJson`; `story` is deep-equal both times. The detail and embed pages pass `sceneJson` on as it is, so this covers them.
- [ ] **Step 2:** Run the community tests with a local PocketBase. Expected: pass without code changes. If not, stop and report. The test is skipped without the PocketBase binary; a skipped test doesn't count.
- [ ] **Step 3:** Confirm that the converted Midway story is smaller than the 2 MB limit on `sceneJson`. Report the size.
- [ ] **Step 4:** Commit in that repository: `test: stories survive saving and remixing`.

### Task 15: Documents

**Files:** `docs/QUICK_START_CONTENT_CREATORS.md`, `docs/QUICK_START_EMBED.md`, `docs/FAQ.md`, `docs/ai-companions/globi-custom-gpt-prompt.md`, `docs/ai-companions/globi-claude-cowork-prompt.md`, `FEATURES.md`, `RELEASE_NOTES.md`.

- [ ] **Step 1:** Content creators: make a story in seven short steps, with "From this step on" and "Whole story" explained by an example. Embed guide: `goToStep`, `nextStep`, `previousStep`, `getStoryState`, `storyStepChange`, `showStoryCard`, and that the viewer must be newer than this release, because older ones show all items at once. FAQ: BC and approximate dates, books as sources, why a later step doesn't follow an edit, what GeoJSON leaves out.
- [ ] **Step 2:** Both AI prompts: the step table, the rules and the date formats from the spec, one complete example, and the error texts from Task 3. Remove anything the format no longer requires, such as the source's `url`.
- [ ] **Step 3:** Add a test that takes every fenced JSON scene with a `story` out of both prompt files and passes it through `validateScene`. Expected: valid, no warnings.
- [ ] **Step 4:** Commit `docs: explain story steps`.

### Task 16: Acceptance in a real browser

**Files:** Create `tools/check-story.mjs`. It starts its own server, takes the browser from Playwright or from `PLAYWRIGHT_CHROMIUM`, and exits with 1 on any failure or console error.

- [ ] **Step 1:** The script checks:
  1. **Midway against the original:** the original page and the story show the same markers, positions and colours at steps 1, 3, 13 and 25.
  2. **Same picture:** for every step of both stories, the scene given to the renderer in Studio equals the viewer's.
  3. **By hand, scripted:** in Studio, build five steps with a fresh start, a moved and recoloured marker, a one-step arc and a BC date; save; open the file again; the story is deep-equal. Read it on the globe and the flat map at 1400×900 and 390×844, with a screenshot of each.
  4. **Size:** with 100 steps and 500 items, Next takes under 200 ms until the new step is drawn, and gliding stays above 30 frames a second. Software rendering can miss this, so measure on real graphics hardware and say which was used.
- [ ] **Step 2:** Run `node tools/check-story.mjs`. Expected: all checks pass. Look at every screenshot yourself.
- [ ] **Step 3:** Run `npm run check`, `npm run build` and `npm run build:site`. Expected: pass.
- [ ] **Step 4:** Try Safari or Firefox and a real phone if one is at hand. Report what wasn't tested.
- [ ] **Step 5:** Commit `test: check stories in a real browser`.

## Not in this plan

The npm release, playing stories on the community site, `#!studio` links, the AI connector, themes and the time slider. The first two must happen before anyone can publish a story; see "Release notes for whoever ships this" in the spec.
