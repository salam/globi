# Story steps: design

**Date:** 2026-12-15
**Status:** approved by the project owner on 2026-12-16
**Plan:** [Story steps implementation plan](../plans/2026-12-16-story-steps.md)
**Covers:** the story format, how readers step through a story, and how authors make one in Studio

## Why

Scientists and journalists should be able to make historical maps that unfold in sequence, without programming. Today that takes code: the Battle of Midway example has 25 steps written by hand into one web page. Studio has a timeline, but its Play button only changes a status and nothing on the globe moves.

This is the first of five projects. The others each get their own design, in this order:

1. **Story steps** (this document)
2. Earth themes
3. Publishing from Studio to the community, with `#!studio` links
4. One AI connector (remote MCP server) for ChatGPT, Claude and Microsoft Copilot
5. Replacing the old editor with Studio

Themes, publishing and the connector all read or write the format defined here.

## Goals

- An author can make, edit and reorder a dated story in Studio without seeing any code.
- Studio shows exactly what the reader will see at each step (WYSIWYG).
- A saved story reopens exactly as it was made: same steps, changes, dates, views and hidden items.
- A story works wherever a globe works: web pages, embeds and community pages.
- An AI assistant can write a valid story, and gets clear messages when it makes a mistake.

## Non-goals

- A time slider. The format stores what a slider will need, but this project doesn't build one.
- Historical borders, or any new map data.
- Page layouts where the text scrolls beside the globe, as in the Midway page. Inside an embed, scrolling already zooms the globe.
- Automatic playback, narration, images or video in steps.
- Finishing the old keyframe timeline.

## What would make this a failure

- Studio and the published story look different.
- Any route drops the story without saying so.
- Authors can't tell whether an edit affects one part of the story or all of it.
- Fixing a name means fixing it in every step.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| 1 | Every step holds a full copy of the map | Quickest to build, and how Midway works. The same ship exists many times, so every correction is repeated and a slider can't follow it. |
| **2** | **One shared list of items; each step records only what changes** | **Chosen.** One place to fix each item, items can glide between positions, and dates can drive a slider later. Studio must make the reach of each edit clear. |
| 3 | Extend the existing Studio timeline | It counts seconds of playback, not historical dates, and its playback was never finished. |

Decided with the project owner:

- Story steps with real dates now, a slider later.
- No full copy per step. A step continues from the one before, and can start with a fresh map when the story moves somewhere else.
- One shared list of items.
- Studio is WYSIWYG and reflects the story as it was made.

Everything else in this document is a proposal.

## Part 1: The format

`story` is a new optional field on the scene. The scene stays at `version: 1`, and scenes without a story behave as they do today.

```json
{
  "version": 1,
  "locale": "en",
  "markers": [
    { "id": "midway", "name": { "en": "Midway Island" }, "lat": 28.2, "lon": -177.4 },
    { "id": "akagi", "name": { "en": "Akagi" }, "lat": 33.2, "lon": 145.5, "color": "#dc2626" },
    { "id": "yorktown", "name": { "en": "USS Yorktown" }, "lat": 31.5, "lon": -176.0, "color": "#2563eb" }
  ],
  "arcs": [
    { "id": "strike-1", "name": { "en": "Dive bombers" }, "start": { "lat": 31.5, "lon": -176.0 }, "end": { "lat": 30.5, "lon": -178.6 } }
  ],
  "dataSources": [{ "id": "parshall-tully", "name": "Shattered Sword", "shortName": "Parshall & Tully", "url": "https://example.org/shattered-sword" }],
  "story": {
    "always": ["midway"],
    "steps": [
      {
        "id": "departure",
        "date": { "start": "1942-05-27" },
        "title": { "en": "The carriers leave Japan" },
        "text": { "en": "Four carriers sail for **Midway**." },
        "camera": { "lat": 32, "lon": 160, "zoom": 1.8 },
        "show": ["akagi"],
        "sourceIds": ["parshall-tully"]
      },
      {
        "id": "dive-bombers",
        "date": { "start": "1942-06-04T10:22" },
        "title": { "en": "The dive bombers arrive" },
        "camera": { "lat": 31, "lon": -178, "zoom": 2.6 },
        "show": ["yorktown"],
        "showOnce": ["strike-1"],
        "change": { "akagi": { "lat": 30.5, "lon": -178.6, "color": "#9ca3af" } }
      }
    ]
  }
}
```

