/**
 * 行路表エディタのアプリケーション状態管理（Undo / localStorage自動保存対応）
 */
import { deepClone, normalizeDocument, calcDrivingMinutes } from './schema.js';

const STORAGE_KEY = 'ykhmmbus_schedule_doc_v2';
const MAX_HISTORY = 30;

export function createStore(initialDoc) {
  let doc = normalizeDocument(initialDoc);
  let pageIndex = 0;
  let activeTab = 'meta'; // 'meta' | 'stations' | 'trips' | 'turnarounds' | 'boxes'
  let selectedTripId = doc.pages[0]?.trips?.[0]?.id || null;
  let selectedStationId = null;
  let selectedTurnaroundId = null;
  let selectedBoxId = doc.pages[0]?.boxes?.[0]?.id || null;
  const undoStack = [];
  const listeners = new Set();

  const ui = {
    showHandwriting: true,
    showCase: false,
    showEstimated: true,
    showGrid: false,
    printMode: 'a4-multi', // 'a4-multi' | 'a4-single' | 'a6-direct'
    zoom: 1,
    hasMsPGothic: true,
    dismissedFontWarning: false,
  };

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
    } catch {
      // ignore storage quota errors
    }
  }

  function notify(reason = 'update') {
    for (const fn of listeners) {
      fn(reason);
    }
  }

  function pushUndo() {
    undoStack.push(deepClone(doc));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
  }

  return {
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    getDoc() {
      return doc;
    },

    getPage() {
      if (pageIndex >= doc.pages.length) pageIndex = Math.max(0, doc.pages.length - 1);
      return doc.pages[pageIndex];
    },

    getPageIndex() {
      return pageIndex;
    },

    getActiveTab() {
      return activeTab;
    },

    getSelectedTripId() {
      const page = this.getPage();
      if (!page.trips.some((t) => t.id === selectedTripId)) {
        selectedTripId = page.trips[0]?.id || null;
      }
      return selectedTripId;
    },

    getSelectedStationId() {
      const page = this.getPage();
      if (selectedStationId && !page.stations.some((s) => s.id === selectedStationId)) {
        selectedStationId = null;
      }
      return selectedStationId;
    },

    getSelectedTurnaroundId() {
      const page = this.getPage();
      if (selectedTurnaroundId && !page.turnarounds.some((t) => t.id === selectedTurnaroundId)) {
        selectedTurnaroundId = null;
      }
      return selectedTurnaroundId;
    },

    getSelectedBoxId() {
      const page = this.getPage();
      if (!page.boxes.some((b) => b.id === selectedBoxId)) {
        selectedBoxId = page.boxes[0]?.id || null;
      }
      return selectedBoxId;
    },

    getUi() {
      return ui;
    },

    canUndo() {
      return undoStack.length > 0;
    },

    recordUndoSnapshot() {
      pushUndo();
    },

    setActiveTab(tab) {
      activeTab = tab;
      notify('tab');
    },

    setSelectedTripId(id) {
      selectedTripId = id;
      selectedStationId = null;
      selectedTurnaroundId = null;
      notify('selection');
    },

    setSelectedStationId(id) {
      selectedStationId = id;
      selectedTurnaroundId = null;
      notify('selection');
    },

    setSelectedTurnaroundId(id) {
      selectedTurnaroundId = id;
      selectedStationId = null;
      notify('selection');
    },

    setSelectedBoxId(id) {
      selectedBoxId = id;
      selectedStationId = null;
      selectedTurnaroundId = null;
      notify('selection');
    },

    setPageIndex(idx) {
      if (idx >= 0 && idx < doc.pages.length) {
        pageIndex = idx;
        selectedTripId = doc.pages[pageIndex].trips[0]?.id || null;
        selectedStationId = null;
        selectedTurnaroundId = null;
        selectedBoxId = doc.pages[pageIndex].boxes[0]?.id || null;
        notify('page');
      }
    },

    setUi(patch) {
      Object.assign(ui, patch);
      notify('ui');
    },

    mutate(mutator, { recordUndo = true, reason = 'doc', syncDriving = true } = {}) {
      if (recordUndo) pushUndo();
      const prevDriving = doc.meta.drivingMinutes;
      mutator(doc, this.getPage(), pageIndex);
      // 乗務自動補完がONかつ手動で乗務時分自体を書き換えた直後でない場合、全便から自動補完
      if (syncDriving && doc.meta.autoDriving !== false && doc.meta.drivingMinutes === prevDriving) {
        const calc = calcDrivingMinutes(doc, {
          includeTriangles: doc.meta.drivingIncludeTriangle !== false,
        });
        doc.meta.drivingMinutes = calc.countedTrips > 0 ? String(calc.total) : '';
        if (calc.countedTrips > 0 && Array.isArray(doc.meta.estimatedFields)) {
          doc.meta.estimatedFields = doc.meta.estimatedFields.filter((f) => f !== 'drivingMinutes');
        }
      }
      if (pageIndex >= doc.pages.length) {
        pageIndex = Math.max(0, doc.pages.length - 1);
      }
      persist();
      notify(reason);
    },

    loadDocument(nextDoc, { save = true } = {}) {
      pushUndo();
      doc = normalizeDocument(nextDoc);
      pageIndex = 0;
      selectedTripId = doc.pages[0]?.trips?.[0]?.id || null;
      selectedStationId = null;
      selectedTurnaroundId = null;
      selectedBoxId = doc.pages[0]?.boxes?.[0]?.id || null;
      if (save) persist();
      notify('load');
    },

    undo() {
      if (undoStack.length === 0) return;
      doc = undoStack.pop();
      if (pageIndex >= doc.pages.length) pageIndex = doc.pages.length - 1;
      persist();
      notify('undo');
    },

    tryRestoreSaved() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        doc = normalizeDocument(parsed);
        pageIndex = 0;
        selectedTripId = doc.pages[0]?.trips?.[0]?.id || null;
        selectedBoxId = doc.pages[0]?.boxes?.[0]?.id || null;
        return true;
      } catch {
        return false;
      }
    },
  };
}
