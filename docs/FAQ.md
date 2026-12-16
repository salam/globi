# FAQ

## Where do the planet textures come from?

Surface textures for Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune, and the Moon come from [Solar System Scope](https://www.solarsystemscope.com/textures/) under the CC-BY 4.0 license. Textures for Io, Europa, Ganymede, and Titan come from NASA/JPL mission data (public domain). Full attribution is in `assets/textures/CREDITS.md`.

The npm package and the unpkg link do not include these pictures, because they are large. Without them you see a plain globe with country borders. To show them, download them with `tools/download-textures.sh` from the Globi repository and put them on your own website under `/assets/textures/`.

## Is this only for Earth?
No. Earth is the default, and you can toggle built-in presets for all 8 planets plus 5 popular moons (`moon`, `io`, `europa`, `ganymede`, `titan`). You can still set custom planet values manually.

## How do I add the globe to my page?

**npm:** `npm install globi-viewer`, then `import { registerGlobiViewer } from 'globi-viewer'`.

**CDN (no build step):** Add a single script tag:

```html
<script type="module" src="https://unpkg.com/globi-viewer/dist/globi.min.js"></script>
```

This auto-registers the `<globi-viewer>` custom element. See the [Embed Quick Start](QUICK_START_EMBED.md) for a full example.

## Do I need React or Vue?
No. The main viewer is a Web Component (`<globi-viewer>`), so plain HTML works.

## Can I add my own marker icons?
Yes. Use marker `visualType: "image"` and set `assetUri`.

## Can markers be plain text on the globe?
Yes. Use marker `visualType: "text"` and set the marker `name`. The label is rendered directly on the globe.

## Can I add moving objects?
Yes. Use animations with keyframes and `loop: true/false`.

## How do I turn and zoom the globe?
Drag to turn it. To zoom, pinch with two fingers on a trackpad or touchscreen, or scroll with a mouse wheel or trackpad. It works the same in map view.

## Why does the page scroll when I swipe on the globe on my phone?
So you don't get stuck on the globe while reading. Swipe sideways to turn it, or use two fingers to move it in any direction. In full screen, one finger is enough.

## Is keyboard control supported?
Yes. Arrow keys move the view, and `+` / `-` zoom.

## Is there a compass and distance scale?
Yes. The bottom-right HUD includes an arrow-only compass that points north, plus a zoom-based scale bar in kilometers.

## Does the globe rotate by itself when idle?
Yes. When idle, the globe rotates slowly using the selected planet/moon preset rotation direction and speed.

## Can I edit objects directly by clicking them?
Yes. Enable inspect mode, click an object on the globe, and edit it directly in the inline inspect panel. The panel opens near the selected object, and marker edits stay visually anchored to the marker position while moving the camera.

## Does legend selection jump or animate?
Legend marker selection animates camera rotation/pan to the target marker instead of jumping instantly.

## Can I place markers by typing place names?
Yes. The Example Playground includes OSM Nominatim lookup. Search for a prose place name and drop a pin from the result list.

## Are there prebuilt example scenes I can load?
Yes. The Example Playground ships with one-click examples for capitals, continents+seas, ISS position/orbit, and open-source context presets for Ukraine conflict and aircraft carrier references. Each example includes full landmass shapes and a low-resolution NASA Earth texture. The ISS example also includes timestamped dot markers for recent historical positions.

## Can my map show where the space station is right now?
Yes. Add `"live": "iss"` to the JSON of your map. The International Space Station then moves on the globe and in map view, with its recent path behind it. Its description says at what time it was there. If there is no connection, you see the last known position instead.

## Does a live map contact other websites?
Yes, one. While a map with `"live": "iss"` is open, each visitor's browser asks `wheretheiss.at` for the position of the space station, about every 5 minutes. Like any website, that service can see the visitor's internet address (IP address). Globi sends it nothing about the visitor or the map. It asks for nothing while the browser tab is in the background. Maps without this line don't contact it.

## How are marker colors chosen if I do not set one?
For `dot` markers, colors are auto-assigned from a 10-color color-blind-safe palette. After 10, the system uses shade variants of those colors.

## Can I use the sun position as the globe light source?
Yes. In the Example Playground, enable `Use sun position for sphere lighting`. This switches from the fixed light to sun-position-based lighting (`planet.lightingMode: "sun"`). Where it is night on Earth, the globe is dark and shows the lights of the cities. Maps with their own picture of the Earth (`textureUri`), and the ready-made examples, have no night side.

## Why do the Ukraine and carrier examples avoid live tactical positions?
Those presets intentionally stay non-tactical and context-oriented. Public military telemetry is often restricted, delayed, or unreliable, and the examples are designed for general visualization rather than operational tracking.

## Which sources are used for the aircraft carriers example?
The aircraft carrier snapshot uses publicly accessible references from MarineVesselTraffic, GoNavy, CruisingEarth, VesselFinder, and MarineTraffic. Marker coordinates use AIS-region anchors (not homeports), and source links are embedded in the example advisory marker.

## Is fullscreen supported?
Yes. Use the fullscreen button on the globe UI.

## Can I choose which viewer controls are shown, and use icons instead of text?
Yes. In the Example Playground, open `Viewer UI` and toggle each control (body selector, fullscreen, legend, inspect, compass, km scale). You can also switch button labels between `Text` and `Icons`. Changes are applied immediately in the viewer preview. In JSON this is stored in `viewerUi`.

## Can I import GeoJSON?
Yes. Import/export GeoJSON is included.

## Can I import OSM PBF and Shapefiles directly?
Not yet. Those adapters are declared, but parser integration is pending.

## Is USDZ export production-ready?
Not yet. A placeholder export contract exists for future integration.

## Is user HTML safe in callouts?
The runtime sanitizes callout HTML to reduce XSS risk.

## I deleted a globe in the community by mistake. Can I get it back?
Yes, for 30 days. Open your profile, choose **Recycle Bin**, and press **Restore**. After 30 days the globe is removed for good.