### Step fields

| Field | Meaning |
|---|---|
| `id` | Required and unique among steps. Same pattern as item ids. |
| `date` | Optional. See Dates. |
| `title`, `text` | Text per language, like item names. Both optional. |
| `camera` | `lat`, `lon`, `zoom`. See Views. If missing, the view stays where the previous step left it. |
| `fresh` | `true` clears the map first. Defaults to `false`. |
| `show`, `hide` | Item ids that appear or disappear from this step on. |
| `showOnce` | Item ids visible in this step only. |
| `change` | New values per item id, lasting until a later step changes them again. |
| `sourceIds` | Entries in the scene's `dataSources` that support this step. |

### Rules

To work out step N, start with the shared items and apply steps 1 to N in order. Within each step:

1. If `fresh` is set, hide everything except the items in `always`.
2. Apply `hide`, then `show`.
3. Apply `change`.
4. For step N itself, also show its `showOnce` items.

- An item in a story starts hidden until a step shows it. Items in `always` are visible throughout, even after a fresh start.
- `fresh` clears what is visible, not what is known. If Akagi turned grey before a fresh start, it is still grey when it returns.
- `change` can set any field of that item except `id`, `visible` and `visibility`. It replaces the whole field, except text fields, which merge per language.
- An item with `visible: false` in the shared list stays hidden in every step.
- Steps run in the author's order, never sorted by date, because stories can flash back.
- Story steps control what is visible over time. The older `visibility: [{from, to}]` field has no effect in a story, and existing values are left as they are.

### Dates

```json
{ "start": "218 BC", "end": "201 BC", "approximate": true, "label": { "en": "Second Punic War" } }
```

- `start` is required within a date; `end`, `approximate` and `label` are optional.
- `start` and `end` accept a year, year-month, full date, or date and time: `1942`, `1942-06`, `1942-06-04`, `1942-06-04T10:22`. Any of them can end in ` BC`, such as `0218-08 BC`.
- Years are written as historians write them. There is no year 0, and nobody has to enter 218 BC as −217. The conversion to a sortable number happens inside Globi, in one shared function.
- Dates are taken as written: no time zones, and no conversion between Julian and Gregorian calendars. An author can explain either in `label`.
- `label` replaces the displayed date. Otherwise Globi writes it in the reader's language, with "c." when `approximate` is true.
- JavaScript's own `Date` must not parse these values. It can't handle BC dates or missing months reliably.

### Views

- `zoom` uses the globe's own scale, from 0.3 to 2.7. The closest view shows an area about 600 km high.
- The flat map uses a different scale: the same number shows a much larger area there. Globi converts the stored value so that both show about the same area around the centre. Authors and AI assistants only deal with one number.
- What the author frames must stay visible. On a narrow screen, or where the card covers part of the globe, the view is centred in the free space and zooms out until the central square of the author's view fits.
- A zoom outside the range is an error, not silently adjusted.

### Sources without a link

A data source must have a web address today. Scientists and journalists also cite books and archives, so `url` becomes optional, and a source without one appears as plain text.

### Validation

Loading must reject, naming the step and the field:

- an id in `always`, `show`, `hide`, `showOnce`, `change` or `sourceIds` that doesn't exist
- a duplicate step id
- a date that can't be read, or an end before its start
- a changed value that would make the item invalid, such as latitude 200
- a camera outside the valid range

For example: `story.steps[3].show: there is no item called "akagii"`.

These are warnings, not errors: an item that no step ever shows, and a step dated earlier than the one before it. They must be available to Studio and, later, to the AI connector.

### Keeping the story intact

Today, loading a scene drops every field the code doesn't list by name. A test confirmed that `story` vanishes. The format therefore has to be added to `normalizeScene` and `validateScene` in [schema.js](../../../src/scene/schema.js), and these routes each need a test that nothing is lost:

- `setScene` followed by `exportScene`
- JSON export followed by import
- opening Studio from a globe, and closing it again
- Studio's save, open and "New from Clipboard"
- the community detail page, embed page and remix (here: the saved data survives; playing stories there comes with the publishing project)

The globe holds two things separately: the story as written, and the map for the current step. `getScene` and `exportScene` always return the story as written, never one step's map.

### Existing editing functions

