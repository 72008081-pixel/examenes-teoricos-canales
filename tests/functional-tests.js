/**
 * Testeo N.o 4A — Pruebas Funcionales Integrales de Módulos JS
 * Verifica: Storage, Flashcards SRS, Adaptive Learning, ExamEngine (10 exámenes + 7 modos) y Analytics SVG.
 * Ejecución: node tests/functional-tests.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const StorageApi = require('../js/storage.js');
const Grading = require('../js/grading-engine.js');
const Flashcards = require('../js/flashcards.js');
const Adaptive = require('../js/adaptive-learning.js');
const ExamEngine = require('../js/exam-engine.js');
const Analytics = require('../js/analytics.js');

const REPO_ROOT = path.resolve(__dirname, '..');
const readJson = f => JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', f), 'utf8'));

const banks = {
  theory: readJson('theory.json'),
  flashcards: readJson('flashcards.json'),
  questions: readJson('questions.json'),
  rubrics: readJson('rubrics.json'),
  exams: readJson('exams.json')
};

let checks = 0;
function check(name, fn) {
  fn();
  checks++;
}

// 1. Storage: persistencia, errores resueltos, export/import y reset
const mem = StorageApi.createMemoryAdapter();
const store = StorageApi.createStorage(mem);

check('Storage initial default state & save/load', () => {
  const st0 = store.load();
  assert.strictEqual(st0.theme, 'light');
  assert.strictEqual(st0.studySeconds, 0);
  store.update(st => {
    st.theme = 'dark';
    st.studentName = 'Ulises Test';
    st.topicStatus.T01 = 'aprendido';
    return st;
  });
  const st1 = store.load();
  assert.strictEqual(st1.theme, 'dark');
  assert.strictEqual(st1.studentName, 'Ulises Test');
  assert.strictEqual(st1.topicStatus.T01, 'aprendido');
});

check('Storage recordMissed agrega fallos y elimina resueltos', () => {
  store.recordMissed(['OBJ-001', 'OBJ-002'], ['DEV-01'], [], []);
  let st = store.load();
  assert.deepStrictEqual(st.missedObjectiveIds.sort(), ['OBJ-001', 'OBJ-002']);
  assert.deepStrictEqual(st.missedWrittenIds, ['DEV-01']);

  store.recordMissed(['OBJ-003'], [], ['OBJ-001'], ['DEV-01']);
  st = store.load();
  assert.deepStrictEqual(st.missedObjectiveIds.sort(), ['OBJ-002', 'OBJ-003']);
  assert.deepStrictEqual(st.missedWrittenIds, []);
});

check('Storage exportProgress / importProgress con validación y reset', () => {
  const exported = store.exportProgress();
  assert.throws(() => store.importProgress('{invalid json'), /JSON|Unexpected|Expected/i);
  assert.throws(() => store.importProgress('{"foo": 123}'), /inválida|válido/);

  store.resetProgress();
  assert.strictEqual(store.load().topicStatus.T01, undefined);

  const restored = store.importProgress(exported);
  assert.strictEqual(restored.theme, 'dark');
  assert.strictEqual(restored.topicStatus.T01, 'aprendido');
});

// 2. Flashcards SRS intradía
check('Flashcards SRS review intervals y cola priorizada (vencidas -> nuevas -> futuras)', () => {
  const t0 = 1700000000000;
  let srs = {};
  const r1 = Flashcards.reviewCard(srs, 'FC-001', 'domino', t0); // +120m
  srs = r1.updatedSrs;
  const r2 = Flashcards.reviewCard(srs, 'FC-002', 'no_lo_se', t0); // +1m
  srs = r2.updatedSrs;

  // En t0 + 2 min: FC-002 está vencida, FC-003 es nueva, FC-001 es futura
  const qDue = Flashcards.buildQueue(banks.flashcards, srs, {}, t0 + 120000);
  assert.strictEqual(qDue[0].id, 'FC-002');
  assert.strictEqual(qDue[1].id, 'FC-003');
  assert.strictEqual(qDue[qDue.length - 1].id, 'FC-001');

  const qOnlyDue = Flashcards.buildQueue(banks.flashcards, srs, { onlyDue: true }, t0 + 120000);
  assert.ok(qOnlyDue.some(c => c.id === 'FC-002'));
  assert.ok(!qOnlyDue.some(c => c.id === 'FC-001'));

  const stats = Flashcards.getStats(banks.flashcards, srs, t0 + 120000);
  assert.strictEqual(stats.total, 160);
  assert.strictEqual(stats.seen, 2);
  assert.strictEqual(stats.mastered, 1);
  assert.strictEqual(stats.dueNow, 1);
});

// 3. Adaptive Learning & 9h Schedule
check('Adaptive computeBlockMastery y Plan 9h (14 tramos)', () => {
  const freshState = StorageApi.getDefaultState();
  const rec0 = Adaptive.getNextRecommendation(freshState, banks);
  assert.strictEqual(rec0.mode, 'diagnostico');

  const st1 = store.load();
  const mastery = Adaptive.computeBlockMastery(st1, banks);
  assert.strictEqual(mastery.length, 12);
  assert.ok(mastery[0].masteryPct > 0);
  const t24 = banks.theory.topics.find(t => t.id === 'T24');
  assert.strictEqual(t24.sourceStatus, 'complemento_silabo');

  const weak = Adaptive.getWeakBlocks(mastery, 3);
  assert.strictEqual(weak.length, 3);

  const plan = Adaptive.getNineHourPlanProgress({ planChecks: { 'slot-01': true, 'slot-02': true } });
  assert.strictEqual(plan.totalCount, 14);
  assert.strictEqual(plan.completedCount, 2);
  assert.strictEqual(plan.percentage, 14);
});

// 4. ExamEngine: 10 exámenes fijos + 7 modos especiales + calificación 20/20
check('ExamEngine EX-01..EX-10 estructura, calificación perfecta 20/20 y pesos', () => {
  for (const ex of banks.exams) {
    const sess = ExamEngine.buildFixedExamSession(ex.id, banks, 'practica');
    assert.strictEqual(sess.objectives.length, 10);
    assert.strictEqual(sess.writtens.length, 3);

    const objAns = {};
    for (const q of sess.objectives) objAns[q.id] = q.correctIndex;
    const wrtAns = {};
    for (const w of sess.writtens) wrtAns[w.id] = banks.rubrics[w.id].modelAnswer;

    const evalRes = ExamEngine.evaluateExam(sess, objAns, wrtAns, banks, Grading);
    assert.ok(evalRes.score20 >= 18.5 && evalRes.score20 <= 20, `${ex.id} perfecto obtuvo ${evalRes.score20}/20`);
  }
});

check('ExamEngine los 7 modos especiales se generan y evalúan sin errores', () => {
  const stWithErr = store.load();
  for (const modeMeta of ExamEngine.SPECIAL_MODES) {
    const sess = ExamEngine.buildSpecialModeSession(modeMeta.id, banks, stWithErr, Adaptive);
    assert.ok(sess.objectives.length + sess.writtens.length > 0, `Modo ${modeMeta.id} vacío`);
    const objAns = {};
    for (const q of sess.objectives) objAns[q.id] = q.correctIndex;
    const wrtAns = {};
    for (const w of sess.writtens) wrtAns[w.id] = banks.rubrics[w.id].modelAnswer;

    const ev = ExamEngine.evaluateExam(sess, objAns, wrtAns, banks, Grading);
    assert.ok(ev.score20 >= 18 && ev.score20 <= 20, `Modo ${modeMeta.id} perfecto obtuvo ${ev.score20}`);
  }
});

// 5. Analytics SVG generation & XSS sanitization
check('Analytics genera SVG válido y escapa caracteres XSS', () => {
  const mastery = Adaptive.computeBlockMastery(store.load(), banks);
  const svg1 = Analytics.renderBlockMasteryBarChart(mastery);
  assert.ok(svg1.includes('<svg') && svg1.includes('</svg>'));

  const svg2 = Analytics.renderScoreHistoryChart([{ examId: '<script>EX</script>', score20: 17.5 }]);
  assert.ok(svg2.includes('&lt;script&gt;EX&lt;/script&gt;'));
  assert.ok(!svg2.includes('<script>'));

  const svg3 = Analytics.renderAccuracyDonut(8, 2, 1);
  assert.ok(svg3.includes('73%'));
});

console.log(`=== TESTEO N.° 4A — PRUEBAS FUNCIONALES MODULARES ===`);
console.log(`Aserciones integrales aprobadas: ${checks}/${checks}`);
console.log('PASS: Storage, SRS, Adaptive, 10 Exámenes, 7 Modos y Analytics SVG 100% operativos.');
