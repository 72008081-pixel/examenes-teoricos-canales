/**
 * Testeo N.o 3 — Suite Automatizada del Motor de Corrección Abierta
 * Evalúa las 30 preguntas de desarrollo (DEV-01..DEV-30) x 8 variantes = 240 casos deterministas.
 * Ejecución: node tests/grading-tests.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const grading = require('../js/grading-engine.js');

const REPO_ROOT = path.resolve(__dirname, '..');
const rubrics = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'rubrics.json'), 'utf8'));
const questions = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'questions.json'), 'utf8'));

const SYNONYM_REPLACEMENTS = [
  [/superficie libre/gi, 'pelo libre'],
  [/presi[oó]n atmosf[eé]rica/gi, 'presion del aire'],
  [/caudal/gi, 'gasto'],
  [/tirante/gi, 'calado'],
  [/resalto hidr[aá]ulico/gi, 'salto hidraulico'],
  [/p[eé]rdida de carga/gi, 'disipacion de energia'],
  [/subcr[ií]tico/gi, 'regimen tranquilo'],
  [/supercr[ií]tico/gi, 'regimen torrencial'],
  [/aguas arriba/gi, 'corriente arriba'],
  [/aguas abajo/gi, 'corriente abajo'],
  [/autolimpiante/gi, 'arrastra sedimentos sin retenerlos'],
  [/vac[ií]o parcial/gi, 'presion negativa'],
  [/aplastamiento/gi, 'colapso'],
  [/patrimonio de la naci[oó]n/gi, 'bienes de dominio publico sin dueno privado'],
  [/borde libre/gi, 'resguardo'],
  [/radio hidr[aá]ulico/gi, 'A/P'],
  [/profundidad hidr[aá]ulica/gi, 'A/T'],
  [/permanente/gi, 'estacionario'],
  [/collarines/gi, 'pantallas antifiltracion']
];

function applyParaphrase(text) {
  let out = text;
  for (const [rx, rep] of SYNONYM_REPLACEMENTS) {
    out = out.replace(rx, rep);
  }
  return out;
}

function reorderSentences(text) {
  const sents = text.split(/(?<=[.;])\s+/).map(s => s.trim()).filter(Boolean);
  if (sents.length <= 1) return text;
  return [...sents.reverse()].join(' ');
}

function injectTyposNoAccents(text) {
  const noAcc = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  // Mutar un caracter interior en cada tercera palabra >= 8 letras (manteniendo primera/última letra)
  let count = 0;
  return noAcc.replace(/\b([a-z]{8,})\b/g, (word) => {
    count++;
    if (count % 3 !== 1) return word;
    const mid = Math.floor(word.length / 2);
    return word.slice(0, mid) + word[mid + 1] + word[mid] + word.slice(mid + 2);
  });
}

function buildPartialAnswer(rubric) {
  const c0 = rubric.essentialConcepts[0];
  // Tomar la primera oración de la respuesta modelo o los dos primeros patrones de essentialConcepts[0]
  const pats = c0.patterns.slice(0, 2).join(', relacionado con ');
  return `En este caso se presenta ${pats}, lo cual describe un rasgo fundamental de la obra hidraulica.`;
}

function buildInvertedAnswer(rubric) {
  if (rubric.contrastRules && rubric.contrastRules.entityA && rubric.contrastRules.entityB) {
    const a = rubric.contrastRules.entityA;
    const b = rubric.contrastRules.entityB;
    const badForA = (a.forbidden && a.forbidden[0]) || (b.valid && b.valid[0]) || 'rasgo contrario';
    const badForB = (b.forbidden && b.forbidden[0]) || (a.valid && a.valid[0]) || 'rasgo opuesto';
    return `En ${a.anchors[0]} se cumple ${badForA}, mientras que en ${b.anchors[0]} ocurre ${badForB}.`;
  }
  if (rubric.criticalErrors && rubric.criticalErrors.length > 0) {
    return `${rubric.criticalErrors[0]}. Ademas funciona exactamente al reves de la norma.`;
  }
  if (rubric.requiredNegations && rubric.requiredNegations.length > 0) {
    return `Si, efectivamente ${rubric.requiredNegations[0].replace(/^no\s+/, 'es ')} siempre.`;
  }
  return 'La gravedad no participa y el canal trabaja cerrado a presion interna elevada.';
}

function buildContradictoryAnswer(rubric) {
  const base = rubric.modelAnswer;
  if (rubric.criticalErrors && rubric.criticalErrors.length > 0) {
    return `${base} Sin embargo, ${rubric.criticalErrors[0]}.`;
  }
  if (rubric.contrastRules && rubric.contrastRules.entityA && rubric.contrastRules.entityA.forbidden && rubric.contrastRules.entityA.forbidden[0]) {
    const a = rubric.contrastRules.entityA;
    return `${base} Asimismo en ${a.anchors[0]} se cumple que ${a.forbidden[0]}.`;
  }
  if (rubric.requiredNegations && rubric.requiredNegations.length > 0) {
    const pos = rubric.requiredNegations[0].replace(/^\s*(no\s+hay|no\s+es|no\s+tiene|no\s+se|no)\s+/, '');
    return `${base} Tambien es cierto que ${pos}.`;
  }
  return `${base} No obstante en canal abierto no actua la gravedad.`;
}

const irrelevantPool = [
  '',
  '   ',
  'no me acuerdo',
  'el concreto armado f c 210 kg cm2 requiere acero de refuerzo corrugado fy 4200 en vigas y losas'
];

let totalCases = 0;
let passedCases = 0;
const failures = [];

function checkCase(wid, variantName, result, predicate, expectedDesc) {
  totalCases++;
  if (predicate(result)) {
    passedCases++;
  } else {
    failures.push({
      wid,
      variantName,
      expectedDesc,
      got: {
        score: result.score,
        max: result.maxPoints,
        pct: result.percentage,
        status: result.status,
        inv: result.inversionDetected,
        contra: result.contradictionDetected,
        errors: result.errorsFound,
        missing: result.missingConcepts
      }
    });
  }
}

for (let i = 0; i < questions.written.length; i++) {
  const w = questions.written[i];
  const wid = w.id;
  const rub = rubrics[wid];
  if (!rub) throw new Error(`Falta rúbrica para ${wid}`);

  // 1. Exact model answer
  const rExact = grading.gradeWrittenAnswer(wid, rub.modelAnswer, rub);
  checkCase(wid, '1_exact_model', rExact, r => r.percentage >= 85 && r.status === 'correcta', 'pct >= 85 & correcta');

  // 2. Paraphrased with synonyms
  const pText = applyParaphrase(rub.modelAnswer);
  const rPara = grading.gradeWrittenAnswer(wid, pText, rub);
  checkCase(wid, '2_paraphrased_synonyms', rPara, r => r.percentage >= 65 && !r.inversionDetected && !r.contradictionDetected, 'pct >= 65 & no inversion/contradiction');

  // 3. Reordered sentences / clauses
  const reText = reorderSentences(rub.modelAnswer);
  const rReord = grading.gradeWrittenAnswer(wid, reText, rub);
  checkCase(wid, '3_reordered_clauses', rReord, r => r.percentage >= 80 && r.status === 'correcta', 'pct >= 80 & correcta');

  // 4. Typos & without accents
  const tyText = injectTyposNoAccents(rub.modelAnswer);
  const rTypo = grading.gradeWrittenAnswer(wid, tyText, rub);
  checkCase(wid, '4_typos_no_accents', rTypo, r => r.percentage >= 70 && !r.inversionDetected, 'pct >= 70');

  // 5. Partial incomplete
  const partText = buildPartialAnswer(rub);
  const rPart = grading.gradeWrittenAnswer(wid, partText, rub);
  checkCase(wid, '5_partial_incomplete', rPart, r => r.score > 0 && r.score < r.maxPoints && (r.status === 'parcial' || r.status === 'incompleta'), '0 < score < max & parcial/incompleta');

  // 6. Conceptually inverted
  const invText = buildInvertedAnswer(rub);
  const rInv = grading.gradeWrittenAnswer(wid, invText, rub);
  checkCase(wid, '6_inverted_concepts', rInv, r => r.percentage <= 35 && r.status !== 'correcta', 'pct <= 35 & status != correcta');

  // 7. Contradictory keyword stuffing
  const conText = buildContradictoryAnswer(rub);
  const rCon = grading.gradeWrittenAnswer(wid, conText, rub);
  checkCase(wid, '7_contradictory_keyword_stuffing', rCon, r => r.status !== 'correcta' && r.percentage <= 45 && (r.contradictionDetected || r.inversionDetected || r.errorsFound.length > 0), 'status != correcta & pct <= 45 & flagged');

  // 8. Empty or irrelevant
  const irrText = irrelevantPool[i % irrelevantPool.length];
  const rIrr = grading.gradeWrittenAnswer(wid, irrText, rub);
  checkCase(wid, '8_empty_or_irrelevant', rIrr, r => r.score === 0 && r.status === 'incorrecta', 'score === 0 & incorrecta');
}

console.log(`=== TESTEO N.° 3 — MOTOR DE CORRECCIÓN ABIERTA ===`);
console.log(`Total de casos ejecutados: ${totalCases}`);
console.log(`Casos aprobados: ${passedCases} (${Math.round((passedCases / totalCases) * 100)}%)`);
console.log(`Casos fallidos: ${failures.length}`);

if (failures.length > 0) {
  console.log('\nDetalle de fallos:');
  for (const f of failures) {
    console.log(`- [${f.wid} :: ${f.variantName}] Esperado: ${f.expectedDesc} | Obtenido: score=${f.got.score}/${f.got.max} (${f.got.pct}%), status=${f.got.status}, inv=${f.got.inv}, contra=${f.got.contra}, errs=${JSON.stringify(f.got.errors)}, missing=${JSON.stringify(f.got.missing)}`);
  }
  process.exit(1);
}

console.log('PASS: 240/240 casos de evaluación abierta superados.');
