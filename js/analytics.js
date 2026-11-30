/**
 * Generador de Gráficos Analíticos en SVG Puro (cero dependencias externas)
 * Hidráulica de Canales Abiertos (ASUC00436)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.HIDRO_Analytics = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function escHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderBlockMasteryBarChart(masteryList = []) {
    if (!masteryList.length) {
      return '<div class="empty-chart">Sin bloques evaluados todavía.</div>';
    }
    const rowH = 26;
    const width = 560;
    const height = masteryList.length * rowH + 24;
    const labelW = 210;
    const barMaxW = 290;

    const bars = masteryList.map((b, i) => {
      const y = 12 + i * rowH;
      const pct = Math.max(0, Math.min(100, Number(b.masteryPct) || 0));
      const fillW = Math.max(3, Math.round((pct / 100) * barMaxW));
      const color = pct >= 75 ? '#16a34a' : (pct >= 45 ? '#d97706' : '#dc2626');
      const shortTitle = escHtml(`B${String(b.blockNumber).padStart(2, '0')} · ${b.title}`.slice(0, 32));
      return `
        <g>
          <text x="${labelW - 8}" y="${y + 15}" text-anchor="end" font-size="11.5" fill="currentColor">${shortTitle}</text>
          <rect x="${labelW}" y="${y + 4}" width="${barMaxW}" height="14" rx="4" fill="var(--chart-track, #e2e8f0)" />
          <rect x="${labelW}" y="${y + 4}" width="${fillW}" height="14" rx="4" fill="${color}" />
          <text x="${labelW + barMaxW + 8}" y="${y + 15}" font-size="11.5" font-weight="600" fill="currentColor">${pct}%</text>
        </g>
      `;
    }).join('');

    return `<svg viewBox="0 0 ${width} ${height}" class="svg-chart" role="img" aria-label="Dominio por bloque temático">
      <title>Dominio porcentual por los 12 bloques del curso</title>
      ${bars}
    </svg>`;
  }

  function renderScoreHistoryChart(examHistory = []) {
    if (!examHistory.length) {
      return '<div class="empty-chart">Rinde al menos un simulacro para visualizar tu curva vigesimal (/20).</div>';
    }
    const recent = [...examHistory].slice(0, 12).reverse();
    const width = 540;
    const height = 200;
    const padL = 38;
    const padR = 18;
    const padT = 16;
    const padB = 32;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const toY = (score) => padT + plotH - (Math.max(0, Math.min(20, score)) / 20) * plotH;
    const toX = (idx) => recent.length === 1
      ? padL + plotW / 2
      : padL + (idx / (recent.length - 1)) * plotW;

    const yPass = toY(11);
    const yTarget = toY(16);

    const pts = recent.map((h, i) => ({
      x: Math.round(toX(i) * 10) / 10,
      y: Math.round(toY(h.score20) * 10) / 10,
      score: h.score20,
      label: h.examId
    }));

    const polyline = pts.map(p => `${p.x},${p.y}`).join(' ');
    const circles = pts.map(p => `
      <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.5"></circle>
      <text x="${p.x}" y="${p.y - 8}" text-anchor="middle" font-size="10.5" font-weight="700" fill="currentColor">${p.score}</text>
      <text x="${p.x}" y="${height - 10}" text-anchor="middle" font-size="10" fill="var(--muted-text, #64748b)">${escHtml(p.label)}</text>
    `).join('');

    return `<svg viewBox="0 0 ${width} ${height}" class="svg-chart" role="img" aria-label="Evolución de puntajes vigesimales">
      <title>Evolución de notas sobre 20 puntos</title>
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--chart-axis, #94a3b8)" stroke-width="1" />
      <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="var(--chart-axis, #94a3b8)" stroke-width="1" />
      <line x1="${padL}" y1="${yPass}" x2="${width - padR}" y2="${yPass}" stroke="#d97706" stroke-dasharray="4 3" stroke-width="1" />
      <text x="${padL - 4}" y="${yPass + 4}" text-anchor="end" font-size="9.5" fill="#d97706">11</text>
      <line x1="${padL}" y1="${yTarget}" x2="${width - padR}" y2="${yTarget}" stroke="#16a34a" stroke-dasharray="4 3" stroke-width="1" />
      <text x="${padL - 4}" y="${yTarget + 4}" text-anchor="end" font-size="9.5" fill="#16a34a">16</text>
      <text x="${padL - 4}" y="${padT + 4}" text-anchor="end" font-size="9.5" fill="var(--muted-text, #64748b)">20</text>
      ${pts.length > 1 ? `<polyline fill="none" stroke="#1d4ed8" stroke-width="2.5" points="${polyline}" />` : ''}
      ${circles}
    </svg>`;
  }

  function renderAccuracyDonut(correctCount = 0, partialCount = 0, wrongCount = 0) {
    const total = correctCount + partialCount + wrongCount;
    if (total === 0) {
      return '<div class="empty-chart">Sin respuestas calificadas aún.</div>';
    }
    const pctOk = Math.round((correctCount / total) * 100);
    const r = 42;
    const c = 2 * Math.PI * r;
    const okLen = (correctCount / total) * c;
    const partLen = (partialCount / total) * c;

    return `<svg viewBox="0 0 140 120" class="svg-donut" role="img" aria-label="Distribución de aciertos">
      <title>Porcentaje de aciertos acumulados</title>
      <circle cx="70" cy="60" r="${r}" fill="none" stroke="#dc2626" stroke-width="14"></circle>
      <circle cx="70" cy="60" r="${r}" fill="none" stroke="#d97706" stroke-width="14"
        stroke-dasharray="${okLen + partLen} ${c}" transform="rotate(-90 70 60)"></circle>
      <circle cx="70" cy="60" r="${r}" fill="none" stroke="#16a34a" stroke-width="14"
        stroke-dasharray="${okLen} ${c}" transform="rotate(-90 70 60)"></circle>
      <text x="70" y="58" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">${pctOk}%</text>
      <text x="70" y="73" text-anchor="middle" font-size="10" fill="var(--muted-text, #64748b)">Aciertos</text>
    </svg>`;
  }

  return {
    escHtml,
    renderBlockMasteryBarChart,
    renderScoreHistoryChart,
    renderAccuracyDonut
  };
});