Web pages and AI agents can already add, change and remove items (`setMarkers`, `window.globi.addMarker` and others). With a story loaded, they edit the shared list:

- A new item also goes into `always`. Otherwise it would be added but never seen.
- Removing an item also removes every mention of it in the steps, so the story stays valid.
- "Export visible" in the right-click menu saves the current step's picture as an ordinary map, without the story.

## Part 2: Reading a story

When a scene has a story, the globe shows a reading card and opens on step 1.

```
 Wide                                        Narrow
┌──────────────────────────────────────┐   ┌──────────────────┐
│ ┌─────────────────┐                  │   │                  │
│ │ 4 June 1942     │                  │   │      globe       │
│ │ The dive        │                  │   │                  │
│ │ bombers arrive  │      globe       │   ├──────────────────┤
│ │                 │                  │   │ 4 June 1942      │
│ │ Text…           │                  │   │ The dive bombers │
│ │                 │                  │   │ Text…            │
│ │ ‹ Back 2/25 Next›                  │   │ ‹ Back 2/25 Next›│
│ └─────────────────┘                  │   └──────────────────┘
└──────────────────────────────────────┘
```

- **Moving between steps:** Back and Next buttons, plus a list of all steps that opens from the "2/25" counter. On touch screens, swiping the card also works.
- **Keyboard:** arrow keys already turn the globe, and keep doing so. While the card has focus, left and right change the step instead.
- **Motion:** the camera flies to the new view, and markers glide to new positions. Lines and areas change without gliding. When skipping several steps, or if the reader's device asks for reduced motion, everything changes at once.
- **Fast clicking:** a new step interrupts the current motion, and the globe always ends on the exact state of the chosen step.
- **Free exploration:** readers can turn and zoom the globe at any time. The next step flies to its own view.
- **Card size:** long text scrolls inside the card. The card can be collapsed, and never covers more than about 40% of a narrow screen.
- **Globe and flat map:** stories work in both.
- **Sources:** a step's sources appear as links at the end of its text.
- **Accessibility:** a step change is announced to screen readers. The legend, the spoken descriptions and the AI-readable text (`llms.txt` output) describe what the current step shows.
- **Languages:** the buttons and generated dates use the existing English, German, French and Italian dictionaries. Missing story text falls back as item names do today.

**Text safety.** Stories will come from strangers through the community, and the existing text cleaner (`sanitizeHtml`) uses search patterns that can be bypassed. Step text therefore doesn't accept HTML. It supports paragraphs, bold, italics and `http`/`https` links, and is built as page elements, never inserted as markup.

**For developers.** The viewer gets `goToStep(idOrNumber)`, `nextStep()`, `previousStep()` and `getStoryState()`, and sends a `storyStepChange` event. A page can hide the card with a `viewerUi` setting and show its own text, as the Midway page does. The AI agent interface (`window.globi`) gets the same functions.

## Part 3: Making a story in Studio

### One source of truth

The rules in Part 1 live in one shared function that takes a scene and a step and returns the map to draw. The reader's globe and Studio both use it. Studio must not have its own version. That is what makes it WYSIWYG.

### The step strip

The strip replaces the timeline at the bottom of Studio. The timeline doesn't work today, so nothing usable is lost, and any keyframe data in a file is kept.

```
┌───────────────────────────────────────────────────────────────┐
│ ┌────────────┐ ┌────────────┐ ┏━━━━━━━━━━━━┓ ┌─ ─ ─ ─ ─ ┐     │
│ │ 1          │ │ 2          │ ┃ 3          ┃               ▶   │
│ │ 27 May 1942│ │ 3 June 1942│ ┃ 4 June 1942┃ │ + Step   │     │
│ │ Carriers   │ │ First      │ ┃ The dive   ┃                   │
│ │ leave Japan│ │ sighting   │ ┃ bombers…   ┃ └─ ─ ─ ─ ─ ┘     │
│ └────────────┘ └────────────┘ ┗━━━━━━━━━━━━┛                   │
└───────────────────────────────────────────────────────────────┘
```

