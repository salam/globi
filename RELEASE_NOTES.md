# Release Notes

## Version 1.0.14 (Wed, Dec 16 17:43)

* "Try the Editor" always opens Studio close to the ships, also while the page is still loading
* Maps can now follow the International Space Station live: add `"live": "iss"` to a map, and the station moves on the globe and in map view, together with its name and its recent orbit
* The station's description always says when it was there, so a copied or exported map never looks newer than it is
* Without a connection, a live map shows the last known position
* The space station no longer takes the wrong way around the planet when it crosses the date line
* A map now opens at the zoom you set for its start (`camera.zoom`), not only at the right place
* What you filter or search for now stays when you switch between the globe and map view
* Names faded out by a search now stay faded when you zoom
* A map that opens as a flat map now comes back in the same shape when you switch to the globe and back
* On phones, the search, the filter menu and all buttons at the top are now within reach, in several lines
* Studio: a map with a starting view no longer jumps back to it whenever you change something
* Marker labels can now wait until you need them: set to "hover" they show when you point at the marker, set to "click" when you click it. On phones and tablets, a tap opens both. This works on the globe and in map view
* Searching or filtering no longer opens labels that should stay closed
* In map view, the names of markers are easier to read in light and dark themes, and no longer lie on their dots
* Maps of the Earth with sunlight now show day and night where they really are. Before, the wrong side of the planet was lit, so every such map looks different now
* On these maps, the night side is now really dark, with the lights of the cities. The ready-made examples and maps with the fixed light or with their own picture of the Earth have no night side, as before
* Reloading the page keeps Studio open, with your changes and the view you had
* You can link straight to a map in Studio: add `#!studio=` and the id of the globe to the page address, for example `https://globi.world/#!studio=viewer-hormuz`

## Version 1.0.13 (Wed, Dec 16 11:46)

* Pinch with two fingers on your trackpad to zoom the globe smoothly, also in Safari
* Pinch to zoom now works on phones, tablets and other touchscreens
* On phones, you can scroll past a globe in a page: one finger up or down scrolls the page, one finger sideways turns the globe, and two fingers move and zoom it
* In full screen, or when the page has nothing to scroll, one finger turns the globe in every direction
* Dragging next to the globe now turns it in the direction you drag
* Map view: dragging next to the map no longer makes the view get stuck
* Map view: zooming is smoother and uses less memory
* Zooming near the date line (the Pacific) no longer makes the globe jump

## Version 1.0.12 (Wed, Dec 16 07:21)

* Country borders and land shapes also show when you load Globi from npm or unpkg
* The npm package is much smaller, as it no longer contains the planet pictures; host them yourself under `/assets/textures/`
* Studio: map view, theme and planet now stay as you chose them when you keep editing, and you can undo the switch
* Studio: hiding an item with the eye icon now really hides it, on the globe and in map view, and it stays hidden after saving
* Studio: the globe no longer stops updating after you pick a marker type or type a value it can't show. You now see a message, and your map stays as it was
* Studio: opening a file with mistakes now tells you what is wrong with it
* Studio: markers you add with "Drop marker here" now appear in the list, stay when you keep editing, and can be undone
* Studio: all tool buttons on the left can be clicked again; the closed scene list no longer covers them
* Studio: pressing G now also closes the scene list
* Community: liking a globe works again, and like and remix counts are correct
* Community: globes can only be published under your own name, and nobody can fake their view or like counts
* Community: globes with likes can now be deleted permanently
* Community: every username is now unique, and you see a clear message if a name is already taken
* Community: private globes can only be remixed by their author
* Community: new people can now sign up by entering their email address and the code they receive
* Community: globe pages are protected against harmful code hidden in titles or links
* The editor page on globi.world is now called "Example Playground"; its address stays the same
* "Try the Editor" on the globi.world homepage now opens Studio with the map you see there, ready to change
* "Open Studio" now works on every globe on globi.world, always with the current version of Studio
* For your own pages: call `openStudio()` on a globe to open it in Studio, for example from a button

## Version 1.0.11 (Tue, Dec 15 19:38)

* Fixed the viewer going blank when you pick another planet or moon while in map view
* Map view now stays open when you switch planets, and shows the right surface for each one
* The map/globe button now always matches the view you are looking at
* "Copy as image" now appears in the globe's right-click menu (greyed out in map view)
* "Open Studio" works again when Studio opens on top of your page, including the scene list
* Studio asks before closing if you have unsaved changes; discarding them brings back your original globe
* Studio: markers can be dragged smoothly, right after opening
* Studio: drag the orange handle on a selected arc up or down to change its height
* Studio: zoom and position values now update live while you move the globe
* Fixed several right-click menus opening at once after closing Studio
* Labels and "visible markers" descriptions now match what you actually see on tilted planets like Earth
* The All Capitals and Wireframe Earth examples show all capitals again, and no longer need an outside service
* Some capitals are now in the right place (e.g. Grenada), and all 193 UN members are listed
* The Vessel Tracking, Naval Vessels and Civil Shipping examples show their ships again on globi.world
* Homepage: the demo globes also stay visible when you switch planets in map view
* Homepage: all seven languages are fully translated again, with the sponsor links kept
* Community: deleted globes go to a recycle bin and can be restored for 30 days
* Community: you now see a clear message if deleting or restoring a globe fails
* Community: profile pictures, either uploaded or from Gravatar

