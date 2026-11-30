/**
 * Testeo N.o 1 y N.o 2 — Validación Académica, Normativa y Cobertura Temática
 * Ejecución: node tests/content-validation.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(REPO_ROOT, 'data');
const TEORICO_ROOT = path.resolve(REPO_ROOT, '..');

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'));
}

const theory = readJson('theory.json');
const flashcards = readJson('flashcards.json');
const questions = readJson('questions.json');
const rubrics = readJson('rubrics.json');
const exams = readJson('exams.json');

const errors = [];
const warnings = [];

// 1. Validación cuantitativa básica
if (!Array.isArray(theory.blocks) || theory.blocks.length !== 12) {
  errors.push(`Se esperaban 12 bloques temáticos, encontrados: ${theory.blocks?.length}`);
}
if (!Array.isArray(theory.topics) || theory.topics.length < 22) {
  errors.push(`Número insuficiente de temas teóricos: ${theory.topics?.length}`);
}
if (!Array.isArray(flashcards) || flashcards.length < 150) {
  errors.push(`Se requieren mínimo 150 flashcards, encontradas: ${flashcards?.length}`);
}
if (!Array.isArray(questions.objective) || questions.objective.length < 100) {
  errors.push(`Se requieren mínimo 100 preguntas objetivas, encontradas: ${questions.objective?.length}`);
}
if (!Array.isArray(questions.written) || questions.written.length < 30) {
  errors.push(`Se requieren mínimo 30 preguntas de desarrollo, encontradas: ${questions.written?.length}`);
}
if (!Array.isArray(exams) || exams.length < 10) {
  errors.push(`Se requieren mínimo 10 exámenes, encontrados: ${exams?.length}`);
}

// 2. Unicidad y calidad de preguntas objetivas
const objMap = new Map();
const distAns = [0, 0, 0, 0];
for (const q of questions.objective) {
  if (objMap.has(q.id)) errors.push(`ID objetivo duplicado: ${q.id}`);
  objMap.set(q.id, q);
  if (!Array.isArray(q.options) || q.options.length !== 4) {
    errors.push(`${q.id}: debe tener exactamente 4 opciones.`);
  } else {
    const cleanOpts = q.options.map(o => o.trim().toLowerCase());
    if (new Set(cleanOpts).size !== 4) errors.push(`${q.id}: tiene alternativas duplicadas.`);
  }
  if (typeof q.correctIndex !== 'number' || q.correctIndex < 0 || q.correctIndex > 3) {
    errors.push(`${q.id}: correctIndex inválido (${q.correctIndex}).`);
  } else {
    distAns[q.correctIndex]++;
  }
  if (!q.explanation || q.explanation.trim().length < 20) {
    errors.push(`${q.id}: falta explicación técnica sustancial.`);
  }
}
if (!distAns.every(n => n >= 20 && n <= 30)) {
  errors.push(`Distribución A/B/C/D desequilibrada (${distAns.join('/')}); se exige entre 20 y 30 por alternativa.`);
}

// 3. Unicidad de desarrollo y completitud de rúbricas
const wrtMap = new Map();
for (const w of questions.written) {
  if (wrtMap.has(w.id)) errors.push(`ID desarrollo duplicado: ${w.id}`);
  wrtMap.set(w.id, w);
  const rub = rubrics[w.id];
  if (!rub) {
    errors.push(`${w.id}: falta rúbrica en rubrics.json.`);
    continue;
  }
  if (rub.points !== w.points) errors.push(`${w.id}: puntaje desalineado entre questions.json (${w.points}) y rubrics.json (${rub.points}).`);
  if (!Array.isArray(rub.essentialConcepts) || rub.essentialConcepts.length < 2) {
    errors.push(`${w.id}: rúbrica debe tener >= 2 conceptos indispensables.`);
  }
  if (!rub.modelAnswer || rub.modelAnswer.trim().length < 50) {
    errors.push(`${w.id}: falta respuesta modelo completa.`);
  }
}

// 4. Integridad de los 10 exámenes
const usedObjInExams = new Set();
const usedWrtInExams = new Set();
for (const ex of exams) {
  if (ex.objectiveIds.length !== 10) errors.push(`${ex.id}: debe tener 10 objetivas.`);
  if (ex.writtenIds.length !== 3) errors.push(`${ex.id}: debe tener 3 preguntas de desarrollo.`);
  let totalPts = 0;
  for (const oid of ex.objectiveIds) {
    if (!objMap.has(oid)) errors.push(`${ex.id}: ID objetivo inexistente ${oid}`);
    if (usedObjInExams.has(oid)) errors.push(`${ex.id}: pregunta objetiva repetida entre exámenes (${oid})`);
    usedObjInExams.add(oid);
    totalPts += 1;
  }
  const wPts = [];
  for (const wid of ex.writtenIds) {
    if (!wrtMap.has(wid)) errors.push(`${ex.id}: ID desarrollo inexistente ${wid}`);
    if (usedWrtInExams.has(wid)) errors.push(`${ex.id}: pregunta desarrollo repetida entre exámenes (${wid})`);
    usedWrtInExams.add(wid);
    const p = wrtMap.get(wid)?.points || 0;
    wPts.push(p);
    totalPts += p;
  }
  if (totalPts !== 20) errors.push(`${ex.id}: puntaje total != 20 (${totalPts}).`);
  const sortedW = [...wPts].sort((a, b) => a - b);
  if (JSON.stringify(sortedW) !== JSON.stringify([3, 3, 4])) {
    errors.push(`${ex.id}: distribución escrita esperada [3,3,4], obtenida ${JSON.stringify(wPts)}`);
  }
}

// 5. Verificación normativa básica anti-contradicciones (Ley 29338 verificada)
const allTexts = [
  ...theory.topics.map(t => `${t.id}: ${t.technicalExplanation} ${t.simpleExplanation}`),
  ...questions.objective.map(q => `${q.id}: ${q.prompt} ${q.explanation}`),
];
for (const txt of allTexts) {
  if (/\bArt\.?\s*34\b/i.test(txt) && /prioridad|prelaci/i.test(txt) && !/antes|antiguos citaban el art\. 34/i.test(txt)) {
    errors.push(`Posible cita desactualizada Art. 34 para prioridad de usos en: ${txt.slice(0, 80)}`);
  }
}

// 6. Cobertura por bloque y generación de Matriz de Cobertura Temática (Producto 9)
const topicMap = new Map(theory.topics.map(t => [t.id, t]));
const matrixRows = [];
for (const b of theory.blocks) {
  const bTopics = theory.topics.filter(t => t.blockNumber === b.block);
  const bObjs = questions.objective.filter(q => q.blockNumber === b.block);
  const bWrts = questions.written.filter(w => w.blockNumber === b.block);
  const bFcs = flashcards.filter(f => f.blockNumber === b.block);
  if (bTopics.length === 0) errors.push(`Bloque ${b.block} sin temas en theory.json`);
  if (bObjs.length === 0) errors.push(`Bloque ${b.block} sin preguntas objetivas`);
  if (bWrts.length === 0) errors.push(`Bloque ${b.block} sin preguntas de desarrollo`);
  if (bFcs.length < 3) errors.push(`Bloque ${b.block} con pocas flashcards (${bFcs.length})`);
}

for (const t of theory.topics) {
  const tObjs = questions.objective.filter(q => q.topicId === t.id).map(q => q.id);
  const tWrts = questions.written.filter(w => w.topicId === t.id).map(w => w.id);
  const tFcs = flashcards.filter(f => f.topicId === t.id).map(f => f.id);
  if (tObjs.length === 0) warnings.push(`Tema ${t.id} (${t.title}) no tiene preguntas objetivas directas.`);
  matrixRows.push({
    block: `B${String(t.blockNumber).padStart(2, '0')} · ${t.blockTitle}`,
    topic: `${t.id} · ${t.title}`,
    status: t.sourceStatus === 'confirmado' ? 'Confirmado en curso' : 'Complemento oficial sílabo',
    sources: t.sources.join(', '),
    compendio: `Sí (${t.blockNumber <= 3 ? 'Hojas 1-2' : t.blockNumber <= 6 || t.blockNumber === 12 ? 'Hojas 3-4' : t.blockNumber <= 10 ? 'Hoja 5' : 'Hoja 6'})`,
    web: 'Sí (`theory.json`)',
    objs: tObjs.length ? `${tObjs.length} (${tObjs.join(', ')})` : '0',
    wrts: tWrts.length ? `${tWrts.length} (${tWrts.join(', ')})` : '0',
    fcs: `${tFcs.length}`,
  });
}

const mdLines = [
  '# MATRIZ DE COBERTURA TEMÁTICA INTEGRAL (PRODUCTO 9)',
  '## HIDROEXAM — Hidráulica de Canales Abiertos (ASUC00436)',
  '',
  `- **Bloques cubiertos:** ${theory.blocks.length} / 12`,
  `- **Temas en plataforma web:** ${theory.topics.length} (23 confirmados en material de clase/cuaderno/manuales + 1 complemento oficial del sílabo)`,
  `- **Exámenes completos:** ${exams.length} (10 objetivas + 3 desarrollo por examen = 130 preguntas únicas)`,
  `- **Flashcards:** ${flashcards.length}`,
  `- **Distribución de respuestas objetivas (A/B/C/D):** ${distAns.join(' / ')}`,
  '',
  '| Bloque | Tema / Subtemas | Estado de Fuente | Fuentes Directas | Compendio 6 Hojas | Web | Objetivas | Desarrollo | Flashcards |',
  '|---|---|---|---|---|---|---|---|---|',
  ...matrixRows.map(r => `| ${r.block} | ${r.topic} | ${r.status} | ${r.sources} | ${r.compendio} | ${r.web} | ${r.objs} | ${r.wrts} | ${r.fcs} |`),
  '',
];

fs.writeFileSync(path.join(REPO_ROOT, 'tests', 'coverage-matrix.md'), mdLines.join('\n'), 'utf8');
fs.writeFileSync(path.join(TEORICO_ROOT, 'MATRIZ_COBERTURA_TEMATICA.md'), mdLines.join('\n'), 'utf8');

console.log('=== VALIDACIÓN DE CONTENIDO Y COBERTURA (TESTEOS 1 Y 2) ===');
console.log(`Bloques: ${theory.blocks.length} | Temas: ${theory.topics.length} | Flashcards: ${flashcards.length}`);
console.log(`Objetivas: ${questions.objective.length} (dist A/B/C/D = ${distAns.join('/')}) | Desarrollo: ${questions.written.length} | Exámenes: ${exams.length}`);
console.log(`Warnings: ${warnings.length}`);
warnings.forEach(w => console.log('  [WARN]', w));
console.log(`Errors: ${errors.length}`);
errors.forEach(e => console.error('  [ERROR]', e));

if (errors.length > 0) process.exit(1);
console.log('PASS: Cobertura e integridad 100% válidas. Matriz escrita.');
