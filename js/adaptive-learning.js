/**
 * Motor de Aprendizaje Adaptativo y Planificador Dinámico 07:00 – 16:00 (9 Horas)
 * Hidráulica de Canales Abiertos (ASUC00436)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.HIDRO_Adaptive = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const NINE_HOUR_SLOTS = [
    { id: 'slot-01', time: '07:00 – 07:35', phase: 'Fase 1 · Arranque', title: 'Diagnóstico Inicial (12 bloques)', focusBlocks: [1,2,3,4,5,6,7,8,9,10,11,12], activity: 'Rinde el Examen Diagnóstico sin mirar apuntes para medir tu línea base en los 12 bloques.', ctaView: 'modos', ctaMode: 'diagnostico' },
    { id: 'slot-02', time: '07:35 – 08:25', phase: 'Fase 1 · Arranque', title: 'Fundamentos, Ley 29338 y Geometría (Bloques 1–2)', focusBlocks: [1,2], activity: 'Lee Compendio Pág. 1 y domina presión externa/interna, prelación Art. 35, AAA vs ALA y R=A/P vs Dh=A/T.', ctaView: 'teoria', ctaBlock: 1 },
    { id: 'slot-03', time: '08:25 – 09:05', phase: 'Fase 2 · Núcleo Hidráulico', title: 'Clasificación de Flujos, Froude y Manning (Bloques 3–4)', focusBlocks: [3,4], activity: 'Domina permanente vs uniforme, FGV vs FRV, control aguas abajo/arriba, n con unidades y tuberías parciales.', ctaView: 'teoria', ctaBlock: 3 },
    { id: 'slot-04', time: '09:05 – 09:40', phase: 'Fase 2 · Núcleo Hidráulico', title: 'Aforos, Energía Específica, Momentum y Resalto (Bloques 5–6)', focusBlocks: [5,6], activity: 'Estudia limnímetro/limnígrafo, Parshall vs vertedero, tirantes alternos vs conjugados y resalto.', ctaView: 'teoria', ctaBlock: 5 },
    { id: 'slot-05', time: '09:40 – 09:55', phase: 'Pausa Activa 1', title: 'Descanso + 25 Flashcards SRS Rápidas', focusBlocks: [1,2,3,4,5,6], activity: 'Hidratación, estira 5 min y vacía las flashcards vencidas de la mañana.', ctaView: 'flashcards' },
    { id: 'slot-06', time: '09:55 – 10:45', phase: 'Fase 3 · Primera Simulacro', title: 'Simulacros Reales A4 EX-01 y EX-02 + Errores', focusBlocks: [1,2,3,4,5,6], activity: 'Resuelve EX-01 y EX-02 en hoja A4 escribiendo las 3 preguntas de desarrollo sin copiar.', ctaView: 'examenes', ctaExam: 'EX-01' },
    { id: 'slot-07', time: '10:45 – 11:45', phase: 'Fase 3 · FGV y Obras de Arte', title: 'Perfiles FGV, Transiciones, Sifones, Caídas y USBR (Bloques 7–9)', focusBlocks: [7,8,9], activity: 'Domina curvas M1/M2/S, sentido de cálculo, Hinds, sifón (1.5-3.0 m/s, purga/aire), n de caídas y USBR I–IV.', ctaView: 'teoria', ctaBlock: 7 },
    { id: 'slot-08', time: '11:45 – 12:30', phase: 'Fase 4 · Diseño y Sistemas', title: 'MEH vs MI, Borde Libre, Lane y Estructuras (Bloques 10–11)', focusBlocks: [10,11], activity: 'Revisa ventajas/desventajas MEH, regla real del Borde Libre, secciones compuestas y bocatoma/desarenador/partidor.', ctaView: 'teoria', ctaBlock: 10 },
    { id: 'slot-09', time: '12:30 – 13:15', phase: 'Pausa Almuerzo', title: 'Almuerzo Ligero + Desconexión Mental', focusBlocks: [], activity: 'Almuerza sin pantallas y camina 10 minutos para consolidar memoria declarativa.', ctaView: 'dashboard' },
    { id: 'slot-10', time: '13:15 – 14:00', phase: 'Fase 5 · Consolidación Tarde', title: 'Simulacros A4 EX-03, EX-04 y EX-05', focusBlocks: [7,8,9,10,11], activity: 'Resuelve los 3 exámenes intermedios y compara tus textos abiertos contra la Respuesta Modelo.', ctaView: 'examenes', ctaExam: 'EX-03' },
    { id: 'slot-11', time: '14:00 – 14:40', phase: 'Fase 5 · Ataque Adaptativo', title: 'Modo Repasar Errores + Modo Adaptativo + Saint-Venant (Bloque 12)', focusBlocks: [12], activity: 'Ataca tus errores acumulados, practica bloques < 65% y repasa Saint-Venant (complemento sílabo).', ctaView: 'modos', ctaMode: 'adaptativo' },
    { id: 'slot-12', time: '14:40 – 15:15', phase: 'Fase 6 · Maratón Final', title: 'Simulacros Exigentes EX-06, EX-07 y EX-08 + Desarrollo', focusBlocks: [1,2,3,4,5,6,7,8,9,10,11,12], activity: 'Practica 5 preguntas abiertas seguidas en Modo Desarrollo enfocándote en palabras clave y contrastes.', ctaView: 'modos', ctaMode: 'desarrollo' },
    { id: 'slot-13', time: '15:15 – 15:45', phase: 'Fase 6 · Examen Final Real', title: 'Simulacro Final Cronometrado EX-09 / EX-10 (45 min)', focusBlocks: [1,2,3,4,5,6,7,8,9,10,11,12], activity: 'Simulación cerrada sin retroalimentación hasta entregar, igual al examen presencial.', ctaView: 'examenes', ctaExam: 'EX-10' },
    { id: 'slot-14', time: '15:45 – 16:00', phase: 'Cierre Maestro', title: 'Repaso Exprés del Compendio 6 Hojas + Memoria Activa', focusBlocks: [1,2,3,4,5,6,7,8,9,10,11,12], activity: 'Revisa los cuadros comparativos finales y duerme tranquilo o llega 20 min antes al aula.', ctaView: 'flashcards' }
  ];

  function computeBlockMastery(state, banks) {
    const blocks = (banks.theory && banks.theory.blocks) || [];
    const topics = (banks.theory && banks.theory.topics) || [];
    const flashcards = banks.flashcards || [];
    const objList = (banks.questions && banks.questions.objective) || [];
    const wrtList = (banks.questions && banks.questions.written) || [];

    const qBlockMap = new Map();
    for (const q of objList) qBlockMap.set(q.id, q.blockNumber);
    for (const w of wrtList) qBlockMap.set(w.id, w.blockNumber);

    const history = state.examHistory || [];
    const srs = state.srs || {};
    const topicStatus = state.topicStatus || {};

    return blocks.map((blk) => {
      const bNum = blk.block;
      const bTopics = topics.filter(t => t.blockNumber === bNum);
      const bCards = flashcards.filter(c => c.blockNumber === bNum);

      // 1. Dominio teórico (0..1)
      let theoryScore = 0;
      if (bTopics.length > 0) {
        const sumT = bTopics.reduce((acc, t) => {
          const st = topicStatus[t.id];
          if (st === 'aprendido') return acc + 1;
          if (st === 'proceso') return acc + 0.5;
          return acc;
        }, 0);
        theoryScore = sumT / bTopics.length;
      }

      // 2. Dominio SRS (0..1)
      let srsScore = 0;
      if (bCards.length > 0) {
        const sumC = bCards.reduce((acc, c) => {
          const rec = srs[c.id];
          if (!rec) return acc;
          return acc + (Number(rec.box) || 0) / 3;
        }, 0);
        srsScore = sumC / bCards.length;
      }

      // 3. Desempeño evaluado en exámenes (objetivas + abiertas del bloque)
      let earnedExamPts = 0;
      let maxExamPts = 0;
      for (const attempt of history) {
        for (const res of (attempt.objectiveDetails || [])) {
          if (qBlockMap.get(res.id) === bNum) {
            maxExamPts += 1;
            earnedExamPts += res.isCorrect ? 1 : 0;
          }
        }
        for (const wres of (attempt.writtenDetails || [])) {
          if (qBlockMap.get(wres.questionId) === bNum) {
            maxExamPts += wres.maxPoints || 3;
            earnedExamPts += wres.score || 0;
          }
        }
      }
      const examScore = maxExamPts > 0 ? earnedExamPts / maxExamPts : null;

      // Combinación ponderada transparente
      let composite = 0;
      if (examScore !== null) {
        composite = 0.25 * theoryScore + 0.25 * srsScore + 0.50 * examScore;
      } else {
        composite = 0.50 * theoryScore + 0.50 * srsScore;
      }
      const masteryPct = Math.round(composite * 100);
      const hasConfirmado = bTopics.some(t => t.sourceStatus === 'confirmado');

      return {
        blockNumber: bNum,
        title: blk.title,
        unit: blk.unit,
        sourceStatus: hasConfirmado ? 'confirmado' : 'complemento_silabo',
        theoryPct: Math.round(theoryScore * 100),
        srsPct: Math.round(srsScore * 100),
        examPct: examScore !== null ? Math.round(examScore * 100) : null,
        masteryPct,
        level: masteryPct >= 75 ? 'solido' : (masteryPct >= 45 ? 'progreso' : 'critico'),
        topicsCount: bTopics.length,
        cardsCount: bCards.length
      };
    });
  }

  function getWeakBlocks(masteryList = [], limit = 4) {
    return [...masteryList]
      .sort((a, b) => {
        // Priorizar bloques confirmados cuando ambos están bajos/en cero
        if (a.masteryPct === b.masteryPct) {
          if (a.sourceStatus !== b.sourceStatus) {
            return a.sourceStatus === 'confirmado' ? -1 : 1;
          }
          return a.blockNumber - b.blockNumber;
        }
        return a.masteryPct - b.masteryPct;
      })
      .slice(0, limit);
  }

  function getNextRecommendation(state, banks) {
    const history = state.examHistory || [];
    const missedCount = (state.missedObjectiveIds || []).length + (state.missedWrittenIds || []).length;
    const mastery = computeBlockMastery(state, banks);
    const weak = getWeakBlocks(mastery, 3);

    if (history.length === 0) {
      return {
        priority: 'alta',
        title: 'Comienza con el Diagnóstico Inicial',
        reason: 'Aún no registras ningún simulacro. Mide primero tu nivel base en los 12 bloques del curso.',
        actionLabel: 'Iniciar Diagnóstico',
        view: 'modos',
        mode: 'diagnostico'
      };
    }

    if (missedCount >= 4) {
      return {
        priority: 'alta',
        title: `Corrige tus ${missedCount} errores acumulados`,
        reason: 'Corregir tus fallos previos genera la ganancia más rápida de puntos para el examen final.',
        actionLabel: 'Ir a Repasar Errores',
        view: 'modos',
        mode: 'errores'
      };
    }

    const weakest = weak[0];
    if (weakest && weakest.masteryPct < 65) {
      return {
        priority: 'media',
        title: `Refuerza el Bloque ${weakest.blockNumber}: ${weakest.title}`,
        reason: `Es tu bloque con menor dominio (${weakest.masteryPct}%). Repasa sus tarjetas y rinde práctica adaptativa.`,
        actionLabel: 'Estudiar Bloque Débil',
        view: 'teoria',
        blockNumber: weakest.blockNumber
      };
    }

    return {
      priority: 'normal',
      title: 'Rinde un Simulacro Final Cronometrado',
      reason: 'Tu dominio base es sólido; pon a prueba tu resistencia en 45 minutos sin pistas.',
      actionLabel: 'Abrir Simulacro Final',
      view: 'modos',
      mode: 'final_cronometrado'
    };
  }

  function getNineHourPlanProgress(state) {
    const checks = (state && state.planChecks) || {};
    const slots = NINE_HOUR_SLOTS.map(s => ({
      ...s,
      completed: Boolean(checks[s.id])
    }));
    const completedCount = slots.filter(s => s.completed).length;
    return {
      slots,
      completedCount,
      totalCount: slots.length,
      percentage: Math.round((completedCount / slots.length) * 100)
    };
  }

  return {
    NINE_HOUR_SLOTS,
    computeBlockMastery,
    getWeakBlocks,
    getNextRecommendation,
    getNineHourPlanProgress
  };
});
