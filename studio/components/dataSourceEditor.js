import { showModal } from './modal.js';

/**
 * DataSourceEditor — modal dialog for managing scene data sources (attribution).
 *
 * A dataSource has: { id, name, shortName, url, description, license }
 */
export class DataSourceEditor {
  constructor({ getScene, onChange }) {
    this._getScene = getScene;
    this._onChange = onChange;
  }

  open() {
    const scene = this._getScene();
    const sources = (scene.dataSources || []).map(ds => ({ ...ds }));

    const content = document.createElement('div');
    content.className = 'datasource-editor';

    // Sources list
    const listHeader = document.createElement('div');
    listHeader.style.cssText = 'font-weight: 600; margin-bottom: 8px; color: #ddd;';
    listHeader.textContent = 'Data Sources';
    content.appendChild(listHeader);

    const hint = document.createElement('div');
    hint.style.cssText = 'font-size: 11px; color: #667; margin-bottom: 12px;';
    hint.textContent = 'Manage attribution sources. Entities can reference these via their Source ID.';
    content.appendChild(hint);

    const sourcesList = document.createElement('div');
    sourcesList.className = 'datasource-list';
    content.appendChild(sourcesList);

    const renderSources = () => {
      while (sourcesList.firstChild) sourcesList.removeChild(sourcesList.firstChild);
      for (let i = 0; i < sources.length; i++) {
        sourcesList.appendChild(this._renderSource(sources, i, scene, renderSources));
      }
      if (sources.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size: 12px; color: #556; padding: 12px; text-align: center;';
        empty.textContent = 'No data sources yet.';
        sourcesList.appendChild(empty);
      }
    };
    renderSources();

    // Add source button
    const addBtn = document.createElement('button');
    addBtn.className = 'preview-btn';
    addBtn.style.cssText = 'margin-top: 8px; font-size: 11px; padding: 4px 12px;';
    addBtn.textContent = '+ Add Source';
    addBtn.addEventListener('click', () => {
      const idx = sources.length + 1;
      sources.push({
        id: `source-${idx}`,
        name: '',
        shortName: '',
        url: '',
        description: '',
        license: '',
      });
      renderSources();
    });
    content.appendChild(addBtn);

    // Save / Cancel buttons
    const actions = document.createElement('div');
    actions.style.cssText = 'display: flex; gap: 8px; justify-content: flex-end; margin-top: 20px; border-top: 1px solid #2a2a4a; padding-top: 12px;';

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'preview-btn';
    cancelBtn.style.cssText = 'font-size: 12px; padding: 5px 16px;';
    cancelBtn.textContent = 'Cancel';

    const saveBtn = document.createElement('button');
    saveBtn.className = 'preview-btn';
    saveBtn.style.cssText = 'font-size: 12px; padding: 5px 16px; background: #3a5a9a; color: #fff;';
    saveBtn.textContent = 'Save';

    actions.appendChild(cancelBtn);
    actions.appendChild(saveBtn);
    content.appendChild(actions);

    const close = showModal('Data Sources', content);

    cancelBtn.addEventListener('click', () => close());
    saveBtn.addEventListener('click', () => {
      // Remove entries with empty name
      const valid = sources.filter(s => s.name.trim());
      // Auto-generate id from name if still default
      for (const s of valid) {
        if (!s.id || s.id.startsWith('source-')) {
          s.id = s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        }
        if (!s.shortName.trim()) {
          s.shortName = s.name.slice(0, 4).toUpperCase();
        }
      }
      // Keep the dialog open when the change is refused, so nothing typed is lost
      if (this._onChange(valid) !== false) close();
    });
  }

  _renderSource(sources, index, scene, rerender) {
    const src = sources[index];
    const card = document.createElement('div');
    card.style.cssText = 'background: #12122a; border: 1px solid #2a2a4a; border-radius: 6px; padding: 10px; margin-bottom: 8px;';

    // Top row: name + reference count + delete
    const topRow = document.createElement('div');
    topRow.style.cssText = 'display: flex; gap: 8px; align-items: center; margin-bottom: 6px;';

    const nameInput = document.createElement('input');
    nameInput.className = 'field-input';
    nameInput.type = 'text';
    nameInput.value = src.name;
    nameInput.placeholder = 'Source name';
    nameInput.style.flex = '1';
    nameInput.addEventListener('change', () => { src.name = nameInput.value; });
    topRow.appendChild(nameInput);

    // Reference count
    const refCount = this._countReferences(src.id, scene);
    if (refCount > 0) {
      const badge = document.createElement('span');
      badge.style.cssText = 'font-size: 10px; color: #8a8; background: #1a2a1a; padding: 1px 6px; border-radius: 3px; white-space: nowrap;';
      badge.textContent = `${refCount} ref${refCount > 1 ? 's' : ''}`;
      badge.title = `${refCount} entit${refCount > 1 ? 'ies' : 'y'} reference this source`;
      topRow.appendChild(badge);
    }

    const delBtn = document.createElement('button');
    delBtn.className = 'preview-btn';
    delBtn.style.cssText = 'font-size: 11px; padding: 2px 8px; color: #f66;';
    delBtn.textContent = '\u00d7';
    delBtn.title = 'Remove source';
    delBtn.addEventListener('click', () => {
      sources.splice(index, 1);
      rerender();
    });
    topRow.appendChild(delBtn);
    card.appendChild(topRow);

    // Detail fields in a compact grid
    const grid = document.createElement('div');
    grid.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr; gap: 4px 8px;';

    grid.appendChild(this._makeSmallField('Short Name', src.shortName, v => { src.shortName = v; }));
    grid.appendChild(this._makeSmallField('ID', src.id, v => { src.id = v; }));
    grid.appendChild(this._makeSmallField('URL', src.url, v => { src.url = v; }, 'url'));
    grid.appendChild(this._makeSmallField('License', src.license, v => { src.license = v; }));

    card.appendChild(grid);

    // Description (full width)
    const descLabel = document.createElement('div');
    descLabel.style.cssText = 'font-size: 10px; color: #888; margin-top: 6px; margin-bottom: 2px;';
    descLabel.textContent = 'Description';
    card.appendChild(descLabel);

    const descInput = document.createElement('input');
    descInput.className = 'field-input';
    descInput.type = 'text';
    descInput.value = src.description;
    descInput.placeholder = 'Brief description of this data source';
    descInput.addEventListener('change', () => { src.description = descInput.value; });
    card.appendChild(descInput);

    return card;
  }

  _makeSmallField(label, value, onChange, type = 'text') {
    const wrapper = document.createElement('div');

    const lbl = document.createElement('div');
    lbl.style.cssText = 'font-size: 10px; color: #888; margin-bottom: 1px;';
    lbl.textContent = label;
    wrapper.appendChild(lbl);

    const input = document.createElement('input');
    input.className = 'field-input';
    input.type = type;
    input.value = value;
    input.style.fontSize = '11px';
    input.addEventListener('change', () => { onChange(input.value); });
    wrapper.appendChild(input);

    return wrapper;
  }

  _countReferences(sourceId, scene) {
    if (!sourceId) return 0;
    let count = 0;
    for (const col of ['markers', 'paths', 'arcs', 'regions']) {
      for (const entity of scene[col] || []) {
        if (entity.sourceId === sourceId) count++;
      }
    }
    return count;
  }
}
