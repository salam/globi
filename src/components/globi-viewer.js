import { GlobeController } from '../controller/globeController.js';
import { getCelestialPreset, listCelestialPresets, resolvePlanetConfig } from '../scene/celestial.js';
import { shownEntities } from '../scene/visibility.js';
import { mergeViewerUiConfig, resolveViewerUiConfig, VIEWER_CONTROL_STYLE_ICON } from '../scene/viewerUi.js';
import { interpolateCameraState, interpolateZoomArc, shortestLongitudeDelta } from './cameraTween.js';
import { canPageScroll } from './pageScroll.js';
import { pinchFrame, wheelPinchFactor } from './pinchZoom.js';

import { greatCircleDistanceDegrees } from '../math/geo.js';
import { getLegendSymbol } from './legendSymbol.js';
import { groupMarkersByFilter } from './legendGrouping.js';
import { computeNorthArrowState, computeScaleBar, chooseScaleKilometers } from './navigationHud.js';
import { getThemePalette, VALID_THEMES } from '../renderer/themePalette.js';
import { AttributionManager } from '../renderer/attributionManager.js';
import { studioName, studioTarget } from './studioAddress.js';
import { resolveNavigationHudVisibility } from './viewerUiInteractions.js';
import { ViewStateQuery } from '../accessibility/viewStateQuery.js';
import { ContextMenu } from '../accessibility/contextMenu.js';
import { describeView } from '../accessibility/viewDescriber.js';
import { formatLlmsTxt } from '../io/llmsTxt.js';
import { createAgentAPI, applyHostAttributes } from '../accessibility/agentInterface.js';
import { exportSceneToJSON } from '../io/json.js';
import { exportSceneToGeoJSON } from '../io/geojson.js';
import { exportSceneToOBJ } from '../io/obj.js';
import { LiveIss, issItems } from '../live/iss.js';

const CONTROL_ICONS = {
  fullscreen: `
    <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M8 4H4v4" />
      <path d="M16 4h4v4" />
      <path d="M4 16v4h4" />
      <path d="M20 16v4h-4" />
    </svg>
  `,
  legend: `
    <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M5 7h14" />
      <path d="M5 12h14" />
      <path d="M5 17h14" />
    </svg>
  `,
  inspect: `
    <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="7" />
      <path d="M12 5V2" />
      <path d="M12 22v-3" />
      <path d="M5 12H2" />
      <path d="M22 12h-3" />
    </svg>
  `,
  projection: `
    <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18" />
      <path d="M3 15h18" />
      <path d="M9 3v18" />
      <path d="M15 3v18" />
    </svg>
  `,
  globe: `
    <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <path d="M3 12h18" />
    </svg>
  `,
};

const TEMPLATE = `
  <style>
    :host {
      display: block;
      position: relative;
      min-height: 360px;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid var(--ctrl-border, #1d2a44);
      background: var(--ctrl-host-bg, #07152f);
      color: var(--ctrl-fg, #f3f6ff);
      font-family: "Avenir Next", "Segoe UI", sans-serif;
    }

    .stage {
      position: absolute;
      inset: 0;
      touch-action: pan-y; /* and see #onTouch */
    }

    .toolbar {
      position: absolute;
      right: 12px;
      top: 12px;
      max-width: calc(100% - 24px);
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 4px;
      z-index: 10;
      pointer-events: none;
    }

    .controls {
      display: flex;
      flex-wrap: wrap; /* BUG91 */
      max-width: 100%;
      justify-content: flex-end;
      gap: 8px;
      min-height: 34px;
    }

    .controls > *,
    .time-filter {
      pointer-events: auto;
    }

    button {
      border: 1px solid var(--ctrl-border, #355183);
      background: var(--ctrl-bg, rgba(10, 23, 50, 0.8));
      color: inherit;
      border-radius: 8px;
      padding: 8px 10px;
      cursor: pointer;
      font-size: 13px;
    }

    .controls button.icon-only {
      width: 34px;
      height: 34px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .theme-toggle {
      width: 34px;
      height: 34px;
      padding: 3px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .theme-toggle svg {
      width: 26px;
      height: 26px;
      display: block;
      border-radius: 4px;
    }

    /* BUG15/BUG38: hidden attribute must win over explicit display values */
    .controls button[hidden],
    .controls select[hidden],
    .controls input[hidden],
    .scale[hidden],
    .compass[hidden],
    .nav-hud[hidden] {
      display: none !important;
    }

    .control-icon {
      width: 16px;
      height: 16px;
      stroke: currentColor;
      fill: none;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
      pointer-events: none;
    }

    .filter-hidden {
      display: none !important;
    }

    select {
      border: 1px solid var(--ctrl-border, #355183);
      background: var(--ctrl-bg, rgba(10, 23, 50, 0.8));
      color: inherit;
      border-radius: 8px;
      padding: 7px 10px;
      cursor: pointer;
      font-size: 13px;
      min-width: 170px;
    }

    .inspect-toggle.active {
      border-color: #f6b73c;
      background: rgba(246, 183, 60, 0.28);
    }

    .search-input {
      border: 1px solid var(--ctrl-border, #355183);
      background: var(--ctrl-bg, rgba(10, 23, 50, 0.8));
      color: inherit;
      border-radius: 8px;
      padding: 7px 10px;
      font-size: 13px;
      min-width: 120px;
      max-width: 200px;
      outline: none;
    }
    /* Long names leave room for the search in the same line */
    .marker-filter {
      max-width: max(170px, calc(100% - 180px));
    }
    .search-input:focus {
      border-color: #5b8dcf;
    }
    .search-input::placeholder {
      color: rgba(200, 215, 240, 0.5);
    }

    .legend {
      position: absolute;
      bottom: 12px;
      left: 12px;
      max-height: 45%;
      overflow: auto;
      width: min(280px, calc(100% - 24px));
      background: var(--ctrl-bg, rgba(6, 16, 38, 0.85));
      border: 1px solid var(--ctrl-border, #2c4169);
      border-radius: 8px;
      padding: 8px;
      z-index: 10;
      display: none;
    }

    .legend.visible {
      display: block;
    }

    .legend-item {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 10px;
      border: none;
      width: 100%;
      text-align: left;
      background: transparent;
      color: inherit;
      padding: 6px;
      border-radius: 6px;
      cursor: pointer;
    }

    .legend-item:hover,
    .legend-item:focus-visible {
      background: var(--ctrl-border, rgba(69, 110, 173, 0.3));
      outline: none;
    }

    .legend-symbol {
      --legend-symbol-color: #ff6a00;
      width: 11px;
      height: 11px;
      flex: 0 0 auto;
      background: var(--legend-symbol-color);
      border: 1px solid rgba(255, 255, 255, 0.25);
      box-shadow: 0 0 0 1px rgba(10, 15, 28, 0.35);
    }

    .legend-symbol.dot {
      border-radius: 999px;
    }

    .legend-symbol.image {
      border-radius: 2px;
    }

    .legend-symbol.model {
      width: 14px;
      height: 14px;
      border-radius: 3px;
      border: none;
      box-shadow: none;
      position: relative;
      background: var(--legend-symbol-color);
    }

    .legend-symbol.text {
      width: 14px;
      height: 14px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: none;
      border-radius: 4px;
      background: transparent;
      color: var(--legend-symbol-color);
      box-shadow: none;
      font-weight: 700;
      font-size: 11px;
      line-height: 1;
    }

    .legend-symbol.pulse {
      position: relative;
      overflow: visible;
    }

    .legend-symbol.pulse::before {
      content: '';
      position: absolute;
      inset: -2px;
      border-radius: inherit;
      border: 1.5px solid var(--legend-symbol-color);
      animation: legend-pulse-ring 2s ease-out infinite;
      pointer-events: none;
    }

    @keyframes legend-pulse-ring {
      0%   { transform: scale(1);   opacity: 0.8; }
      100% { transform: scale(2.2); opacity: 0; }
    }

    .legend-symbol.model::after {
      content: '\u25B2';
      position: absolute;
      top: -1px;
      left: 0;
      width: 100%;
      text-align: center;
      font-size: 7px;
      color: rgba(255,255,255,0.7);
      line-height: 12px;
    }

    .legend-label {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .legend-section-header {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--ctrl-fg, #7b9fd4);
      padding: 8px 6px 4px;
      border-bottom: 1px solid var(--ctrl-border, rgba(124, 160, 214, 0.15));
      margin-bottom: 2px;
    }

    .legend-section-header:first-child {
      padding-top: 2px;
    }

    .nav-hud {
      position: absolute;
      right: 12px;
      bottom: 36px;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 8px;
      z-index: 10;
      pointer-events: none;
      --hud-accent: #ff5f6d;
      --hud-accent-glow: rgba(255, 95, 109, 0.6);
      --hud-accent-faint: rgba(255, 95, 109, 0.2);
      --hud-accent-shadow: rgba(255, 95, 109, 0.35);
      --hud-scale-border: rgba(75, 107, 163, 0.72);
      --hud-scale-bg: rgba(7, 18, 42, 0.84);
      --hud-scale-fg: #d9e7ff;
      --hud-scale-text: #cbdcf8;
    }

    .compass {
      width: 34px;
      height: 34px;
      position: relative;
      pointer-events: auto;
      cursor: pointer;
      perspective: 60px;
    }

    /* Dot indicator — fades in when north pole faces the camera */
    .compass::after {
      content: '';
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--hud-accent);
      box-shadow: 0 0 8px var(--hud-accent-glow);
      opacity: var(--compass-dot-opacity, 0);
      transition: opacity 0.15s;
      pointer-events: none;
    }

    .compass-arrow {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 2px;
      height: 24px;
      transform: translate(-50%, -50%)
                 rotateZ(var(--compass-arrow-rotation, 0deg))
                 rotateX(var(--compass-arrow-tilt, 0deg));
      transform-origin: 50% 50%;
      transform-style: preserve-3d;
      background: linear-gradient(to bottom, var(--hud-accent) 0%, var(--hud-accent) 60%, var(--hud-accent-faint) 100%);
      box-shadow: 0 0 10px var(--hud-accent-shadow);
      border-radius: 2px;
    }

    .compass-arrow::before {
      content: '';
      position: absolute;
      top: -6px;
      left: 50%;
      transform: translateX(-50%);
      border-left: 5px solid transparent;
      border-right: 5px solid transparent;
      border-bottom: 8px solid var(--hud-accent);
    }

    .scale {
      min-width: 126px;
      padding: 7px 8px 6px;
      border-radius: 8px;
      border: 1px solid var(--hud-scale-border);
      background: var(--hud-scale-bg);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 4px;
    }

    .coord-hud {
      position: absolute;
      bottom: 8px;
      left: 50%;
      transform: translateX(-50%);
      font-size: 11px;
      font-family: "SF Mono", "Menlo", "Consolas", monospace;
      color: rgba(255, 255, 255, 0.7);
      background: rgba(0, 0, 0, 0.45);
      padding: 2px 8px;
      border-radius: 4px;
      pointer-events: none;
      z-index: 5;
      white-space: nowrap;
      opacity: 0;
      transition: opacity 0.15s;
    }

    .coord-hud.visible {
      opacity: 1;
    }

    .scale-bar {
      height: 2px;
      min-width: 18px;
      background: var(--hud-scale-fg);
      position: relative;
    }

    .scale-bar::before,
    .scale-bar::after {
      content: '';
      position: absolute;
      top: -4px;
      width: 2px;
      height: 10px;
      background: var(--hud-scale-fg);
    }

    .scale-bar::before {
      left: 0;
    }

    .scale-bar::after {
      right: 0;
    }

    .scale-label {
      font-size: 11px;
      color: var(--hud-scale-text);
      letter-spacing: 0.02em;
    }

    .time-filter {
      display: flex;
      gap: 6px;
      align-items: center;
      font-size: 12px;
      color: #cbdcf8;
    }

    .time-filter input[type="date"] {
      border: 1px solid var(--ctrl-border, #355183);
      background: var(--ctrl-bg, rgba(10, 23, 50, 0.8));
      color: inherit;
      border-radius: 6px;
      padding: 4px 8px;
      font-size: 12px;
      font-family: inherit;
      cursor: pointer;
    }

    .time-filter input[type="date"]:focus {
      border-color: #5b8dcf;
      outline: none;
    }

    .attribution-label {
      position: absolute;
      right: 12px;
      bottom: 6px;
      z-index: 10;
      font-size: 10px;
      color: var(--ctrl-fg, rgba(200, 215, 240, 0.7));
      background: var(--ctrl-bg, rgba(6, 16, 38, 0.6));
      border: 1px solid var(--ctrl-border, rgba(75, 107, 163, 0.4));
      border-radius: 12px;
      padding: 3px 8px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      user-select: none;
      transition: background 0.15s;
      max-width: calc(100% - 24px);
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .attribution-label:hover {
      background: rgba(6, 16, 38, 0.85);
      color: #d9e7ff;
    }

    .attribution-icon {
      width: 12px;
      height: 12px;
      fill: currentColor;
      flex-shrink: 0;
    }

    .attribution-panel {
      position: absolute;
      top: 0;
      right: -280px;
      width: 280px;
      height: 100%;
      background: var(--ctrl-bg, rgba(6, 16, 38, 0.92));
      border-left: 1px solid var(--ctrl-border, #2c4169);
      z-index: 20;
      overflow-y: auto;
      padding: 12px;
      transition: right 0.25s ease;
      font-size: 12px;
      color: var(--ctrl-fg, #cbdcf8);
      box-sizing: border-box;
    }

    .attribution-panel.open {
      right: 0;
    }

    .attribution-close {
      position: absolute;
      top: 8px;
      right: 8px;
      background: none;
      border: none;
      color: #cbdcf8;
      font-size: 18px;
      cursor: pointer;
      padding: 2px 6px;
      line-height: 1;
    }

    .attribution-close:hover {
      color: #ffffff;
    }

    .attribution-section {
      margin-bottom: 14px;
    }

    .attribution-section.muted {
      opacity: 0.5;
    }

    .attribution-section-title {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: rgba(200, 215, 240, 0.6);
      margin: 0 0 6px;
    }

    .attribution-entry {
      margin-bottom: 10px;
      padding-left: 0;
    }

    .attribution-name {
      font-weight: 600;
      color: #e8effc;
      margin-bottom: 2px;
    }

    .attribution-desc {
      color: rgba(200, 215, 240, 0.7);
      margin-bottom: 2px;
    }

    .attribution-license {
      color: rgba(200, 215, 240, 0.5);
      font-size: 10px;
      margin-bottom: 2px;
    }

    .attribution-link {
      color: #6ba3d9;
      text-decoration: none;
      font-size: 10px;
      word-break: break-all;
    }

    .attribution-link:hover {
      text-decoration: underline;
      color: #8fc5f0;
    }

    .loading-indicator {
      position: absolute;
      bottom: 48px;
      left: 50%;
      transform: translateX(-50%);
      display: none;
      align-items: center;
      gap: 8px;
      z-index: 15;
      pointer-events: none;
    }
    :host([loading]) .loading-indicator {
      display: flex;
    }
    .loading-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #6ba3d9;
      animation: loading-pulse 1s ease-in-out infinite;
    }
    .loading-text {
      font-size: 12px;
      color: rgba(200, 215, 240, 0.7);
      font-family: "Avenir Next", "Segoe UI", system-ui, sans-serif;
      letter-spacing: 0.04em;
    }
    @keyframes loading-pulse {
      0%, 100% { opacity: 0.3; transform: scale(0.8); }
      50% { opacity: 1; transform: scale(1.2); }
    }
  </style>

  <div class="stage" part="stage" data-globi-role="viewport"></div>
  <div class="coord-hud"></div>
  <div class="toolbar">
    <div class="controls">
      <input class="search-input" type="search" placeholder="Search markers…" aria-label="Search markers" />
      <select class="marker-filter filter-hidden" aria-label="Filter markers"></select>
      <select class="celestial-select"></select>
      <button class="fullscreen control-button" type="button" data-globi-action="toggleFullscreen"></button>
      <button class="legend-toggle control-button" type="button" data-globi-action="toggleLegend"></button>
      <button class="inspect-toggle control-button" type="button" data-globi-action="toggleInspect"></button>
      <button class="theme-toggle control-button icon-only" type="button" hidden data-globi-action="cycleTheme"></button>
      <button class="projection-toggle control-button icon-only" type="button" data-globi-action="setProjection"></button>
    </div>
    <div class="time-filter filter-hidden">
      <span>From</span>
      <input type="date" class="time-from" aria-label="Filter from date" />
      <span>To</span>
      <input type="date" class="time-to" aria-label="Filter to date" />
    </div>
  </div>
  <div class="legend" aria-live="polite"></div>
  <div class="loading-indicator" aria-live="polite">
    <span class="loading-dot"></span>
    <span class="loading-text">Loading…</span>
  </div>
  <div class="nav-hud" aria-hidden="true">
    <div class="compass">
      <div class="compass-arrow"></div>
    </div>
    <div class="scale">
      <div class="scale-bar"></div>
      <div class="scale-label">0 km</div>
    </div>
  </div>
`;

