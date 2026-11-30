/**
 * Motor de Exámenes A4 y Modos Especiales de Entrenamiento
 * Hidráulica de Canales Abiertos (ASUC00436)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.HIDRO_ExamEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const SPECIAL_MODES = [
    {
      id: 'diagnostico',
      name: 'Diagnóstico Inicial',
      description: '12 preguntas objetivas (1 por bloque) + 2 abiertas clave (20 pts). Mide tu nivel real desde cero.',
      defaultDurationMin: 35,
      defaultFeedbackMode: 'examen'
    },
    {
      id: 'errores',
      name: 'Repasar Errores',
      description: 'Reúne exclusivamente las preguntas objetivas y abiertas donde fallaste anteriormente.',
      defaultDurationMin: 25,
      defaultFeedbackMode: 'practica'
    },
    {
      id: 'memorizacion',
      name: 'Modo Memorización Rápida',
      description: '15 preguntas objetivas veloces de definiciones, contrastes y normativa (Ley 29338, ANA, MTC).',
      defaultDurationMin: 15,
      defaultFeedbackMode: 'practica'
    },
    {
      id: 'aleatorio',
      name: 'Examen Aleatorio',
      description: 'Combinación inédita de 10 objetivas + 3 desarrollo (3, 3 y 4 pts = 20 pts) generada al vuelo.',
      defaultDurationMin: 40,
      defaultFeedbackMode: 'practica'
    },
    {
      id: 'desarrollo',
      name: 'Entrenamiento Preguntas Abiertas',
      description: '5 preguntas escritas de explicación propia y estructuras hidráulicas (evaluadas por rúbrica a /20).',
      defaultDurationMin: 30,
      defaultFeedbackMode: 'practica'
    },
    {
      id: 'adaptativo',
      name: 'Modo Adaptativo',
      description: 'Prioriza hasta 70% de reactivos en tus bloques temáticos más débiles según tu historial.',
      defaultDurationMin: 35,
      defaultFeedbackMode: 'practica'
    },
    {
      id: 'final_cronometrado',
      name: 'Simulacro Final Cronometrado',
      description: '45 minutos estrictos, 10 objetivas + 3 desarrollo (3+3+4), corrección oculta hasta entregar.',
      defaultDurationMin: 45,
      defaultFeedbackMode: 'examen'
    }
  ];

  function shuffle(arr, rngFn = Math.random) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rngFn() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function indexQuestions(banks) {
    const objMap = new Map();
    const wrtMap = new Map();
    for (const q of (banks.questions?.objective || [])) objMap.set(q.id, q);
    for (const w of (banks.questions?.written || [])) wrtMap.set(w.id, w);
    return { objMap, wrtMap };
  }

  /**
   * Construye una sesión lista para renderizarse en la Hoja A4 a partir de un examen fijo (EX-01..EX-10).
   */
  function buildFixedExamSession(examId, banks, feedbackMode = 'practica') {
    const exam = (banks.exams || []).find(e => e.id === examId);
    if (!exam) throw new Error(`Examen fijo no encontrado: ${examId}`);
    const { objMap, wrtMap } = indexQuestions(banks);

    const objectives = exam.objectiveIds.map(id => objMap.get(id)).filter(Boolean);
    const writtens = exam.writtenIds.map(id => wrtMap.get(id)).filter(Boolean);

    return {
      sessionId: `${exam.id}-${Date.now()}`,
      sourceType: 'fixed',
      examId: exam.id,
      title: exam.title,
      level: exam.level,
      mode: feedbackMode === 'examen' ? 'examen' : 'practica',
      durationMinutes: exam.durationMinutes || 45,
      objectives,
      writtens,
      scaleNote: 'Puntaje directo vigesimal: 10 objetivas × 1 pt + 3 desarrollo (3 + 3 + 4 pts) = 20 pts.'
    };
  }

  /**
   * Construye una sesión dinámica para cualquiera de los 7 modos especiales.
   */
  function buildSpecialModeSession(modeId, banks, state = {}, adaptiveApi = null, rngFn = Math.random) {
    const modeMeta = SPECIAL_MODES.find(m => m.id === modeId);
    if (!modeMeta) throw new Error(`Modo especial desconocido: ${modeId}`);

    const allObj = banks.questions?.objective || [];
    const allWrt = banks.questions?.written || [];
    const rubrics = banks.rubrics || {};
    const { objMap, wrtMap } = indexQuestions(banks);

    let objectives = [];
    let writtens = [];
    let scaleNote = 'Escala vigesimal normalizada sobre 20 puntos.';

    if (modeId === 'diagnostico') {
      for (let b = 1; b <= 12; b++) {
        const pool = shuffle(allObj.filter(q => q.blockNumber === b), rngFn);
        if (pool[0]) objectives.push(pool[0]);
      }
      const w4 = shuffle(allWrt.filter(w => w.points === 4), rngFn).slice(0, 2);
      writtens = w4;
      scaleNote = 'Diagnóstico integral: 12 objetivas (1 c/u) + 2 desarrollo clave (4 pts c/u) = 20 pts.';
    } else if (modeId === 'errores') {
      const mObj = (state.missedObjectiveIds || []).map(id => objMap.get(id)).filter(Boolean);
      const mWrt = (state.missedWrittenIds || []).map(id => wrtMap.get(id)).filter(Boolean);
      objectives = shuffle(mObj, rngFn).slice(0, 10);
      writtens = shuffle(mWrt, rngFn).slice(0, 3);
      if (objectives.length === 0 && writtens.length === 0) {
        objectives = shuffle(allObj.filter(q => q.difficulty === 'avanzado' || q.difficulty === 'intermedio'), rngFn).slice(0, 5);
        writtens = shuffle(allWrt, rngFn).slice(0, 2);
        scaleNote = 'No registras errores pendientes: se generó un set de repaso de alta exigencia (/20).';
      }
    } else if (modeId === 'memorizacion') {
      const priorityKinds = ['definicion', 'diferencia', 'completar', 'aplicacion'];
      const preferred = allObj.filter(q => priorityKinds.includes(q.questionType));
      objectives = shuffle(preferred.length >= 15 ? preferred : allObj, rngFn).slice(0, 15);
      writtens = [];
      scaleNote = 'Sprint de memorización activa: 15 objetivas convertidas proporcionalmente a base 20.';
    } else if (modeId === 'aleatorio') {
      objectives = shuffle(allObj, rngFn).slice(0, 10);
      const w3 = shuffle(allWrt.filter(w => w.points === 3), rngFn).slice(0, 2);
      const w4 = shuffle(allWrt.filter(w => w.points === 4), rngFn).slice(0, 1);
      writtens = [...w3, ...w4];
      scaleNote = 'Examen Aleatorio A4: 10 objetivas (1 pt) + 3 desarrollo (3+3+4) = 20 pts exactos.';
    } else if (modeId === 'desarrollo') {
      objectives = [];
      const ordered = shuffle(allWrt, rngFn).slice(0, 5);
      writtens = ordered;
      scaleNote = 'Práctica pura de escritura técnica: 5 preguntas abiertas calibradas sobre 20 pts.';
    } else if (modeId === 'adaptativo') {
      let weakBlockNums = [1, 4, 6, 8];
      if (adaptiveApi && typeof adaptiveApi.computeBlockMastery === 'function') {
        const mastery = adaptiveApi.computeBlockMastery(state, banks);
        weakBlockNums = adaptiveApi.getWeakBlocks(mastery, 4).map(b => b.blockNumber);
      }
      const weakSet = new Set(weakBlockNums);
      const weakObjs = shuffle(allObj.filter(q => weakSet.has(q.blockNumber)), rngFn);
      const otherObjs = shuffle(allObj.filter(q => !weakSet.has(q.blockNumber)), rngFn);
      objectives = [...weakObjs.slice(0, 7), ...otherObjs.slice(0, 3)].slice(0, 10);

      const weakW3 = shuffle(allWrt.filter(w => weakSet.has(w.blockNumber) && w.points === 3), rngFn);
      const weakW4 = shuffle(allWrt.filter(w => weakSet.has(w.blockNumber) && w.points === 4), rngFn);
      const fallbackW3 = shuffle(allWrt.filter(w => !weakSet.has(w.blockNumber) && w.points === 3), rngFn);
      const fallbackW4 = shuffle(allWrt.filter(w => !weakSet.has(w.blockNumber) && w.points === 4), rngFn);
      writtens = [
        ...weakW3.slice(0, 2),
        ...(weakW3.length < 2 ? fallbackW3.slice(0, 2 - weakW3.length) : []),
        ...(weakW4[0] ? [weakW4[0]] : [fallbackW4[0]])
      ].filter(Boolean);
      scaleNote = `Priorizado en Bloques débiles (${weakBlockNums.join(', ')}) a base 20 pts.`;
    } else if (modeId === 'final_cronometrado') {
      const hardObj = shuffle(allObj.filter(q => q.difficulty !== 'basico'), rngFn).slice(0, 7);
      const baseObj = shuffle(allObj.filter(q => q.difficulty === 'basico'), rngFn).slice(0, 3);
      objectives = shuffle([...hardObj, ...baseObj], rngFn);
      const w3 = shuffle(allWrt.filter(w => w.points === 3), rngFn).slice(0, 2);
      const w4 = shuffle(allWrt.filter(w => w.points === 4), rngFn).slice(0, 1);
      writtens = [...w3, ...w4];
      scaleNote = 'Simulacro Final oficial: 45 min cerrados, 10 objetivas + 3 desarrollo (3+3+4) = 20 pts.';
    }

    // Asegurar que cada pregunta escrita tenga su rúbrica vinculada
    writtens = writtens.filter(w => rubrics[w.id]);

    return {
      sessionId: `${modeId}-${Date.now()}`,
      sourceType: 'mode',
      examId: modeId,
      title: modeMeta.name,
      level: modeId === 'final_cronometrado' ? 'Evaluación Final Cronometrada' : 'Entrenamiento Dirigido',
      mode: modeMeta.defaultFeedbackMode,
      durationMinutes: modeMeta.defaultDurationMin,
      objectives,
      writtens,
      scaleNote
    };
  }

  function classifyVigesimal(score20) {
    if (score20 >= 16) return { label: 'Sobresaliente', badge: 'ok' };
    if (score20 >= 13) return { label: 'Aprobado Sólido', badge: 'ok' };
    if (score20 >= 10.5) return { label: 'Aprobado al Límite', badge: 'warn' };
    return { label: 'Requiere Refuerzo', badge: 'bad' };
  }

  /**
   * Evalúa un examen completo y devuelve desglose detallado, nota vigesimal /20 y actualización de errores.
   */
  function evaluateExam(session, objectiveAnswers = {}, writtenAnswers = {}, banks, gradingEngine, gradingConfig = null) {
    const rubrics = banks.rubrics || {};
    const cfg = gradingConfig || { objPoint: 1, writtenWeights: [3, 3, 4] };
    const useCustomStandardWeights =
      session.objectives.length === 10 &&
      session.writtens.length === 3 &&
      cfg &&
      typeof cfg.objPoint === 'number' &&
      Array.isArray(cfg.writtenWeights);

    let rawObjEarned = 0;
    let rawObjMax = 0;
    const objectiveDetails = [];
    const missedObj = [];
    const resolvedObj = [];

    for (const q of session.objectives) {
      const pt = useCustomStandardWeights ? cfg.objPoint : 1;
      const sel = objectiveAnswers[q.id];
      const answered = typeof sel === 'number' && sel >= 0 && sel <= 3;
      const isCorrect = answered && sel === q.correctIndex;
      rawObjMax += pt;
      if (isCorrect) {
        rawObjEarned += pt;
        resolvedObj.push(q.id);
      } else {
        missedObj.push(q.id);
      }
      objectiveDetails.push({
        id: q.id,
        blockNumber: q.blockNumber,
        prompt: q.prompt,
        selectedIndex: answered ? sel : null,
        correctIndex: q.correctIndex,
        options: q.options,
        isCorrect,
        pointsEarned: isCorrect ? pt : 0,
        pointsMax: pt,
        explanation: q.explanation
      });
    }

    let rawWrtEarned = 0;
    let rawWrtMax = 0;
    const writtenDetails = [];
    const missedWrt = [];
    const resolvedWrt = [];

    session.writtens.forEach((w, idx) => {
      const rubric = rubrics[w.id];
      const baseMax = rubric ? rubric.points : (w.points || 3);
      const effectiveMax = useCustomStandardWeights ? (cfg.writtenWeights[idx] || baseMax) : baseMax;
      const text = writtenAnswers[w.id] || '';
      const graded = gradingEngine.gradeWrittenAnswer(w.id, text, rubric);
      const scaledScore = baseMax > 0 ? Math.round(((graded.score / baseMax) * effectiveMax) * 100) / 100 : 0;

      rawWrtMax += effectiveMax;
      rawWrtEarned += scaledScore;

      if (graded.status === 'correcta' || graded.percentage >= 70) {
        resolvedWrt.push(w.id);
      } else {
        missedWrt.push(w.id);
      }

      writtenDetails.push({
        ...graded,
        blockNumber: w.blockNumber,
        prompt: w.prompt,
        userText: text,
        maxPoints: effectiveMax,
        score: scaledScore
      });
    });

    const totalRawMax = rawObjMax + rawWrtMax;
    const totalRawEarned = rawObjEarned + rawWrtEarned;
    const score20 = totalRawMax > 0
      ? Math.round(((totalRawEarned / totalRawMax) * 20) * 100) / 100
      : 0;

    return {
      attemptId: `ATT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      examId: session.examId,
      title: session.title,
      mode: session.mode,
      dateIso: new Date().toISOString(),
      rawObjEarned: Math.round(rawObjEarned * 100) / 100,
      rawObjMax: Math.round(rawObjMax * 100) / 100,
      rawWrtEarned: Math.round(rawWrtEarned * 100) / 100,
      rawWrtMax: Math.round(rawWrtMax * 100) / 100,
      score20,
      classification: classifyVigesimal(score20),
      objectiveDetails,
      writtenDetails,
      missedObj,
      missedWrt,
      resolvedObj,
      resolvedWrt
    };
  }

  return {
    SPECIAL_MODES,
    buildFixedExamSession,
    buildSpecialModeSession,
    evaluateExam,
    classifyVigesimal
  };
});