- **An ordinary map** shows as a single card. Adding a step turns the map into a story, with everything visible so far shown in step 1.
- **"+ Step"** adds a step after the selected one and offers two choices: **Continue from here** (default) and **Start somewhere else**, which sets `fresh`.
- **Clicking a card** shows that step on the globe, in the saved view, with the reading card as readers will see it.
- **Title, text and date** are edited directly in the reading card.
- **Cards** can be dragged to reorder, duplicated and deleted.
- **Deleting a step** hands its lasting changes to the next step, so the later steps still look the same.
- **Reordering** moves a step with its own changes, so later steps can look different. Undo reverses it in one go.
- **Preview** starts from the selected step.

### How far an edit reaches

| Edit | Applies to by default |
|---|---|
| Moving, recolouring, resizing or reshaping an item | This step and later ones |
| Name, description, type or source | The whole story |
| Adding an item | Appears from this step on |
| Delete key or eye icon | Hides the item from this step on |
| "Delete from whole story" in the right-click menu | Removes it everywhere, after a confirmation that lists the affected steps |

- When an item is selected, the properties panel shows a switch: **From this step on** or **Whole story**. It starts on the default above.
- Values changed in the current step are marked, and each can be undone on its own.
- If a later step already sets the same value, Studio says so, for example: "Step 5 also moves Akagi, so it stays as it is from there."
- "Only in this step" in the right-click menu sets `showOnce`. "Always visible" sets `always`.
- Hiding an "always visible" item from a step on takes it out of `always`. Studio adds it to step 1, and to each fresh start before that step, so the earlier steps look the same.
- Choosing "Whole story" for a value also removes that value from the steps' changes, so the result matches the words.

### Views

Turning the globe while editing doesn't change the saved view, because authors need to look around. When the globe differs from the saved view, the card shows **Use this view** and **Back to saved view**. A new step starts with the current view.

### Dates

The date field accepts what people type, such as "4 June 1942", "June 1942", "c. 1200" or "218 BC", and shows how it was understood. If it can't be read, Studio keeps the typed text as the label and asks for a year. Ambiguous entries such as "4/6/1942" must be confirmed. A step can be left undated.

### Exports that can't hold a story

GeoJSON export contains the shared items without the steps. Studio says so before exporting.

## Already fixed

**BUG46:** hiding an item in Studio had no effect on the globe or the flat map, and the setting was lost on saving. Every story depends on hiding, so this was fixed first. Stories should use the same helper, `src/scene/visibility.js`.

## How we know it works

1. **Midway:** its 25 steps are converted to this format. At every step, the visible items, their positions and their colours match the original page. Views are taken from what the original page shows, which it calculates from the markers, not from the unused camera values in its code. The result becomes a new example, and the original page stays as it is.
2. **Hannibal:** a short story with BC and approximate dates displays and sorts correctly.
3. **Same picture:** for every step of both stories, Studio and the viewer draw the same map.
4. **Nothing lost:** every route listed under "Keeping the story intact" has a passing test.
5. **Old scenes:** all existing examples and tests still pass unchanged.
6. **By hand:** in a real browser, a five-step story is made, saved, reopened and read, on the globe and the flat map, on desktop and at phone width.
7. **Size:** a story with 100 steps and 500 items stays responsive when changing steps.

## Release notes for whoever ships this

- Viewers from before this feature ignore `story` and show all items at once.
- The community site is a separate repository and loads `globi-viewer` 1.0.2 from npm, locked to that exact file. Playing stories there needs a new npm release, then a new version and integrity hash on the site. That belongs to the publishing project and must happen before anyone can upload a story. `package.json` here still says 1.0.0, so the version number has to be corrected first.
- The community site also retries forever, without a message, when a map can't be loaded (`GlobiViewer.jsx`). The publishing project must fix that, or readers of a faulty story see nothing.
- Update the content creator guide, the embed guide, the FAQ and both AI prompt files in `docs/ai-companions/`.

## Ideas for later

From [The Human Atlas](https://the-humanatlas.vercel.app/), suggested by the project owner. None of these are part of this project. Its visual style feeds into the themes project.

- A time slider with preset ranges, and a variable scale so that busy centuries get more room than quiet ones
- Playback with adjustable speed
- Comparing two dates side by side
- Background layers such as world population
- Historical borders and realm names, which need a suitable and properly licensed data source

## Left to the builder

- File and function names not given here, and how the code is split up
- Exact timings, colours and spacing, following the existing viewer and Studio styles
- How gliding is drawn efficiently
- Whether resolved steps are cached
- Keyboard shortcuts in Studio, as long as existing ones keep working
