# Quick Start: Content Creator Workflow

This guide is for people who create map stories and educational scenes.

## 1) Start the Example Playground
From the project root:

```bash
npm run serve:editor
```

Then open:
- `http://localhost:4173/editor/`

## 2) Build your scene
Use the left panel in this order:

1. Choose `Celestial body` (defaults to Earth; 13 bodies supported: all 8 planets plus Moon, Io, Europa, Ganymede, and Titan — each with realistic surface textures, correct atmosphere, and axial tilt)
2. Add markers (places, people, events, or text labels on the globe)
3. Add arcs (connections between two places)
4. Add paths (multi-point routes)
5. Add regions (GeoJSON polygons)
6. Add animations (keyframe JSON)

You can switch language using the locale selector.

## 2a) Load ready-made examples
- Open `Load Example Scene`.
- Pick a preset and click `Load Example`.
- Every built-in example includes full landmass shapes and a low-res NASA Earth texture.
- Included presets:
- `All Capitals`
- `Continents + Seas`
- `ISS Real-Time Position + Orbit` (includes timestamped history dots)
- `Ukraine Conflict (Open Sources)` (non-tactical context layer)
- `Aircraft Carriers (Open Sources)` (source-backed AIS region snapshot with non-tactical context)
- Aircraft carrier sources used in this preset:
- `https://www.marinevesseltraffic.com/navy-ships/US%20Aircraft%20Carriers%20Location%20Tracker`
- `http://www.gonavy.jp/CVLocation.html`
- `https://www.cruisingearth.com/military-ship-tracker/aircraft-carriers/`
- `https://www.vesselfinder.com/`
- `https://www.marinetraffic.com/en/ais/home/centerx:-12.0/centery:25.0/zoom:4`

## 2c) Drop pins from place names (OSM Nominatim)
- Open `Geo Lookup (OSM Nominatim)`.
- Type a prose place name, for example: `Zurich HB, Switzerland`.
- Click `Search Places`.
- Choose a result and click `Drop Pin`.
- The new marker is added to the scene and focused on the globe.

## 2d) Automatic dot colors (color-blind safe)
- If you add a `dot` marker without a color, the system auto-assigns one.
- The first 10 colors come from a color-blind-safe base palette.
- After 10 dots, new dots use shade variants of those same base colors.
- If you choose marker visual type `text`, the marker name is rendered as on-globe label text.

## 2e) Optional sun-position lighting
- Turn on `Use sun position for sphere lighting` to light the globe from the real-time sun direction.
- The side of the Earth where it is night is dark and shows the lights of the cities. Labels and markers stay visible there. Maps with their own picture of the Earth (`textureUri`), such as the ready-made examples, have no night side.
- To show a certain moment instead of now, add `"lightingTimestamp": "2026-12-21T12:00:00Z"` to `planet` in the JSON of your map (in UTC, world time).
- Turn it off to use the fixed studio light.
- This setting is saved in scene data as `planet.lightingMode`.

## 2f) Compass and km scale
- The viewer shows a small arrow-only compass in the bottom-right corner, and the arrow points to north.
- The same HUD shows a dynamic distance scale in kilometers based on zoom level.
- The globe also idles with a slow rotation based on the selected celestial body's axis rotation direction.
- Initial framing leaves a small UI margin: planet diameter starts at about 90% of the available stage size.

## 2g) Configure the viewer controls
- Open `Viewer UI` in the Example Playground.
- Choose `Button labels` as `Text` or `Icons`.
- Toggle which on-globe controls are visible:
- Body selector
- Fullscreen button
- Legend button
- Inspect button
- Compass
- Kilometer scale
- Changes apply immediately in the globe preview as soon as you toggle/select them.
- These settings are saved as `scene.viewerUi` and exported with the scene JSON.

