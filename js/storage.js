/**
 * Gestor de Persistencia Local (LocalStorage + respaldo JSON)
 * Clave principal: 'hidroexam-canales-v1'
 * Soporta adaptador inyectable para pruebas deterministas en Node.js.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.HIDRO_Storage = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const STORAGE_KEY = 'hidroexam-canales-v1';

  function createMemoryAdapter() {
    const store = new Map();
    return {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k)
    };
  }

  function resolveDefaultAdapter() {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        const testKey = '__hidro_probe__';
        globalThis.localStorage.setItem(testKey, '1');
        globalThis.localStorage.removeItem(testKey);
        return globalThis.localStorage;
      }
    } catch (_err) {
      // Fallback limpio a memoria si LocalStorage está deshabilitado
    }
    return createMemoryAdapter();
  }

  function getDefaultState() {
    return {
      version: 1,
      theme: 'light',
      studentName: 'Estudiante ASUC00436',
      topicStatus: {},
      srs: {},
      examHistory: [],
      activeExam: null,
      missedObjectiveIds: [],
      missedWrittenIds: [],
      studySeconds: 0,
      gradingConfig: {
        objPoint: 1,
        writtenWeights: [3, 3, 4]
      },
      planChecks: {},
      updatedAt: null
    };
  }

  function sanitizeState(raw) {
    const base = getDefaultState();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;

    return {
      version: 1,
      theme: raw.theme === 'dark' ? 'dark' : 'light',
      studentName: typeof raw.studentName === 'string' && raw.studentName.trim()
        ? raw.studentName.trim().slice(0, 60)
        : base.studentName,
      topicStatus: raw.topicStatus && typeof raw.topicStatus === 'object' && !Array.isArray(raw.topicStatus)
        ? { ...raw.topicStatus }
        : {},
      srs: raw.srs && typeof raw.srs === 'object' && !Array.isArray(raw.srs)
        ? { ...raw.srs }
        : {},
      examHistory: Array.isArray(raw.examHistory) ? raw.examHistory.slice(0, 100) : [],
      activeExam: raw.activeExam && typeof raw.activeExam === 'object' ? raw.activeExam : null,
      missedObjectiveIds: Array.isArray(raw.missedObjectiveIds)
        ? [...new Set(raw.missedObjectiveIds.filter(x => typeof x === 'string'))]
        : [],
      missedWrittenIds: Array.isArray(raw.missedWrittenIds)
        ? [...new Set(raw.missedWrittenIds.filter(x => typeof x === 'string'))]
        : [],
      studySeconds: typeof raw.studySeconds === 'number' && raw.studySeconds >= 0
        ? Math.floor(raw.studySeconds)
        : 0,
      gradingConfig: raw.gradingConfig &&
        typeof raw.gradingConfig.objPoint === 'number' &&
        Array.isArray(raw.gradingConfig.writtenWeights) &&
        raw.gradingConfig.writtenWeights.length === 3
        ? {
            objPoint: raw.gradingConfig.objPoint,
            writtenWeights: raw.gradingConfig.writtenWeights.map(Number)
          }
        : base.gradingConfig,
      planChecks: raw.planChecks && typeof raw.planChecks === 'object' && !Array.isArray(raw.planChecks)
        ? { ...raw.planChecks }
        : {},
      updatedAt: raw.updatedAt || null
    };
  }

  function createStorage(customAdapter) {
    const adapter = customAdapter || resolveDefaultAdapter();

    function load() {
      try {
        const raw = adapter.getItem(STORAGE_KEY);
        if (!raw) return getDefaultState();
        const parsed = JSON.parse(raw);
        return sanitizeState(parsed);
      } catch (_err) {
        return getDefaultState();
      }
    }

    function save(state) {
      const next = sanitizeState(state);
      next.updatedAt = new Date().toISOString();
      adapter.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    }

    function update(mutator) {
      const curr = load();
      const draft = JSON.parse(JSON.stringify(curr));
      const updated = mutator(draft) || draft;
      return save(updated);
    }

    function recordMissed(missedObj, missedWrt, resolvedObj, resolvedWrt) {
      return update((st) => {
        const objSet = new Set(st.missedObjectiveIds);
        for (const id of resolvedObj || []) objSet.delete(id);
        for (const id of missedObj || []) objSet.add(id);

        const wrtSet = new Set(st.missedWrittenIds);
        for (const id of resolvedWrt || []) wrtSet.delete(id);
        for (const id of missedWrt || []) wrtSet.add(id);

        st.missedObjectiveIds = [...objSet];
        st.missedWrittenIds = [...wrtSet];
        return st;
      });
    }

    function exportProgress() {
      const current = load();
      return JSON.stringify({
        app: 'HIDROEXAM-ASUC00436',
        exportedAt: new Date().toISOString(),
        data: current
      }, null, 2);
    }

    function importProgress(jsonString) {
      if (typeof jsonString !== 'string' || !jsonString.trim()) {
        throw new Error('Archivo JSON vacío.');
      }
      const parsed = JSON.parse(jsonString);
      const payload = parsed && parsed.data ? parsed.data : parsed;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new Error('Estructura de respaldo inválida.');
      }
      if (!('topicStatus' in payload) && !('srs' in payload) && !('examHistory' in payload)) {
        throw new Error('El archivo no contiene progreso válido de HIDROEXAM.');
      }
      return save(payload);
    }

    function resetProgress() {
      adapter.removeItem(STORAGE_KEY);
      return save(getDefaultState());
    }

    return {
      STORAGE_KEY,
      load,
      save,
      update,
      recordMissed,
      exportProgress,
      importProgress,
      resetProgress
    };
  }

  return {
    STORAGE_KEY,
    createMemoryAdapter,
    getDefaultState,
    createStorage
  };
});