function dispatchCustomEvent(target, type, detail) {
  target.dispatchEvent(new CustomEvent(type, {
    bubbles: true,
    composed: true,
    detail,
  }));
}

const DEFAULT_FLAT_PROJECTION = 'azimuthalEquidistant';

export class GlobiViewerElement extends HTMLElement {
  static get observedAttributes() {
    return ['language', 'planet', 'theme', 'inspect-mode', 'projection', 'loading'];
  }

  #controller;
  #root;
  #stage;
  #legend;
  #navHud;
  #compass;
  #scale;
  #compassArrow;
  #scaleBar;
  #scaleLabel;
  #celestialSelect;
  #markerFilterSelect;
  #fullscreenButton;
  #legendButton;
  #inspectButton;
  #projectionButton;
  #flatProjection = DEFAULT_FLAT_PROJECTION; // where the button leads to from the globe
  #themeToggleButton;
  #viewerUi = resolveViewerUiConfig();
  #celestialPresets = listCelestialPresets();
  #currentScene = null;
  #hasScene = false;
  #studioAddressDone = false;
  #sceneLoadedFired = false;
  #inspectMode = false;
  #legendVisible = false;
  // Pointers holding the globe, by id: one mouse or pen, or any number of fingers
  #pointers = new Map();
  // One drag lasts from the first pointer down to the last one up
  #drag = {
    active: false,
    undecided: false, // a finger that may be about to scroll the page
    x: 0,
    y: 0,
    distance: 0,
    ts: 0,
    travel: 0,
    pressed: null,
  };
  // The markers whose "hover" or "click" label is open
  #openCallouts = { pointed: null, chosen: null };
  #gestureStartZoom = null; // set while Safari reports a trackpad pinch
  #searchInput;
  #searchDebounce = 0;
  #legendItems = new Map();
  #activeSearchIds = null;
  #usedFilters = new Set(); // 'category', 'dates' and 'search', the last used at the end
  #timeFilterWrap;
  #timeFromInput;
  #timeToInput;
  #legendPeekTimeout = 0;
  #attributionManager = new AttributionManager();
  #attributionDebounce = 0;
  #focusFrame = 0;
  #viewStateQuery = new ViewStateQuery();
  #contextMenu = null;
  #agentAPI = null;
  #ariaLiveEl = null;
  #describeDebounce = 0;
  #coordHud = null;
  #liveIss = new LiveIss({
    record: (track, timeMs) => this.#recordIss(track, timeMs),
    move: (places) => this.#controller.moveMarkers(places),
  });
  constructor() {
    super();
    this.#root = this.attachShadow({ mode: 'open' });
    this.#root.innerHTML = TEMPLATE;

    this.#stage = this.#root.querySelector('.stage');
    this.#legend = this.#root.querySelector('.legend');
    this.#navHud = this.#root.querySelector('.nav-hud');
    this.#compass = this.#root.querySelector('.compass');
    this.#scale = this.#root.querySelector('.scale');
    this.#compassArrow = this.#root.querySelector('.compass-arrow');
    this.#scaleBar = this.#root.querySelector('.scale-bar');
    this.#scaleLabel = this.#root.querySelector('.scale-label');
    this.#coordHud = this.#root.querySelector('.coord-hud');
    this.#celestialSelect = this.#root.querySelector('.celestial-select');
    this.#markerFilterSelect = this.#root.querySelector('.marker-filter');
    this.#fullscreenButton = this.#root.querySelector('.fullscreen');
    this.#legendButton = this.#root.querySelector('.legend-toggle');
    this.#inspectButton = this.#root.querySelector('.inspect-toggle');
    this.#projectionButton = this.#root.querySelector('.projection-toggle');
    this.#themeToggleButton = this.#root.querySelector('.theme-toggle');
    this.#searchInput = this.#root.querySelector('.search-input');
    this.#timeFilterWrap = this.#root.querySelector('.time-filter');
    this.#timeFromInput = this.#root.querySelector('.time-from');
    this.#timeToInput = this.#root.querySelector('.time-to');

    this.#searchInput.addEventListener('input', () => {
      clearTimeout(this.#searchDebounce);
      this.#searchDebounce = setTimeout(() => this.#onSearch(this.#searchInput.value), 180);
    });

    this.#legendButton.addEventListener('click', () => {
      this.#legendVisible = !this.#legendVisible;
      this.#legend.classList.toggle('visible', this.#legendVisible);
    });

    this.#fullscreenButton.addEventListener('click', () => {
      this.toggleFullscreen();
    });

    this.#inspectButton.addEventListener('click', () => {
      this.setInspectMode(!this.#inspectMode);
      dispatchCustomEvent(this, 'inspectToggle', { enabled: this.#inspectMode });
    });

    this.#projectionButton.addEventListener('click', () => {
      if (!this.#controller) return;
      const current = this.#controller.getProjection();
      this.setProjection(current === 'globe' ? this.#flatProjection : 'globe');
    });

    this.#themeToggleButton.addEventListener('click', () => {
      const currentTheme = this.getTheme() ?? 'photo';
      const idx = VALID_THEMES.indexOf(currentTheme);
      const nextTheme = VALID_THEMES[(idx + 1) % VALID_THEMES.length];
      this.setTheme(nextTheme);
    });

    this.#celestialSelect.addEventListener('change', () => {
      this.setPlanetPreset(this.#celestialSelect.value);
    });

    this.#markerFilterSelect.addEventListener('change', () => {
      this.#noteFilter('category');
      this.#applyMarkerFilter(this.#markerFilterSelect.value);
    });

    for (const input of [this.#timeFromInput, this.#timeToInput]) {
      input.addEventListener('change', () => {
        this.#noteFilter('dates');
        this.#applyTimeFilter();
      });
    }

    this.#compass.addEventListener('click', () => {
      if (this.#controller) {
        this.#controller.flyTo({ lat: 0, lon: 0 }, { zoom: 1 });
        this.#updateNavigationHud();
      }
    });

    this.addEventListener('keydown', (event) => {
      this.#onKeyboard(event);
    });

    this.#stage.addEventListener('pointerdown', (event) => this.#onPointerDown(event));
    this.#stage.addEventListener('pointermove', (event) => this.#onPointerMove(event));
    this.#stage.addEventListener('pointerup', (event) => this.#onPointerUp(event));
    this.#stage.addEventListener('pointercancel', (event) => this.#onPointerUp(event));
    this.#stage.addEventListener('wheel', (event) => this.#onWheel(event), { passive: false });
    for (const type of ['touchstart', 'touchmove']) {
      this.#stage.addEventListener(type, (event) => this.#onTouch(event), { passive: false });
    }
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
      this.#stage.addEventListener(type, (event) => this.#onSafariGesture(event), { passive: false });
    }
    this.#stage.addEventListener('mousemove', (event) => this.#onHoverMove(event));
    this.#stage.addEventListener('mouseleave', () => {
      if (this.#coordHud) this.#coordHud.classList.remove('visible');
      this.#openCallout({ pointed: null });
    });
  }

  connectedCallback() {
    this.tabIndex = this.tabIndex >= 0 ? this.tabIndex : 0;
    const before = this.#controller && { scene: this.exportScene(), camera: this.getCameraState() };
    this.#controller = new GlobeController({
      container: this.#stage,
      locale: this.getAttribute('language') ?? 'en',
    });
    this.#openCallouts = { pointed: null, chosen: null };

    this.#controller.on('sceneChange', (scene) => {
      this.#currentScene = scene;
      this.#applyViewerUi(scene);
      this.#renderLegend(scene);
      this.#renderMarkerFilter(scene);
      this.#renderTimeFilter(scene);
      this.#usedFilters.delete('category');
      this.#usedFilters.delete('dates');
      this.#reapplyFilters(); // the search is still there
      this.#syncCelestialSelection(scene.planet?.id);
      this.#updateProjectionButton();
      this.#updateNavigationHud();
      this.#updateAttribution(scene);
      dispatchCustomEvent(this, 'sceneChange', scene);

      // Emit scene-loaded after a frame renders (textures may still be loading)
      if (!this.#sceneLoadedFired) {
        this.#sceneLoadedFired = true;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            dispatchCustomEvent(this, 'scene-loaded', scene);
          });
        });
      }

      // Update accessibility state
      this.#viewStateQuery.setRenderer(this.#controller.getActiveRenderer?.() ?? null);
      applyHostAttributes(this, scene, this.#viewStateQuery);
      clearTimeout(this.#describeDebounce);
      this.#describeDebounce = setTimeout(() => {
        if (this.#ariaLiveEl) {
          this.#ariaLiveEl.textContent = describeView(scene, this.#viewStateQuery, 'brief');
        }
      }, 500);
    });

    this.#stage.addEventListener('calloutClick', (event) => {
      const detail = event.detail;
      if (detail) {
        dispatchCustomEvent(this, 'inspectSelect', detail);
        if (detail.kind === 'marker') {
          dispatchCustomEvent(this, 'markerClick', detail.entity);
        }
      }
    });

    this.#renderCelestialOptions();
    this.setInspectMode(this.hasAttribute('inspect-mode'));
    const initialProjection = this.getAttribute('projection');
    if (initialProjection && initialProjection !== 'globe') {
      this.#controller.setProjection(initialProjection);
    }
    this.#updateProjectionButton();
    const currentScene = this.#controller.getScene();
    this.#currentScene = currentScene;
    this.#applyViewerUi(currentScene);
    this.#renderLegend(currentScene);
    this.#renderMarkerFilter(currentScene);
    this.#renderTimeFilter(currentScene);
    this.#syncCelestialSelection(currentScene.planet?.id);
    this.#updateNavigationHud();
    this.#attributionManager.attach(this.#root);
    this.#updateAttribution(currentScene);

    // --- Accessibility & Agent Interface ---
    this.#viewStateQuery.setRenderer(this.#controller.getActiveRenderer?.() ?? null);

    // Context menu
    this.#contextMenu = new ContextMenu({
      shadowRoot: this.#root,
      stage: this.#stage,
      viewStateQuery: this.#viewStateQuery,
      controller: this.#controller,
      onAction: (action, data) => this.#handleContextMenuAction(action, data),
    });

    // Agent API
    this.#agentAPI = createAgentAPI({
      viewer: this,
      viewStateQuery: this.#viewStateQuery,
      describer: { describeView },
      llmsTxt: { formatLlmsTxt },
      controller: this.#controller,
      onEdit: (edit) => dispatchCustomEvent(this, 'sceneEdit', edit),
    });
    this.globi = this.#agentAPI;
    if (!window.globi) {
      window.globi = this.#agentAPI;
    }
    if (!window.globiAll) window.globiAll = [];
    window.globiAll.push(this.#agentAPI);

    // aria-live region for view descriptions
    this.#ariaLiveEl = document.createElement('div');
    this.#ariaLiveEl.setAttribute('aria-live', 'polite');
    this.#ariaLiveEl.setAttribute('aria-atomic', 'true');
    this.#ariaLiveEl.setAttribute('aria-label', 'View description');
    this.#ariaLiveEl.className = 'sr-only';
    this.#ariaLiveEl.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);';
    this.#root.appendChild(this.#ariaLiveEl);

    // data-* attributes
    applyHostAttributes(this, currentScene, this.#viewStateQuery);

    // Listen for toggleLegend from controller (triggered by agent API)
    this.#controller.on('toggleLegend', () => {
      this.#legendVisible = !this.#legendVisible;
      this.#legend.classList.toggle('visible', this.#legendVisible);
    });

    const theme = this.getAttribute('theme');
    if (theme) {
      this.setTheme(theme);
    }

    // Read scene attribute set before element upgrade (e.g. SSR or setAttribute fallback)
    const sceneAttr = this.getAttribute('scene');
    if (sceneAttr) {
      try {
        const parsed = typeof sceneAttr === 'string' ? JSON.parse(sceneAttr) : sceneAttr;
        this.setScene(parsed);
      } catch (_) { /* invalid JSON — ignore */ }
    } else if (before?.scene.live) {
      // A live map goes on when the viewer is put back into the page
      this.setScene(before.scene, { keepView: true });
      this.flyTo({ lat: before.camera.centerLat, lon: before.camera.centerLon }, { zoom: before.camera.zoom });
    }

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      this.#controller.resize(rect.width, rect.height);
      this.#updateNavigationHud();
    });

    observer.observe(this);
    this._resizeObserver = observer;
    window.addEventListener('hashchange', this.#onHashChange);
  }

  disconnectedCallback() {
    window.removeEventListener('hashchange', this.#onHashChange);
    this._resizeObserver?.disconnect();
    this.#liveIss.stop();
    this.#stopFocusAnimation();
    // The browser won't report the end of touches that were going on
    this.#pointers.clear();
    this.#drag.active = false;
    this.#drag.undecided = false;
    this.#gestureStartZoom = null;
    this.#attributionManager.dispose();

    // Cleanup accessibility modules
    if (this.#contextMenu) {
      this.#contextMenu.destroy();
      this.#contextMenu = null;
    }
    if (this.#ariaLiveEl) {
      this.#ariaLiveEl.remove();
      this.#ariaLiveEl = null;
    }
    clearTimeout(this.#describeDebounce);

    // Remove agent API
    if (window.globi === this.#agentAPI) {
      const others = (window.globiAll ?? []).filter((a) => a !== this.#agentAPI);
      window.globi = others.length > 0 ? others[0] : undefined;
      if (!window.globi) delete window.globi;
    }
    if (window.globiAll) {
      window.globiAll = window.globiAll.filter((a) => a !== this.#agentAPI);
      if (window.globiAll.length === 0) delete window.globiAll;
    }
    this.#agentAPI = null;
    this.globi = null;

    this.#controller?.destroy();
  }

  attributeChangedCallback(name, _oldValue, newValue) {
    if (!this.#controller) {
      return;
    }

    if (name === 'language') {
      const scene = this.#controller.getScene();
      this.#controller.setScene({ ...scene, locale: newValue || 'en' });
      this.#syncControlLabels();
    }

    if (name === 'planet') {
      this.setPlanetPreset(newValue || 'earth');
    }

    if (name === 'theme') {
      this.setTheme(newValue || 'photo');
    }

    if (name === 'inspect-mode') {
      this.setInspectMode(newValue !== null);
    }

    if (name === 'projection') {
      if (this.#controller) {
        this.setProjection(newValue || 'globe');
      }
    }

    if (name === 'loading') {
      this.#controller.setLoading(newValue !== null);
    }
  }

  #syncControlLabels() {
    const locale = this.getAttribute('language') ?? 'en';
    this.#setControlButtonLabel(
      this.#fullscreenButton,
      this.#controller.t('fullscreen', locale),
      CONTROL_ICONS.fullscreen
    );
    this.#setControlButtonLabel(
      this.#legendButton,
      this.#controller.t('legend', locale),
      CONTROL_ICONS.legend
    );
    this.#setControlButtonLabel(
      this.#inspectButton,
      this.#controller.t('inspect', locale),
      CONTROL_ICONS.inspect
    );
    this.#celestialSelect.title = this.#controller.t('body', locale);
  }

  #setControlButtonLabel(button, label, iconMarkup) {
    if (!button) {
      return;
    }

    button.title = label;
    button.setAttribute('aria-label', label);

    if (this.#viewerUi.controlStyle === VIEWER_CONTROL_STYLE_ICON) {
      button.classList.add('icon-only');
      button.innerHTML = iconMarkup;
      return;
    }

    button.classList.remove('icon-only');
    button.textContent = label;
  }

  #updateProjectionButton() {
    if (!this.#projectionButton || !this.#controller) return;
    const projection = this.#controller.getProjection();
    const isGlobe = projection === 'globe';
    if (!isGlobe) this.#flatProjection = projection;
    // Use the same icon-injection approach as #setControlButtonLabel – content
    // is our own static SVG markup from CONTROL_ICONS, not user input.
    const iconSvg = isGlobe ? CONTROL_ICONS.projection : CONTROL_ICONS.globe;
    const label = isGlobe ? 'Switch to map view' : 'Switch to globe view';
    const range = document.createRange();
    range.selectNodeContents(this.#projectionButton);
    range.deleteContents();
    this.#projectionButton.appendChild(range.createContextualFragment(iconSvg));
    this.#projectionButton.title = label;
    this.#projectionButton.setAttribute('aria-label', label);
  }

  #buildThemeThumbnailSvg(theme, baseColor = '#1e90ff') {
    switch (theme) {
      case 'photo':
        return `<svg viewBox="0 0 26 26" xmlns="http://www.w3.org/2000/svg">
          <rect width="26" height="26" rx="3" fill="#0a0e1a"/>
          <circle cx="13" cy="13" r="8" fill="${baseColor}"/>
          <circle cx="16" cy="15" r="6" fill="#06091a" opacity="0.45"/>
        </svg>`;
      case 'wireframe-shaded':
        return `<svg viewBox="0 0 26 26" xmlns="http://www.w3.org/2000/svg">
          <rect width="26" height="26" rx="3" fill="#ffffff"/>
          <circle cx="13" cy="13" r="8" fill="none" stroke="#222" stroke-width="1.5"/>
          <ellipse cx="13" cy="13" rx="4" ry="8" fill="none" stroke="#222" stroke-width="1"/>
          <line x1="5" y1="13" x2="21" y2="13" stroke="#222" stroke-width="0.8"/>
        </svg>`;
      case 'wireframe-flat':
        return `<svg viewBox="0 0 26 26" xmlns="http://www.w3.org/2000/svg">
          <rect width="26" height="26" rx="3" fill="#ffffff"/>
          <circle cx="13" cy="13" r="8" fill="none" stroke="#333" stroke-width="1"/>
        </svg>`;
      case 'grayscale-shaded':
        return `<svg viewBox="0 0 26 26" xmlns="http://www.w3.org/2000/svg">
          <rect width="26" height="26" rx="3" fill="#ffffff"/>
          <defs><linearGradient id="gs" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#aaa"/><stop offset="100%" stop-color="#555"/>
          </linearGradient></defs>
          <circle cx="13" cy="13" r="8" fill="url(#gs)"/>
        </svg>`;
      case 'grayscale-flat':
        return `<svg viewBox="0 0 26 26" xmlns="http://www.w3.org/2000/svg">
          <rect width="26" height="26" rx="3" fill="#ffffff"/>
          <circle cx="13" cy="13" r="8" fill="#999"/>
        </svg>`;
      default:
        return `<svg viewBox="0 0 26 26" xmlns="http://www.w3.org/2000/svg">
          <rect width="26" height="26" rx="3" fill="#0a0e1a"/>
          <circle cx="13" cy="13" r="8" fill="${baseColor}"/>
        </svg>`;
    }
  }

  #updateThemeToggle() {
    if (!this.#themeToggleButton) return;
    const scene = this.#currentScene;
    const theme = scene?.theme ?? 'photo';
    const planet = resolvePlanetConfig(scene?.planet ?? {});

    if (this.#viewerUi.controlStyle === VIEWER_CONTROL_STYLE_ICON ||
        this.#themeToggleButton.classList.contains('icon-only')) {
      const svg = this.#buildThemeThumbnailSvg(theme, planet.baseColor);
      const range = document.createRange();
      range.selectNodeContents(this.#themeToggleButton);
      range.deleteContents();
      this.#themeToggleButton.appendChild(range.createContextualFragment(svg));
    } else {
      const label = theme.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      this.#themeToggleButton.textContent = label;
    }

    const nextIdx = (VALID_THEMES.indexOf(theme) + 1) % VALID_THEMES.length;
    const nextName = VALID_THEMES[nextIdx];
    this.#themeToggleButton.title = `Theme: ${theme} (click for ${nextName})`;
    this.#themeToggleButton.setAttribute('aria-label',
      `Current theme: ${theme}. Click to switch to ${nextName}`);
  }

  #applyViewerUi(scene) {
    this.#viewerUi = resolveViewerUiConfig(scene?.viewerUi);
    const hudVisibility = resolveNavigationHudVisibility(this.#viewerUi);

    this.#markerFilterSelect.classList.add('filter-hidden');
    this.#timeFilterWrap.classList.add('filter-hidden');
    this.#searchInput.hidden = !this.#viewerUi.showMarkerFilter;
    this.#celestialSelect.hidden = !this.#viewerUi.showBodySelector;
    this.#fullscreenButton.hidden = !this.#viewerUi.showFullscreenButton;
    this.#legendButton.hidden = !this.#viewerUi.showLegendButton;
    this.#inspectButton.hidden = !this.#viewerUi.showInspectButton;
    this.#projectionButton.hidden = !this.#viewerUi.showProjectionToggle;
    this.#themeToggleButton.hidden = !this.#viewerUi.showThemeToggle;
    this.#updateThemeToggle();

    if (!this.#viewerUi.showLegendButton) {
      this.#legendVisible = false;
      this.#legend.classList.remove('visible');
    } else {
      // Apply legendOpen initial state
      this.#legendVisible = this.#viewerUi.legendOpen;
      this.#legend.classList.toggle('visible', this.#legendVisible);
    }

    this.#compass.hidden = !hudVisibility.showCompass;
    this.#scale.hidden = !hudVisibility.showScale;
    this.#navHud.hidden = !hudVisibility.showNavHud;
    this.#attributionManager.setVisible(this.#viewerUi.showAttribution);

    this.#syncControlLabels();
  }

  #renderCelestialOptions() {
    this.#celestialSelect.innerHTML = '';

    for (const preset of this.#celestialPresets) {
      const option = document.createElement('option');
      option.value = preset.id;
      option.textContent = preset.kind === 'moon'
        ? `${preset.label} (Moon)`
        : preset.label;
      this.#celestialSelect.appendChild(option);
    }
  }

  #syncCelestialSelection(planetId) {
    const id = typeof planetId === 'string' && planetId.length > 0 ? planetId : 'earth';
    if (this.#celestialSelect.value !== id) {
      this.#celestialSelect.value = id;
    }
  }

  #renderMarkerFilter(scene) {
    const filters = scene?.filters ?? [];
    while (this.#markerFilterSelect.firstChild) {
      this.#markerFilterSelect.removeChild(this.#markerFilterSelect.firstChild);
    }

    if (filters.length === 0) {
      this.#markerFilterSelect.classList.add('filter-hidden');
      return;
    }

    const filter = filters[0];
    const allOption = document.createElement('option');
    allOption.value = 'all';
    allOption.textContent = `${filter.label}: All`;
    this.#markerFilterSelect.appendChild(allOption);

    for (const opt of filter.options) {
      if (opt.value === 'all') continue;
      const el = document.createElement('option');
      el.value = opt.value;
      el.textContent = opt.label;
      this.#markerFilterSelect.appendChild(el);
    }

    this.#markerFilterSelect.value = 'all';
    const showFilter = this.#viewerUi?.showMarkerFilter !== false;
    if (showFilter) {
      this.#markerFilterSelect.classList.remove('filter-hidden');
    }
  }

  #noteFilter(name) {
    this.#usedFilters.delete(name);
    this.#usedFilters.add(name);
  }

  #applyMarkerFilter(value, options) {
    if (!this.#controller) return;
    const scene = this.#currentScene ?? this.#controller.getScene();
    const filters = scene?.filters ?? [];
    const markers = scene?.markers ?? [];
    const arcs = scene?.arcs ?? [];
    const paths = scene?.paths ?? [];

    if (filters.length === 0 || value === 'all') {
      this.#controller.filterMarkers(null);
      this.#controller.filterCallouts(null);
      this.#controller.filterArcs(null);
      this.#controller.filterPaths(null);
      this.#updateLegendFilter(null);
      return;
    }

    const filter = filters[0];
    const selected = filter.options.find((o) => o.value === value);
    if (!selected) return;

    const filterCategories = new Set(selected.categories);
    const allFilteredCategories = new Set();
    for (const opt of filter.options) {
      if (opt.value !== 'all') {
        for (const cat of opt.categories) allFilteredCategories.add(cat);
      }
    }

    const categoryMatch = (cat) => {
      if (filterCategories.has(cat)) return true;
      if (!allFilteredCategories.has(cat)) return true;
      return false;
    };

    const matchingIds = markers
      .filter((m) => categoryMatch(m.category ?? 'default'))
      .map((m) => m.id);

    const matchingArcIds = arcs
      .filter((a) => categoryMatch(a.category ?? ''))
      .map((a) => a.id);

    const matchingPathIds = paths
      .filter((p) => categoryMatch(p.category ?? ''))
      .map((p) => p.id);

    this.#controller.filterMarkers(matchingIds);
    this.#controller.filterCallouts(matchingIds);
    this.#controller.filterArcs(matchingArcIds);
    this.#controller.filterPaths(matchingPathIds);
    this.#updateLegendFilter(matchingIds, options);
  }

  #renderTimeFilter(scene) {
    const tr = scene?.timeRange;
    if (!tr || !tr.min || !tr.max) {
      this.#timeFilterWrap.classList.add('filter-hidden');
      return;
    }
    this.#timeFromInput.min = tr.min;
    this.#timeFromInput.max = tr.max;
    this.#timeFromInput.value = tr.min;
    this.#timeToInput.min = tr.min;
    this.#timeToInput.max = tr.max;
    this.#timeToInput.value = tr.max;
    this.#timeFilterWrap.classList.remove('filter-hidden');
  }

  #applyTimeFilter(options) {
    if (!this.#controller) return;
    const scene = this.#currentScene ?? this.#controller.getScene();
    const markers = scene?.markers ?? [];
    const fromVal = this.#timeFromInput.value;
    const toVal = this.#timeToInput.value;

    if (!fromVal && !toVal) {
      this.#controller.filterMarkers(null);
      this.#controller.filterCallouts(null);
      return;
    }

    const fromMs = fromVal ? new Date(fromVal).getTime() : -Infinity;
    const toMs = toVal ? new Date(toVal + 'T23:59:59Z').getTime() : Infinity;

    const matchingIds = markers
      .filter((m) => {
        if (!m.timestamp) return true;
        const ms = new Date(m.timestamp).getTime();
        if (!Number.isFinite(ms)) return true;
        return ms >= fromMs && ms <= toMs;
      })
      .map((m) => m.id);

    this.#controller.filterMarkers(matchingIds);
    this.#controller.filterCallouts(matchingIds);
    this.#updateLegendFilter(matchingIds, options);
  }

  #updateNavigationHud() {
    if (!this.#controller) {
      return;
    }

    const camera = this.#controller.getCameraState?.() ?? {
      centerLon: 0,
      centerLat: 0,
      zoom: 1,
    };

    dispatchCustomEvent(this, 'cameraChange', camera);

    if (this.#compassArrow) {
      const { rotation, tilt, dotOpacity } = computeNorthArrowState(camera);
      this.#compassArrow.style.setProperty('--compass-arrow-rotation', `${rotation.toFixed(1)}deg`);
      this.#compassArrow.style.setProperty('--compass-arrow-tilt', `${(-tilt).toFixed(1)}deg`);
      const compassEl = this.#compassArrow.parentElement;
      if (compassEl) {
        compassEl.style.setProperty('--compass-dot-opacity', dotOpacity.toFixed(2));
      }
    }

    const scene = this.#currentScene ?? this.#controller.getScene();
    const width = Math.max(1, this.#stage?.clientWidth || this.clientWidth || 800);
    const height = Math.max(1, this.#stage?.clientHeight || this.clientHeight || 500);

    const flatMapKmPerPx = this.#controller.getScaleAtCenter?.();
    let scale;
    if (flatMapKmPerPx != null) {
      const targetPx = 96;
      const targetKm = flatMapKmPerPx * targetPx;
      const km = chooseScaleKilometers(targetKm);
      const px = km / flatMapKmPerPx;
      scale = { kilometers: km, pixels: px, label: `${km} km` };
    } else {
      scale = computeScaleBar({
        width,
        height,
        zoom: camera.zoom,
        planetRadiusRatio: scene?.planet?.radius ?? 1,
        targetPixels: 96,
      });
    }

    if (this.#scaleBar) {
      const pixels = Math.max(18, Math.round(scale.pixels));
      this.#scaleBar.style.width = `${pixels}px`;
    }
    if (this.#scaleLabel) {
      this.#scaleLabel.textContent = scale.label;
    }

    clearTimeout(this.#attributionDebounce);
    this.#attributionDebounce = setTimeout(() => {
      const scene = this.#currentScene ?? this.#controller?.getScene();
      if (scene) this.#updateAttribution(scene);
    }, 200);
  }

  #updateHudTint(scene) {
    const overlayTint = scene?.overlayTint;
    const surfaceTint = scene?.surfaceTint;
    if (!overlayTint) return;

    // Tint navigation HUD (compass, scale bar)
    if (this.#navHud) {
      const hud = this.#navHud;
      hud.style.setProperty('--hud-accent', overlayTint);
      hud.style.setProperty('--hud-accent-glow', overlayTint + '99');
      hud.style.setProperty('--hud-accent-faint', overlayTint + '33');
      hud.style.setProperty('--hud-accent-shadow', overlayTint + '59');
      hud.style.setProperty('--hud-scale-border', overlayTint + 'b8');
      hud.style.setProperty('--hud-scale-bg', overlayTint + 'd6');
      hud.style.setProperty('--hud-scale-fg', '#ffffff');
      hud.style.setProperty('--hud-scale-text', '#ffffff');
    }

    // Tint control buttons — white text on tinted semi-transparent background
    const host = this.#root.host ?? this;
    host.style.setProperty('--ctrl-border', overlayTint);
    host.style.setProperty('--ctrl-bg', overlayTint + '40');
    host.style.setProperty('--ctrl-fg', '#ffffff');
    host.style.setProperty('--ctrl-host-bg', surfaceTint || (overlayTint + '18'));
  }

  #updateAttribution(scene) {
    if (!this.#viewerUi.showAttribution) {
      this.#attributionManager.setVisible(false);
      return;
    }
    this.#attributionManager.setVisible(true);

    const projectFn = (point) => this.#controller?.projectPointToClient(point) ?? null;
    const canvasRect = this.#controller?.getCanvasRect();
    if (!canvasRect) return;
    this.#attributionManager.update(scene, projectFn, canvasRect);
  }

  #searchMarkers(scene, q) {
    const locale = scene?.locale ?? 'en';
    return shownEntities(scene?.markers).filter((m) => {
      const name = (m.name?.[locale] ?? m.name?.en ?? '').toLowerCase();
      const desc = (m.description?.[locale] ?? m.description?.en ?? '').toLowerCase();
      const id = (m.id ?? '').toLowerCase();
      return name.includes(q) || desc.includes(q) || id.includes(q);
    });
  }

  #onSearch(query) {
    if (!this.#controller) return;
    const scene = this.#currentScene ?? this.#controller.getScene();
    const q = (query ?? '').trim().toLowerCase();
    this.#noteFilter('search');

    if (!q) {
      // Reset: show all callouts and legend items
      this.#activeSearchIds = null;
      this.#controller.filterCallouts(null);
      this.#updateLegendFilter(null);
      dispatchCustomEvent(this, 'searchResults', { query: '', matches: [] });
      return;
    }

    const matches = this.#searchMarkers(scene, q);
    const matchIds = matches.map((m) => m.id);
    this.#activeSearchIds = matchIds;
    this.#controller.filterCallouts(matchIds);
    this.#updateLegendFilter(matchIds);
    dispatchCustomEvent(this, 'searchResults', { query: q, matches });

    if (matches.length === 1) {
      const marker = matches[0];
      this.#animateFocusTo({ lat: marker.lat, lon: marker.lon }, { durationMs: 700 });
    }
  }

  #updateLegendFilter(matchingIds, { scroll = true } = {}) {
    if (!matchingIds) {
      // Reset all legend items to full opacity and normal weight
      for (const [, row] of this.#legendItems) {
        row.style.opacity = '1';
        row.querySelector('.legend-label').style.fontWeight = '';
      }
      return;
    }
    const ids = new Set(matchingIds);
    let firstMatch = null;
    for (const [id, row] of this.#legendItems) {
      const match = ids.has(id);
      row.style.opacity = match ? '1' : '0.2';
      row.querySelector('.legend-label').style.fontWeight = match ? '700' : '';
      if (match && !firstMatch) firstMatch = row;
    }
    // Scroll legend to first matching item
    if (scroll && firstMatch && this.#legend) {
      firstMatch.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  #peekLegendItem(markerId) {
    if (!this.#activeSearchIds) return;
    const ids = new Set(this.#activeSearchIds);
    if (ids.has(markerId)) return; // already highlighted

    // Temporarily undim this legend item
    const row = this.#legendItems.get(markerId);
    if (row) {
      row.style.opacity = '1';
      row.querySelector('.legend-label').style.fontWeight = '700';
    }

    // Temporarily undim callout
    const peekIds = [...this.#activeSearchIds, markerId];
    this.#controller.filterCallouts(peekIds);

    // Restore after 2 seconds
    clearTimeout(this.#legendPeekTimeout);
    this.#legendPeekTimeout = setTimeout(() => {
      if (this.#activeSearchIds) {
        this.#controller.filterCallouts(this.#activeSearchIds);
        this.#updateLegendFilter(this.#activeSearchIds);
      }
    }, 2000);
  }

  #stopFocusAnimation() {
    if (!this.#focusFrame) {
      return;
    }
    cancelAnimationFrame(this.#focusFrame);
    this.#focusFrame = 0;
    this.#controller?.resumeIdleRotation();
  }

  #animateFocusTo(target, options = {}) {
    if (!this.#controller) {
      return;
    }

    const startCamera = this.#controller.getCameraState?.() ?? {
      centerLon: 0,
      centerLat: 0,
      zoom: 1,
    };
    const startPos = { lat: startCamera.centerLat, lon: startCamera.centerLon };
    const endPos = {
      lat: Number(target?.lat ?? 0),
      lon: Number(target?.lon ?? 0),
    };
    const startZoom = startCamera.zoom;
    const targetZoom = options.zoom != null ? Number(options.zoom) : startZoom;
    const useZoomArc = options.zoomArc === true;
    const durationMs = Math.max(120, Number(options.durationMs ?? 700));
    const startedAt = performance.now();

    // Compute angular distance for zoom arc dip scaling
    const dLat = endPos.lat - startPos.lat;
    const dLon = endPos.lon - startPos.lon;
    const angularDist = Math.sqrt(dLat * dLat + dLon * dLon);

    this.#stopFocusAnimation();

    // Pause idle rotation so it doesn't fight the animation
    this.#controller.pauseIdleRotation();

    const tick = (now) => {
      const elapsed = Math.max(0, now - startedAt);
      const t = Math.min(1, elapsed / durationMs);
      const next = interpolateCameraState(startPos, endPos, t);

      let zoom;
      if (useZoomArc) {
        zoom = interpolateZoomArc(startZoom, targetZoom, angularDist, t);
      } else {
        zoom = startZoom + (targetZoom - startZoom) * t;
      }

      // The flat map only changes its zoom for a target that has one
      const place = { lat: next.lat, lon: next.lon };
      this.#controller.flyTo(target?.zoom != null ? { ...place, zoom } : place, { zoom });
      this.#updateNavigationHud();

      if (t >= 1) {
        this.#focusFrame = 0;
        this.#controller.resumeIdleRotation();
        return;
      }
      this.#focusFrame = requestAnimationFrame(tick);
    };

    this.#focusFrame = requestAnimationFrame(tick);
  }

  #renderLegend(scene) {
    const locale = scene.locale;
    const markers = shownEntities(scene.markers);
    const filters = scene.filters ?? [];

    while (this.#legend.firstChild) {
      this.#legend.removeChild(this.#legend.firstChild);
    }
    this.#legendItems.clear();

    const sections = groupMarkersByFilter(markers, filters, locale);

    for (const section of sections) {
      if (section.label) {
        const header = document.createElement('div');
        header.className = 'legend-section-header';
        header.textContent = section.label;
        this.#legend.appendChild(header);
      }

      for (const marker of section.markers) {
        const row = document.createElement('button');
        row.className = 'legend-item';
        row.type = 'button';

        const symbol = getLegendSymbol(marker);
        const symbolNode = document.createElement('span');
        symbolNode.className = `legend-symbol ${symbol.shape}${symbol.pulse ? ' pulse' : ''}`;
        symbolNode.style.setProperty('--legend-symbol-color', symbol.color);
        if (symbol.assetUri) {
          symbolNode.style.background = `url("${symbol.assetUri}") center/contain no-repeat`;
          symbolNode.style.border = 'none';
          symbolNode.style.boxShadow = 'none';
        }
        if (symbol.shape === 'text') {
          symbolNode.textContent = 'T';
        }

        const labelNode = document.createElement('span');
        labelNode.className = 'legend-label';
        labelNode.textContent = marker.name?.[locale] ?? marker.name?.en ?? marker.id;

        row.append(symbolNode, labelNode);
        row.addEventListener('click', () => {
          // The space station has moved since
          const current = this.#currentScene.markers.find(({ id }) => id === marker.id) ?? marker;
          this.#animateFocusTo({ lat: current.lat, lon: current.lon }, { durationMs: 800 });
          dispatchCustomEvent(this, 'markerClick', current);
          this.#peekLegendItem(marker.id);
        });
        this.#legend.appendChild(row);
        this.#legendItems.set(marker.id, row);
      }
    }
  }

  #onKeyboard(event) {
    const delta = 4;
    if (!this.#controller) {
      return;
    }

    const scene = this.#controller.getScene();

    if (event.key === 'Escape' && this.#attributionManager.isPanelOpen()) {
      this.#attributionManager.closePanel();
      return;
    }

    let updated = false;
    let cancelledFocus = false;

    const cancelFocusIfNeeded = () => {
      if (!cancelledFocus) {
        this.#stopFocusAnimation();
        cancelledFocus = true;
      }
    };

    if (event.key === 'ArrowUp') {
      cancelFocusIfNeeded();
      this.#controller.panBy(0, delta);
      dispatchCustomEvent(this, 'keyboardNavigate', { axis: 'lat', amount: delta, scene });
      updated = true;
    }
    if (event.key === 'ArrowDown') {
      cancelFocusIfNeeded();
      this.#controller.panBy(0, -delta);
      dispatchCustomEvent(this, 'keyboardNavigate', { axis: 'lat', amount: -delta, scene });
      updated = true;
    }
    if (event.key === 'ArrowLeft') {
      cancelFocusIfNeeded();
      this.#controller.panBy(-delta, 0);
      dispatchCustomEvent(this, 'keyboardNavigate', { axis: 'lon', amount: -delta, scene });
      updated = true;
    }
    if (event.key === 'ArrowRight') {
      cancelFocusIfNeeded();
      this.#controller.panBy(delta, 0);
      dispatchCustomEvent(this, 'keyboardNavigate', { axis: 'lon', amount: delta, scene });
      updated = true;
    }
    if (event.key === '+' || event.key === '=') {
      cancelFocusIfNeeded();
      this.#controller.zoomBy(0.08);
      dispatchCustomEvent(this, 'keyboardNavigate', { axis: 'zoom', amount: 0.08, scene });
      updated = true;
    }
    if (event.key === '-') {
      cancelFocusIfNeeded();
      this.#controller.zoomBy(-0.08);
      dispatchCustomEvent(this, 'keyboardNavigate', { axis: 'zoom', amount: -0.08, scene });
      updated = true;
    }

    if (updated) {
      this.#updateNavigationHud();
    }
  }

  #onPointerDown(event) {
    event.preventDefault();
    // Only further fingers join the pointers already down
    if (event.pointerType !== 'touch' || event.isPrimary) {
      this.#pointers.clear();
      this.#gestureStartZoom = null; // in case Safari never reported its end
    }
    this.#pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const isPinch = this.#pointers.size > 1;
    // A pinch is never a click, however little the fingers move
    this.#drag.travel = isPinch ? Infinity : 0;
    this.#drag.pressed = event.target.closest?.('.globe-callout-label, .globe-callout-badge')?.dataset ?? null;

    this.#grab();
    this.#drag.undecided = event.pointerType === 'touch' && !isPinch && !this.#drag.active && canPageScroll(this);
    if (this.#drag.undecided) {
      // A camera flight goes on, so a tap has to remember what it was aimed at
      this.#drag.target = this.#controller.hitTest(event.clientX, event.clientY);
      this.#drag.marker = this.#controller.markerAt(event.clientX, event.clientY);
    } else {
      this.#startDrag();
    }
    this.#stage.setPointerCapture?.(event.pointerId);
  }

  /** From here on the pointers move the globe. */
  #startDrag() {
    this.#stopFocusAnimation();
    this.#drag.undecided = false;
    if (!this.#drag.active) {
      this.#drag.active = true;
      this.#controller.startDrag();
    }
    this.#controller.pauseIdleRotation();
    this.#grab();
    this.#stage.style.cursor = 'grabbing';
  }

  /**
   * Keep the browser from scrolling the page. One finger up or down is left to
   * a page that can scroll, so readers get past the globe; sideways it turns
   * the globe (touch-action: pan-y). Two fingers always belong to the globe.
   */
  #onTouch(event) {
    // The browser doesn't scroll while another finger rests beside the globe
    if (event.touches.length > 1 && this.#drag.undecided) this.#startDrag();
    // Not the first touchstart: without it, labels would get no click
    if (event.touches.length > 1 || (event.type === 'touchmove' && !this.#drag.undecided)) event.preventDefault();
  }

  /** Take hold of the globe where the pointer, or the middle of two fingers, is now. */
  #grab() {
    const frame = pinchFrame([...this.#pointers.values()]);
    // Surface grab: find the geographic point under the cursor
    const grabLatLon = this.#controller.screenToLatLon(frame.x, frame.y);
    Object.assign(this.#drag, frame, {
      ts: performance.now(),
      grabLatLon, // null if off-disk
      wasOffDisk: !grabLatLon,
      // Zoom for off-disk fallback scaling
      zoom: this.#controller.getCameraState().zoom,
    });
  }

  #onPointerMove(event) {
    const pointer = this.#pointers.get(event.pointerId);
    if (!pointer || !this.#controller) return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;

    const { x, y, distance } = pinchFrame([...this.#pointers.values()]);
    if (this.#drag.undecided) {
      // Up or down, the browser takes the finger to scroll (pointercancel), on a
      // busy page only after a while. Sideways, it turns the globe.
      const dx = Math.abs(x - this.#drag.x);
      const dy = Math.abs(y - this.#drag.y);
      const moved = Math.hypot(dx, dy);
      this.#drag.travel = Math.max(this.#drag.travel, moved);
      if (moved > 10 && dx > dy) this.#startDrag();
      return;
    }
    const lastDistance = this.#drag.distance;
    this.#dragTo(x, y);
    if (distance !== lastDistance) {
      // Fingers closer than this count as touching, so the ratio stays sensible
      const minDistance = 10;
      this.#pinchTo(x, y, this.#drag.zoom * Math.max(distance, minDistance) / Math.max(lastDistance, minDistance));
      this.#grab();
    }
    this.#updateNavigationHud();
  }

  #dragTo(x, y) {
    const dx = x - this.#drag.x;
    const dy = y - this.#drag.y;
    this.#drag.travel += Math.abs(dx) + Math.abs(dy);

    if (this.#drag.grabLatLon) {
      // Surface-grab mode: raycast to find current lat/lon under cursor
      const currentLatLon = this.#controller.screenToLatLon(x, y);

      if (currentLatLon) {
        // On-disk: compute geographic delta so grab point tracks cursor
        const deltaLon = this.#drag.grabLatLon.lon - currentLatLon.lon;
        const deltaLat = this.#drag.grabLatLon.lat - currentLatLon.lat;
        this.#controller.panBy(deltaLon, deltaLat);

        // Re-anchor grab point after each panBy to prevent feedback loop.
        // The panBy rotation is an approximation (non-linear projection),
        // so re-anchoring eliminates accumulated error each frame.
        const reanchored = this.#controller.screenToLatLon(x, y);
        if (reanchored) {
          this.#drag.grabLatLon = reanchored;
        }
        this.#drag.wasOffDisk = false;
      } else {
        // Off-disk fallback: zoom-scaled screen deltas
        this.#drag.wasOffDisk = true;
        this.#panByScreenDelta(dx, dy);
      }
    } else {
      // Started off-disk: always use screen-delta fallback
      this.#panByScreenDelta(dx, dy);
    }

    this.#drag.x = x;
    this.#drag.y = y;
    this.#drag.ts = performance.now();
  }

  #onHoverMove(event) {
    if (this.#drag.active || !this.#controller) return;
    const hit = this.#controller.hitTest(event.clientX, event.clientY);
    // Looking for the marker takes time, so only where a label waits for the mouse
    const waits = this.#currentScene.markers.some(({ calloutMode }) => calloutMode === 'hover');
    const marker = waits ? this.#controller.markerAt(event.clientX, event.clientY) : null;
    const pointed = marker?.calloutMode === 'hover' ? marker.id : null;
    this.#openCallout({ pointed });
    this.#stage.style.cursor = hit || pointed ? 'pointer' : '';

    if (this.#coordHud) {
      const latLon = this.#controller.screenToLatLon(event.clientX, event.clientY);
      if (latLon) {
        const lat = latLon.lat.toFixed(2);
        const lon = latLon.lon.toFixed(2);
        const ns = latLon.lat >= 0 ? 'N' : 'S';
        const ew = latLon.lon >= 0 ? 'E' : 'W';
        this.#coordHud.textContent = `${Math.abs(lat)}° ${ns}, ${Math.abs(lon)}° ${ew}`;
        this.#coordHud.classList.add('visible');
      } else {
        this.#coordHud.classList.remove('visible');
      }
    }
  }

  #panByScreenDelta(dx, dy) {
    // BUG112: not a canvas, because the one of the view not in use measures 0x0
    const rect = this.#stage.getBoundingClientRect();
    const globeScreenRadius = Math.min(rect.width, rect.height) * 0.45 * this.#drag.zoom;
    const coefficient = (180 / Math.PI) / globeScreenRadius;
    // BUG8e: the view moves against the pointer, so the globe follows the hand
    this.#controller.panBy(-dx * coefficient, dy * coefficient);
  }

  /**
   * A click on a marker or its label opens it, if it waits for one. Any other click closes it.
   * An undecided tap counts where it began, as the map may have moved on since.
   */
  #chooseCallout(event, undecided) {
    const { clusterId, markerId } = this.#drag.pressed ?? {};
    if (clusterId) return; // the button of a group
    const marker = markerId
      ? this.#currentScene.markers.find(({ id }) => id === markerId)
      : undecided ? this.#drag.marker : this.#controller.markerAt(event.clientX, event.clientY);
    const mode = marker?.calloutMode;
    // A finger can't point without touching, so a tap also opens "hover" labels. A pen acts the same.
    const opens = mode === 'click' || (mode === 'hover' && event.pointerType !== 'mouse');
    this.#openCallout({ chosen: opens ? marker.id : null });
  }

  #openCallout(change) {
    const before = Object.values(this.#openCallouts);
    Object.assign(this.#openCallouts, change);
    const now = Object.values(this.#openCallouts);
    if (now.some((id, i) => id !== before[i])) this.#controller.setOpenCallouts(now.filter(Boolean));
  }

  #onPointerUp(event) {
    if (!this.#pointers.delete(event.pointerId)) {
      return;
    }
    this.#stage.releasePointerCapture?.(event.pointerId);
    if (this.#pointers.size > 0) {
      // The fingers still down carry on from where they are
      this.#grab();
      return;
    }
    const { undecided, target } = this.#drag;
    if (this.#drag.active) {
      this.#drag.active = false;
      this.#controller.endDrag();
      this.#controller.resumeIdleRotation();
    }
    this.#drag.undecided = false;
    this.#drag.grabLatLon = null;
    this.#drag.wasOffDisk = false;
    this.#stage.style.cursor = '';

    const isClick = event.type !== 'pointercancel' && this.#drag.travel < 6;
    if (isClick && event.button === 0) this.#chooseCallout(event, undecided);
    if (isClick) {
      this.#stopFocusAnimation();
      const hit = undecided ? this.#inspect(target) : this.inspectAt(event.clientX, event.clientY);
      if (hit || this.#inspectMode) return;
    }
    if (isClick && this.#attributionManager.isPanelOpen()) {
      this.#attributionManager.closePanel();
    }
    // No inertia — globe stops immediately
  }

  #onWheel(event) {
    if (!this.#controller) return;
    event.preventDefault();
    // Chrome, Edge and Firefox report a trackpad pinch as a wheel with ctrlKey
    const isPinch = event.ctrlKey;
    if (isPinch && this.#gestureStartZoom !== null) return;
    this.#stopFocusAnimation();

    if (isPinch) {
      this.#pinchTo(event.clientX, event.clientY, this.#controller.getCameraState().zoom * wheelPinchFactor(event));
    } else {
      this.#zoomAt(event.clientX, event.clientY, -event.deltaY * 0.0015);
    }
    this.#updateNavigationHud();
  }

  /** Safari's own events for a trackpad pinch. iOS sends them along with the touches. */
  #onSafariGesture(event) {
    event.preventDefault(); // or Safari zooms the page
    if (!this.#controller) return;

    if (event.type === 'gesturestart') {
      if (this.#pointers.size > 1) return;
      this.#stopFocusAnimation();
      this.#controller.pauseIdleRotation();
      this.#gestureStartZoom = this.#controller.getCameraState().zoom;
      return;
    }
    if (this.#gestureStartZoom === null) return;
    if (event.type === 'gestureend') {
      this.#gestureStartZoom = null;
      // A finger or mouse button still holding the globe resumes it later
      if (!this.#drag.active) this.#controller.resumeIdleRotation();
      return;
    }
    if (this.#pointers.size > 1) return;
    this.#pinchTo(event.clientX, event.clientY, this.#gestureStartZoom * event.scale);
    this.#updateNavigationHud();
  }

  /**
   * Zoom to a level and hold the place under the given point. #zoomAt is only
   * close, and a pinch adds up many steps, so this moves the camera further, but
   * only while that brings the place nearer to the point.
   */
  #pinchTo(x, y, zoom) {
    const place = this.#controller.screenToLatLon(x, y);
    const oldZoom = this.#controller.getCameraState().zoom;
    this.#zoomAt(x, y, zoom - oldZoom);
    if (!place) return;

    const miss = (now) => (now ? greatCircleDistanceDegrees(now, place) : Infinity);
    // Zooming out can push the place to where only a camera at the pole would
    // hold it. Slow progress is the sign of that, and then #zoomAt has to do.
    const limit = zoom < oldZoom ? 0.5 : 1;
    let now = this.#controller.screenToLatLon(x, y);
    let share = 1;
    for (let attempt = 0; attempt < 4 && now && miss(now) > 1e-4; attempt++) {
      const before = this.#controller.getCameraState();
      this.#controller.panBy(shortestLongitudeDelta(now.lon, place.lon) * share, (place.lat - now.lat) * share);
      const next = this.#controller.screenToLatLon(x, y);
      if (miss(next) < miss(now) * limit) {
        now = next;
      } else {
        const after = this.#controller.getCameraState();
        this.#controller.panBy(before.centerLon - after.centerLon, before.centerLat - after.centerLat);
        share /= 2;
      }
    }
  }

  /** Zoom by an amount and keep the place under the given point about where it is. */
  #zoomAt(x, y, delta) {
    const cursorLatLon = this.#controller.screenToLatLon(x, y);
    const oldZoom = this.#controller.getCameraState().zoom;
    this.#controller.zoomBy(delta);
    const state = this.#controller.getCameraState();

    if (cursorLatLon && oldZoom !== state.zoom) {
      const factor = 1 - oldZoom / state.zoom;
      this.#controller.panBy(
        // The short way round, also across the date line
        shortestLongitudeDelta(state.centerLon, cursorLatLon.lon) * factor,
        (cursorLatLon.lat - state.centerLat) * factor
      );
    }
  }

  toggleFullscreen() {
    if (!document.fullscreenElement) {
      this.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }

  async #handleContextMenuAction(action, data) {
    const scene = this.#controller.getScene();
    switch (action) {
      case 'copyCoordinates':
        if (data) this.#copyToClipboard(`${data.lat.toFixed(4)}, ${data.lon.toFixed(4)}`);
        break;
      case 'copyLlmsTxt':
        this.#copyToClipboard(formatLlmsTxt(scene, this.#viewStateQuery));
        break;
      case 'copyDescription':
        this.#copyToClipboard(describeView(scene, this.#viewStateQuery, data?.level ?? 'brief'));
        break;
      case 'dropMarker':
        if (data) {
          this.#agentAPI.addMarker({ name: 'New marker', lat: data.lat, lon: data.lon });
        }
        break;
      case 'flyToCenter':
        if (data) this.flyTo({ lat: data.lat, lon: data.lon });
        break;
      case 'flyToMarker':
        if (data) this.flyTo({ lat: data.lat, lon: data.lon });
        break;
      case 'inspectMarker':
        this.setInspectMode(true);
        dispatchCustomEvent(this, 'inspectSelect', { kind: 'marker', entity: data });
        break;
      case 'inspectRegion':
        this.setInspectMode(true);
        dispatchCustomEvent(this, 'inspectSelect', { kind: 'region', entity: data });
        break;
      case 'copyMarkerInfo': {
        const name = typeof data.name === 'string' ? data.name : (data.name?.en ?? '');
        this.#copyToClipboard(`${name} (${data.lat}, ${data.lon})`);
        break;
      }
      case 'copyRegionInfo': {
        const name = typeof data.name === 'string' ? data.name : (data.name?.en ?? '');
        this.#copyToClipboard(name);
        break;
      }
      case 'export': {
        const targetScene = data.scope === 'visible'
          ? this.#buildVisibleScene(scene)
          : scene;
        let output;
        if (data.format === 'json') output = exportSceneToJSON(targetScene);
        else if (data.format === 'geojson') output = JSON.stringify(exportSceneToGeoJSON(targetScene), null, 2);
        else if (data.format === 'obj') output = exportSceneToOBJ(targetScene);
        if (output) this.#downloadText(output, `globi-scene.${data.format}`, data.format === 'json' ? 'application/json' : 'text/plain');
        break;
      }
      case 'copyAsImage': {
        try {
          const blob = await this.captureScreenshot();
          if (navigator.clipboard?.write) {
            await navigator.clipboard.write([
              new ClipboardItem({ 'image/png': blob }),
            ]);
          } else {
            this.#downloadBlob(blob, 'globi-screenshot.png');
          }
        } catch (_) {
          // Fallback: try download
          try {
            const blob = await this.captureScreenshot();
            this.#downloadBlob(blob, 'globi-screenshot.png');
          } catch (err) {
            console.warn('[globi] Copy as image failed:', err);
          }
        }
        break;
      }
      case 'openStudio':
        await this.openStudio();
        break;
    }
  }

  #onHashChange = () => {
    this.#studioAddressDone = false;
    this.#openStudioFromAddress();
  };

  /** Opens Studio if the page address names this globe, once the page has given it a scene. */
  #openStudioFromAddress() {
    if (!this.#hasScene || this.#studioAddressDone || window.__studioOverlay) return;
    if (studioTarget() !== studioName(this)) return;
    this.#studioAddressDone = true;
    // Pages often move the camera right after setScene()
    setTimeout(() => {
      if (this.isConnected && studioTarget() === studioName(this)) this.openStudio();
    });
  }

  /** Opens this viewer's scene in Globi Studio, on top of the page. */
  async openStudio() {
    const scene = this.#controller.getScene();
    // Resolve Studio base: explicit attribute > auto-detect from module origin > fallback
    let studioBase = this.getAttribute('studio-base');
    if (!studioBase) {
      // Derive from the viewer module's own URL so Studio loads from the
      // same origin even when the globe is embedded on a third-party host.
      // Dev:  .../src/components/globi-viewer.js → .../studio/
      // Dist: .../dist/globi.js                 → .../studio/
      try {
        const moduleUrl = new URL(import.meta.url);
        const pathParts = moduleUrl.pathname.split('/');
        // Drop path segments to reach the project root:
        //   Dev:  /src/components/globi-viewer.js → pop 3 (file, components, src)
        //   Dist: /dist/globi.js                  → pop 2 (file, dist)
        pathParts.pop(); // filename
        const parentDir = pathParts[pathParts.length - 1];
        pathParts.pop(); // "components" or "dist"
        if (parentDir === 'components') {
          pathParts.pop(); // "src" — one more level in dev layout
        }
        studioBase = moduleUrl.origin + pathParts.join('/') + '/studio/';
      } catch (_) {
        studioBase = '/studio/';
      }
    }
    // Embed current camera state into scene for Studio to restore
    const cameraState = this.getCameraState();
    const sceneWithCamera = { ...scene };
    if (cameraState) {
      sceneWithCamera._cameraState = cameraState;
    }
    const json = JSON.stringify(sceneWithCamera);
    try {
      sessionStorage.setItem('globi-studio-scene', json);
    } catch (_) { /* quota exceeded — the overlay reads the scene from this viewer */ }

    // Try loading Studio: single-file bundle first, then multi-file, then new tab
    let opened = false;
    // 1. Try single-file bundle (globi-studio.js next to globi.js in dist/)
    try {
      const moduleUrl = new URL(import.meta.url);
      const dirParts = moduleUrl.pathname.split('/');
      dirParts.pop(); // remove filename
      const bundleUrl = moduleUrl.origin + dirParts.join('/') + '/globi-studio.js';
      const { StudioOverlay } = await import(bundleUrl);
      const overlay = new StudioOverlay(this, { studioBase });
      await overlay.open();
      opened = true;
    } catch (_) { /* bundle not available */ }
    // 2. Try multi-file (separate studioOverlay.js + app.js + styles.css)
    if (!opened) {
      try {
        const { StudioOverlay } = await import(studioBase + 'studioOverlay.js');
        const overlay = new StudioOverlay(this, { studioBase });
        await overlay.open();
        opened = true;
      } catch (_) { /* multi-file not available */ }
    }
    // 3. Fall back to opening Studio in a new tab
    if (!opened) {
      window.open(studioBase + 'index.html', '_blank');
    }
  }

  #copyToClipboard(text) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => this.#copyFallback(text));
    } else {
      this.#copyFallback(text);
    }
  }

  #copyFallback(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }

  #buildVisibleScene(scene) {
    const visible = this.#viewStateQuery.getVisibleEntities(scene);
    return { ...scene, markers: visible.markers, arcs: visible.arcs, paths: visible.paths, regions: visible.regions };
  }

  #downloadText(text, filename, mimeType = 'text/plain') {
    const blob = new Blob([text], { type: mimeType });
    this.#downloadBlob(blob, filename);
  }

  #downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  setInspectMode(enabled) {
    const next = Boolean(enabled);
    this.#inspectMode = next;
    this.#inspectButton?.classList.toggle('active', next);

    if (next) {
      if (!this.hasAttribute('inspect-mode')) {
        this.setAttribute('inspect-mode', '');
      }
    } else if (this.hasAttribute('inspect-mode')) {
      this.removeAttribute('inspect-mode');
    }
  }

  getInspectMode() {
    return this.#inspectMode;
  }

  inspectAt(clientX, clientY) {
    return this.#inspect(this.#controller?.hitTest(clientX, clientY) ?? null);
  }

  #inspect(hit) {
    dispatchCustomEvent(this, 'inspectSelect', hit);
    if (hit?.kind === 'marker') {
      dispatchCustomEvent(this, 'markerClick', hit.entity);
    }
    return hit;
  }

  get loading() {
    return this.hasAttribute('loading');
  }

  set loading(value) {
    if (value) {
      this.setAttribute('loading', '');
    } else {
      this.removeAttribute('loading');
    }
  }

  /**
   * Shows a map.
   *
   * @param {object} scene
   * @param {object} [options]
   * @param {boolean} [options.keepView] - for changes of the map on show: leaves the camera
   *   alone, and the flat map that the button leads to
   * @returns {object} the scene as stored
   */
  setScene(scene, { keepView = false } = {}) {
    this.#sceneLoadedFired = false;
    const result = this.#controller.setScene(scene);
    if (!keepView && result.projection === 'globe') this.#flatProjection = DEFAULT_FLAT_PROJECTION; // BUG104
    this.#syncCelestialSelection(result.planet?.id);
    this.#updateHudTint(scene);
    // Apply initial camera position if provided
    const { lat, lon, zoom } = (!keepView && scene.camera) || {};
    const hasPlace = Number.isFinite(lat) && Number.isFinite(lon);
    const hasZoom = Number.isFinite(zoom);
    if (hasPlace || hasZoom) {
      const { centerLat, centerLon } = this.getCameraState();
      this.flyTo(
        { ...(hasPlace ? { lat, lon } : { lat: centerLat, lon: centerLon }), ...(hasZoom ? { zoom } : {}) },
        { durationMs: 1200, zoomArc: true }
      );
    }
    this.#followIss(result);
    this.#hasScene = true;
    this.#openStudioFromAddress();
    return result;
  }

  // Studio shows a still map: live positions would look like edits and get in their way
  #followIss(scene) {
    this.#liveIss.stop();
    if (scene.live === 'iss' && this.isConnected && !this.closest('#studio')) this.#liveIss.start();
  }

  #recordIss(track, timeMs) {
    const before = this.#currentScene;
    const { scene, redrawn } = this.#controller.updateItems(issItems(before, track, timeMs));
    this.#currentScene = scene;
    if (scene.dataSources.length > before.dataSources.length) this.#updateAttribution(scene);
    if (!redrawn) return;
    this.#renderLegend(scene);
    applyHostAttributes(this, scene, this.#viewStateQuery);
    this.#reapplyFilters();
  }

  // Puts the filters and the search of the reader back on a map that was drawn again, in
  // the order in which they were used, as the last one wins. Without scrolling, as the
  // reader did nothing just now.
  #reapplyFilters() {
    // The globe starts without filters when it is drawn; the flat map keeps the last ones
    if (this.#controller.getProjection() !== 'globe') {
      for (const filter of ['filterMarkers', 'filterCallouts', 'filterArcs', 'filterPaths']) this.#controller[filter](null);
    }
    const options = { scroll: false };
    for (const name of this.#usedFilters) {
      if (name === 'category') this.#applyMarkerFilter(this.#markerFilterSelect.value, options);
      if (name === 'dates') this.#applyTimeFilter(options);
      if (name === 'search') {
        const query = this.#searchInput.value.trim().toLowerCase();
        this.#activeSearchIds = query ? this.#searchMarkers(this.#currentScene, query).map(({ id }) => id) : null;
        this.#controller.filterCallouts(this.#activeSearchIds);
        this.#updateLegendFilter(this.#activeSearchIds, options);
      }
    }
  }

  setStudioOptions(opts) {
    this.#controller.setStudioOptions(opts);
  }

  setPlanet(config) {
    if (typeof config === 'string') {
      return this.setPlanetPreset(config);
    }
    const result = this.#controller.setPlanet(config);
    this.#syncCelestialSelection(result.planet?.id);
    dispatchCustomEvent(this, 'planetChange', result.planet);
    return result;
  }

  setPlanetPreset(presetId) {
    const nextId = typeof presetId === 'string' && presetId.length > 0
      ? presetId
      : 'earth';
    const result = this.#controller.setPlanet({ id: nextId });
    this.#syncCelestialSelection(result.planet?.id);
    dispatchCustomEvent(this, 'planetChange', result.planet);
    return result;
  }

  getCelestialPresets() {
    return this.#celestialPresets.map((entry) => ({ ...entry }));
  }

  getPlanetPreset() {
    const scene = this.#controller.getScene();
    return getCelestialPreset(scene.planet?.id);
  }

  setTheme(theme) {
    const scene = this.#controller.getScene();
    const result = this.#controller.setScene({
      ...scene,
      theme: theme || 'photo',
    });
    dispatchCustomEvent(this, 'themeChange', result.theme);
    return result;
  }

  setProjection(projection) {
    this.#controller.setProjection(projection);
    // The map that takes over doesn't know the reader's choices yet (BUG103)
    this.#reapplyFilters();
    this.#updateProjectionButton();
    dispatchCustomEvent(this, 'projectionChange', projection);
  }

  getTheme() {
    return this.#controller.getScene().theme;
  }

  setViewerUi(viewerUi = {}) {
    const scene = this.#controller.getScene();
    const result = this.#controller.setScene({
      ...scene,
      viewerUi: mergeViewerUiConfig(scene.viewerUi, viewerUi),
    });
    return { ...result.viewerUi };
  }

  getViewerUi() {
    return resolveViewerUiConfig(this.#controller.getScene().viewerUi);
  }

  setMarkers(markers) {
    return this.#controller.setMarkers(markers);
  }

  setPaths(paths) {
    return this.#controller.setPaths(paths);
  }

  setArcs(arcs) {
    return this.#controller.setArcs(arcs);
  }

  setRegions(regions) {
    return this.#controller.setRegions(regions);
  }

  setAnimations(animations) {
    return this.#controller.setAnimations(animations);
  }

  flyTo(target, options) {
    this.#stopFocusAnimation();
    const durationMs = Number(options?.durationMs ?? 0);
    if (durationMs > 0) {
      this.#animateFocusTo(target, {
        durationMs,
        zoom: target?.zoom ?? options?.zoom,
        zoomArc: options?.zoomArc ?? false,
      });
      return undefined;
    }
    const result = this.#controller.flyTo(target, options);
    this.#updateNavigationHud();
    return result;
  }

  projectPointToClient(point) {
    return this.#controller?.projectPointToClient(point) ?? null;
  }

  exportScene() {
    return this.#controller.getScene();
  }

  screenToLatLon(x, y) {
    return this.#controller?.screenToLatLon(x, y) ?? null;
  }

  hitTest(x, y) {
    return this.#controller?.hitTest(x, y) ?? null;
  }

  setPreview(data) {
    this.#controller?.setPreview(data);
  }

  clearPreview() {
    this.#controller?.clearPreview();
  }

  captureScreenshot(options) {
    if (!this.#controller) return Promise.reject(new Error('Viewer not initialised'));
    return this.#controller.captureScreenshot(options);
  }

  getCameraState() {
    return this.#controller?.getCameraState() ?? null;
  }
}

export function registerGlobiViewer() {
  if (!customElements.get('globi-viewer')) {
    customElements.define('globi-viewer', GlobiViewerElement);
  }
}