## 2h) Show the space station live
- Add one line to the JSON of your map, next to `"version": 1`: `"live": "iss"`
- The International Space Station then appears where it is right now, with its path of the last 45 minutes. It moves on the globe and in map view.
- You don't have to add a marker yourself. The rest of your map stays as it is.
- The description of the station says when it was at this place, in UTC (world time).
- You can change the colour or name of the marker `iss-current` and of the path `iss-recent-orbit`. Globi keeps your changes and only updates the position.
- A saved or exported map also contains the last position, as a still picture with date and time. It shows when there is no connection.
- Tip: give the saved station a label with its date, for example `"calloutLabel": { "en": "ISS on 16 Dec 2026, 10:48 UTC" }`. Visitors without a connection then see at once how old the position is. As soon as the station is live, its name shows instead.
- In Studio the station stands still while you edit. It moves on when you close Studio.
- Good to know: while such a map is open, the browsers of your visitors contact the website `wheretheiss.at` every few minutes to ask for the position. Mention this in your privacy notice if you have one.

## 2i) Choose where the map opens
- Add the place to look at and the zoom to the JSON of your map: `"camera": { "lat": 47, "lon": 8, "zoom": 1.8 }`
- Zoom `1` shows the whole globe and `2.7` is as close as the globe goes. Map view can go closer; on a wide screen, the world fills it at about `1.6`.
- Leave `zoom` out to keep the zoom as it is.

## 2j) Choose when labels show
- Each marker can have its own `calloutMode`, for example `"calloutMode": "hover"`:
- `always`: the label is always there. This is what you get if you leave it out.
- `hover`: the label shows while you point at the marker. Good for maps with many markers.
- `click`: the label shows when you click the marker, until you click another marker or an empty place.
- `none`: no label.
- On phones and tablets, a tap opens `hover` labels too.
- Where four or more markers are very close together, the globe shows a button such as "5 markers" that opens all their labels. To do without these, add `"calloutCluster": { "enabled": false }` to your map.

## 2b) Use Inspect mode for instant editing
- Keep `Inspect mode on click` enabled.
- Click any marker, path, arc, or region directly on the globe.
- The inspect panel opens near the clicked object.
- For markers, the panel stays anchored to the marker position while you pan/zoom.
- Changes are applied live while you type.
- Clicking a marker entry in the legend/key now animates the camera to that location.

## 3) Export your work
Buttons in the Data section:
- `Export JSON` for full project data
- `Export GeoJSON` for GIS workflows
- `Export OBJ` for 3D tool handoff
- `Export USDZ Placeholder` for future USDZ pipelines

## 4) Import existing data
- Paste JSON scene data and click `Import JSON`
- Paste GeoJSON and click `Import GeoJSON`

## 5) Tips for clean projects
- Keep IDs short and stable (example: `route-zrh-nyc`)
- Use one category style per story type
- Keep long descriptions in `description` and short labels in `name`

## 6) Globi Studio (advanced editor)

For more advanced editing, use Globi Studio — a Figma-style WYSIWYG editor with direct-manipulation tools, an animation timeline, and properties panel.

- Right-click the globe and choose **Open Studio** to transfer your scene
- Or click **Try the Editor** on [globi.world](https://globi.world) to try it with the map on the homepage
- Or open `studio/index.html` directly
- Studio includes tools for placing markers, drawing arcs/paths/regions, freehand drawing, and animating with keyframes
- Drag a marker to move it
- Press **G** to open or close the list of everything on your map. It also opens for a moment when you select something
- Select an arc and drag its orange handle up or down to make the arc higher or flatter
- With nothing selected, the panel on the right shows the current zoom and position. Click a value to make it the starting view
- Closing Studio asks first if you have unsaved changes. If you discard them, your original globe comes back
- Reloading the page keeps Studio open, with your changes and the view. Your browser may still warn you first. Save to a file before you close the tab, because then the changes are gone
- Press **Space** to toggle preview mode (hides all editor UI)

## 7) Current limits
- Direct OSM PBF and Shapefile parsing are not wired in yet.
- USDZ output is currently a placeholder package for pipeline integration.
