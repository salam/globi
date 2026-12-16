const ARC_HANDLE_RADIUS = 14; // px around the handle that count as a hit
const ARC_HEIGHT_PER_PX = 0.005;

export class SelectTool {
  constructor({ controller, onSelect, onDeselect, onMove, onPointEditMode, onArcHeightChange, onDragStart, onDragCancel }) {
    this._controller = controller;
    this._onSelect = onSelect;
    this._onDeselect = onDeselect;
    this._onMove = onMove;
    this._onPointEditMode = onPointEditMode;
    this._onArcHeightChange = onArcHeightChange;
    this._onDragStart = onDragStart;
    this._onDragCancel = onDragCancel;
    this._arcHandle = null; // { id, screenX, screenY }
    this._arcDrag = null;   // { id, lastY }
    this._dragging = false;
    this._dragEntityId = null;
    this._mouseDownPos = null;
  }

  activate() {}
  deactivate() { this._dragging = false; this._dragEntityId = null; this._mouseDownPos = null; this._arcDrag = null; }

  setArcHandle(handle) { this._arcHandle = handle; }
  clearArcHandle() { this._arcHandle = null; this._arcDrag = null; }

  isOnArcHandle(x, y) {
    if (!this._arcHandle) return false;
    return Math.hypot(x - this._arcHandle.screenX, y - this._arcHandle.screenY) <= ARC_HANDLE_RADIUS;
  }

  handleClick(event) {
    // Ignore clicks that were actually drags/pans (mouse moved > 4px)
    if (this._mouseDownPos) {
      const dx = event.clientX - this._mouseDownPos.x;
      const dy = event.clientY - this._mouseDownPos.y;
      if (dx * dx + dy * dy > 16) return;
    }
    if (this.isOnArcHandle(event.clientX, event.clientY)) return;
    const hit = this._controller.hitTest(event.clientX, event.clientY);
    if (hit) { this._onSelect(hit); } else { this._onDeselect(); }
  }

  handleMouseDown(event) {
    this._mouseDownPos = { x: event.clientX, y: event.clientY };
    if (this.isOnArcHandle(event.clientX, event.clientY)) {
      this._arcDrag = { id: this._arcHandle.id, lastY: event.clientY };
      this._onDragStart?.();
      return;
    }
    const hit = this._controller.hitTest(event.clientX, event.clientY);
    if (hit && hit.kind === 'marker') {
      this._dragging = true;
      this._dragEntityId = hit.id;
      this._onDragStart?.();
    }
  }

  handleMouseMove(event) {
    if (this._arcDrag) {
      const delta = (this._arcDrag.lastY - event.clientY) * ARC_HEIGHT_PER_PX;
      this._arcDrag.lastY = event.clientY;
      if (delta) this._onArcHeightChange?.(this._arcDrag.id, delta);
      return;
    }
    if (!this._dragging) return;
    const latLon = this._controller.screenToLatLon(event.clientX, event.clientY);
    if (latLon) this._onMove(this._dragEntityId, latLon);
  }

  handleMouseUp() { this._dragging = false; this._dragEntityId = null; this._arcDrag = null; }

  /** The press turned into a pinch, or the browser took it away: undo the drag. */
  handleCancel() {
    const wasDragging = this._dragging || this._arcDrag;
    this.handleMouseUp();
    if (wasDragging) this._onDragCancel?.();
  }

  handleDoubleClick(event) {
    const hit = this._controller.hitTest(event.clientX, event.clientY);
    if (hit && (hit.kind === 'region' || hit.kind === 'path')) {
      if (this._onPointEditMode) this._onPointEditMode(hit.id);
    }
  }
}
