/**
 * Motor de Repetición Espaciada Intradía (Flashcards SRS para jornada de 9 horas)
 * Hidráulica de Canales Abiertos (ASUC00436)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.HIDRO_Flashcards = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const RATINGS = {
    no_lo_se: { box: 0, delayMs: 60 * 1000, label: 'No lo sé (1 min)', minutes: 1 },
    cuesta: { box: 1, delayMs: 10 * 60 * 1000, label: 'Me cuesta (10 min)', minutes: 10 },
    parcial: { box: 2, delayMs: 35 * 60 * 1000, label: 'Parcial (35 min)', minutes: 35 },
    domino: { box: 3, delayMs: 120 * 60 * 1000, label: 'Lo domino (120 min)', minutes: 120 }
  };

  function filterCards(flashcards, filters = {}) {
    return (flashcards || []).filter((card) => {
      if (filters.blockNumber && filters.blockNumber !== 'all' && Number(card.blockNumber) !== Number(filters.blockNumber)) {
        return false;
      }
      if (filters.category && filters.category !== 'all' && card.category !== filters.category) {
        return false;
      }
      if (filters.difficulty && filters.difficulty !== 'all' && card.difficulty !== filters.difficulty) {
        return false;
      }
      return true;
    });
  }

  /**
   * Ordena las flashcards priorizando:
   * 1) Tarjetas ya vistas cuyo tiempo de repaso venció (menor caja primero),
   * 2) Tarjetas nuevas nunca vistas,
   * 3) Tarjetas ya vistas aún no vencidas (menor caja y menor dueAt primero).
   */
  function buildQueue(flashcards, srsMap = {}, filters = {}, now = Date.now()) {
    const filtered = filterCards(flashcards, filters);
    const due = [];
    const unseen = [];
    const upcoming = [];

    for (const card of filtered) {
      const rec = srsMap[card.id];
      if (!rec) {
        unseen.push(card);
      } else if ((rec.dueAt || 0) <= now) {
        due.push({ card, rec });
      } else if (!filters.onlyDue) {
        upcoming.push({ card, rec });
      }
    }

    due.sort((a, b) => (a.rec.box - b.rec.box) || (a.rec.dueAt - b.rec.dueAt));
    upcoming.sort((a, b) => (a.rec.box - b.rec.box) || (a.rec.dueAt - b.rec.dueAt));

    return [
      ...due.map(x => x.card),
      ...unseen,
      ...upcoming.map(x => x.card)
    ];
  }

  function reviewCard(srsMap = {}, cardId, ratingKey, now = Date.now()) {
    const rule = RATINGS[ratingKey];
    if (!rule) {
      throw new Error(`Calificación SRS inválida: ${ratingKey}`);
    }
    const prev = srsMap[cardId] || { box: 0, reps: 0, lapses: 0, dueAt: now, lastRating: null };
    const nextRecord = {
      box: rule.box,
      reps: prev.reps + 1,
      lapses: ratingKey === 'no_lo_se' ? prev.lapses + 1 : prev.lapses,
      lastRating: ratingKey,
      lastReviewedAt: now,
      dueAt: now + rule.delayMs
    };
    const updatedSrs = { ...srsMap, [cardId]: nextRecord };
    return {
      updatedSrs,
      record: nextRecord,
      nextDueInMin: rule.minutes
    };
  }

  function getStats(flashcards = [], srsMap = {}, now = Date.now()) {
    const boxCounts = [0, 0, 0, 0];
    let seen = 0;
    let mastered = 0;
    let dueNow = 0;

    for (const card of flashcards) {
      const rec = srsMap[card.id];
      if (!rec) continue;
      seen++;
      const b = Math.max(0, Math.min(3, Number(rec.box) || 0));
      boxCounts[b]++;
      if (b === 3) mastered++;
      if ((rec.dueAt || 0) <= now) dueNow++;
    }

    const total = flashcards.length;
    return {
      total,
      seen,
      unseen: total - seen,
      mastered,
      dueNow,
      boxCounts,
      masteryPct: total > 0 ? Math.round((mastered / total) * 100) : 0
    };
  }

  return {
    RATINGS,
    filterCards,
    buildQueue,
    reviewCard,
    getStats
  };
});