## Version 1.0.10 (Sun, Mar 16 07:00)

* New scene graph panel lists all markers, arcs, paths, and regions in a collapsible tree
* Scene graph docks left (sidebar) or right (top of properties panel) — toggle via dock button
* Panel auto-shows briefly when selecting entities on the globe, pin to keep it open
* Click, Ctrl+click, and Shift+click selection with bidirectional sync to the globe
* Eye icon toggles entity visibility — hidden entities are skipped by the renderer
* "Show Hidden Objects" in View menu to see hidden items semi-transparently in studio
* Right-click context menu on entities: Rename, Duplicate, Delete, Toggle Visibility
* Double-click to rename entities inline in the tree
* Drag to reorder entities within groups (changes render order)
* Duplicate now works for arcs, paths, and regions (was markers only)
* Keyboard shortcut: G to toggle the scene graph panel

## Version 1.0.9 (Sun, Mar 16 03:00)

* New "Copy as image" option in right-click context menu — copies a clean globe screenshot to clipboard
* Globes now auto-generate a preview thumbnail when publishing or editing in the community
* Auto-thumbnails capture the globe at 1200×630 with a slight zoom-out for flexible cropping
* Users can reframe and retake the auto-generated thumbnail, or upload a custom one
* New `captureScreenshot()` API on `<globi-viewer>` for programmatic globe image capture
* New `scene-loaded` event fires when the globe is ready for interaction or capture

## Version 1.0.8 (Sat, Mar 15 23:00)

* Fixed scale bar not hiding when disabled in Viewer UI settings
* Fixed data source editor and filter editor not opening when Studio runs as an overlay
* Data sources can now be edited inline in the properties panel — no more separate modal
* Filters can now be edited inline in the properties panel with category checkboxes and auto-generate
* Added "Reset" buttons to each section header in the properties panel to restore default values
* Disabling the Attribution toggle now shows a license warning about data usage rights
* New "Legend Open" option in Viewer UI lets authors show the legend initially open instead of collapsed

## Version 1.0.7 (Sat, Mar 15 19:00)

* Fixed marker placement accuracy — markers now drop exactly where you click instead of shifting southward
* Freehand drawing now shows the line in real-time as you draw, not just after releasing
* Arc tool shows a live arc preview following your cursor after the first click
* Path and Region tools now display dots and lines as you click waypoints/vertices
* Fixed tool previews not appearing during hover (arc/path/region tools now respond between clicks)
* Lat/lon coordinates shown at the bottom of the globe when hovering over the surface
* Arc height and stroke width are now editable in the properties panel
* Path stroke width is now editable in the properties panel
* Drag the orange handle at an arc's apex to adjust its height visually

## Version 1.0.6 (Sat, Mar 15 15:00)

* Globe authors can now delete their own globes from the detail page
* Deleted globes are kept in a recycle bin for 30 days before permanent removal
* Authors can restore deleted globes at any time during the 30-day window
* New "Recycle Bin" page accessible from the user profile
* Permanent delete option for authors who want to remove a globe immediately
* Daily automatic cleanup of expired trashed globes (older than 30 days)

## Version 1.0.5 (Sat, Mar 15 07:15)

* SEO-friendly URLs for community globes (`/community/globe/:id/your-globe-title`)
* Dynamic meta tags (Open Graph, Twitter Card) for rich link previews when sharing globes
* JSON-LD structured data (CreativeWork, FAQ, Breadcrumbs) for search engine rich snippets
* Collapsible scene description with marker locations, data source attributions
* FAQ section on every globe page with microformats support
* Dynamic XML sitemap for all public community globes
* Fallback Open Graph image when no thumbnail is available
* Server-side 301 redirects from bare ID URLs to canonical slug URLs

## Version 1.0.4 (Fri, Mar 14 20:45)

* Profile picture support: users can upload a custom avatar or use their Gravatar
* Explicit choice UI in profile edit — "Upload photo" or "Use Gravatar" buttons
* Avatars displayed in navbar, globe cards, detail pages, and profile pages
* Gravatar integration uses SHA-256 (Web Crypto API, zero dependencies)
* Fallback chain: uploaded photo → Gravatar → initials placeholder
