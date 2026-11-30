/**
 * Controlador Principal SPA — HIDROEXAM ASUC00436
 * Integra navegación, hoja A4 interactiva, SRS intradía, plan 9h y analítica.
 */
(function () {
  'use strict';

  const Storage = window.HIDRO_Storage.createStorage();
  const Grading = window.HIDRO_Grading;
  const Flashcards = window.HIDRO_Flashcards;
  const Adaptive = window.HIDRO_Adaptive;
  const ExamEngine = window.HIDRO_ExamEngine;
  const Analytics = window.HIDRO_Analytics;
  const esc = Analytics.escHtml;

  const ui = {
    view: 'dashboard',
    banks: null,
    state: Storage.load(),
    theoryFilterBlock: 'all',
    theorySearch: '',
    fcBlock: 'all',
    fcCategory: 'all',
    fcDifficulty: 'all',
    fcOnlyDue: false,
    fcIndex: 0,
    fcFlipped: false,
    fcQueue: [],
    activeSession: null,
    activeResult: null,
    examRemainingSec: 0,
    examTimerInterval: null,
    toastMsg: null
  };

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) btn.textContent = theme === 'dark' ? '☀️ Claro' : '🌙 Oscuro';
  }

  function formatDuration(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const h = String(Math.floor(s / 3600)).padStart(2, '0');
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const sec = String(s % 60).padStart(2, '0');
    return `${h}:${m}:${sec}`;
  }

  function highlightKeywords(text, keywords) {
    let safe = esc(text);
    if (!Array.isArray(keywords) || !keywords.length) return safe;
    const sorted = [...keywords].sort((a, b) => b.length - a.length);
    for (const kw of sorted) {
      if (!kw || kw.length < 3) continue;
      const escapedKw = esc(kw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(`(${escapedKw})`, 'gi');
      safe = safe.replace(rx, '<span class="kw">$1</span>');
    }
    return safe;
  }

  function renderMathIn(container) {
    if (!container) return;
    try {
      if (typeof window.renderMathInElement === 'function') {
        window.renderMathInElement(container, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false }
          ],
          throwOnError: false
        });
      }
    } catch (_err) {
      // Fallback silencioso sin internet o KaTeX bloqueado
    }
  }

  function updateHeaderMetrics() {
    if (!ui.banks) return;
    const masteryList = Adaptive.computeBlockMastery(ui.state, ui.banks);
    const avgPct = masteryList.length
      ? Math.round(masteryList.reduce((acc, b) => acc + b.masteryPct, 0) / masteryList.length)
      : 0;
    const errCount = (ui.state.missedObjectiveIds || []).length + (ui.state.missedWrittenIds || []).length;

    const mPill = document.getElementById('top-mastery-pill');
    const ePill = document.getElementById('top-errors-pill');
    const tText = document.getElementById('study-timer-text');
    if (mPill) mPill.textContent = `Dominio: ${avgPct}%`;
    if (ePill) {
      ePill.textContent = `Errores: ${errCount}`;
      ePill.className = `pill ${errCount > 0 ? 'pill-warn' : 'pill-ok'}`;
    }
    if (tText) tText.textContent = formatDuration(ui.state.studySeconds);
  }

  function setNavActive(view) {
    document.querySelectorAll('#nav-tabs .nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });
  }

  function showToast(msg) {
    ui.toastMsg = msg;
    const existing = document.getElementById('toast-banner');
    if (existing) existing.remove();
    const div = document.createElement('div');
    div.id = 'toast-banner';
    div.className = 'notice notice-ok';
    div.style.marginBottom = '14px';
    div.textContent = msg;
    const root = document.getElementById('app-root');
    if (root) root.prepend(div);
    setTimeout(() => {
      const el = document.getElementById('toast-banner');
      if (el) el.remove();
    }, 4500);
  }

  function clearExamTimer() {
    if (ui.examTimerInterval) {
      clearInterval(ui.examTimerInterval);
      ui.examTimerInterval = null;
    }
  }

  function startExamTimer() {
    clearExamTimer();
    if (!ui.activeSession || ui.activeResult) return;
    ui.examTimerInterval = setInterval(() => {
      if (!ui.activeSession || ui.activeResult) {
        clearExamTimer();
        return;
      }
      ui.examRemainingSec = Math.max(0, ui.examRemainingSec - 1);
      const timerEl = document.getElementById('exam-countdown');
      if (timerEl) {
        timerEl.textContent = formatDuration(ui.examRemainingSec);
        timerEl.classList.toggle('timer-warn', ui.examRemainingSec <= 300);
      }
      if (ui.state.activeExam) {
        ui.state.activeExam.remainingSec = ui.examRemainingSec;
        Storage.save(ui.state);
      }
    }, 1000);
  }

  function persistActiveExam() {
    if (!ui.activeSession || ui.activeResult) {
      ui.state = Storage.update(st => { st.activeExam = null; return st; });
      return;
    }
    ui.state = Storage.update(st => {
      st.activeExam = {
        session: ui.activeSession,
        objectiveAnswers: ui.activeSession._objAns || {},
        writtenAnswers: ui.activeSession._wrtAns || {},
        remainingSec: ui.examRemainingSec
      };
      return st;
    });
  }

  function startExamSession(session) {
    ui.activeSession = {
      ...session,
      _objAns: {},
      _wrtAns: {}
    };
    ui.activeResult = null;
    ui.examRemainingSec = (session.durationMinutes || 45) * 60;
    persistActiveExam();
    ui.view = 'examenes';
    setNavActive('examenes');
    render();
    startExamTimer();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ===================== VISTAS =====================

  function renderDashboard() {
    const masteryList = Adaptive.computeBlockMastery(ui.state, ui.banks);
    const weakBlocks = Adaptive.getWeakBlocks(masteryList, 4);
    const rec = Adaptive.getNextRecommendation(ui.state, ui.banks);
    const fcStats = Flashcards.getStats(ui.banks.flashcards, ui.state.srs);
    const planProg = Adaptive.getNineHourPlanProgress(ui.state);
    const history = ui.state.examHistory || [];
    const avgScore = history.length
      ? (history.reduce((a, h) => a + h.score20, 0) / history.length).toFixed(1)
      : '—';
    const avgPct = masteryList.length
      ? Math.round(masteryList.reduce((a, b) => a + b.masteryPct, 0) / masteryList.length)
      : 0;

    let okCount = 0, partCount = 0, badCount = 0;
    for (const h of history) {
      for (const o of (h.objectiveDetails || [])) {
        if (o.isCorrect) okCount++; else badCount++;
      }
      for (const w of (h.writtenDetails || [])) {
        if (w.status === 'correcta') okCount++;
        else if (w.status === 'parcial' || w.status === 'incompleta') partCount++;
        else badCount++;
      }
    }

    return `
      <div class="notice">
        <strong>Almacenamiento local transparente:</strong> Tu avance se guarda automáticamente en este navegador (<code>LocalStorage</code>). No se sincroniza entre dispositivos ni con servidores externos; usa <em>Exportar Respaldo JSON</em> para mover tu progreso entre PC y celular.
      </div>

      ${ui.state.activeExam ? `
        <div class="notice notice-warn" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div><strong>Simulacro en curso guardado:</strong> ${esc(ui.state.activeExam.session.title)} (${formatDuration(ui.state.activeExam.remainingSec || 0)} restantes).</div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-primary btn-sm" id="resume-exam-btn" type="button">Continuar Simulacro</button>
            <button class="btn btn-sm" id="discard-active-exam-btn" type="button">Descartar</button>
          </div>
        </div>
      ` : ''}

      <div class="grid-4" style="margin-bottom:16px;">
        <div class="card kpi-card">
          <div class="kpi-label">Promedio Vigesimal</div>
          <div class="kpi-value">${avgScore} <span style="font-size:0.9rem;color:var(--muted-text)">/ 20</span></div>
          <div class="kpi-sub">${history.length} evaluaciones rendidas</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-label">Dominio Global</div>
          <div class="kpi-value">${avgPct}%</div>
          <div class="kpi-sub">Sobre 12 bloques del curso</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-label">Flashcards SRS</div>
          <div class="kpi-value">${fcStats.mastered} <span style="font-size:0.9rem;color:var(--muted-text)">/ ${fcStats.total}</span></div>
          <div class="kpi-sub">${fcStats.dueNow} vencidas para repasar ahora</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-label">Plan 9 Horas (07:00–16:00)</div>
          <div class="kpi-value">${planProg.percentage}%</div>
          <div class="kpi-sub">${planProg.completedCount} de ${planProg.totalCount} tramos cerrados</div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:16px;">
        <div class="card">
          <h3 style="margin-top:0;">🎯 Siguiente Paso Recomendado</h3>
          <p style="font-weight:700;color:var(--primary);margin-bottom:6px;">${esc(rec.title)}</p>
          <p style="font-size:0.9rem;color:var(--muted);margin-bottom:14px;">${esc(rec.reason)}</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button class="btn btn-primary" id="rec-action-btn" type="button"
              data-view="${esc(rec.view)}" data-mode="${esc(rec.mode || '')}" data-block="${esc(rec.blockNumber || '')}">
              ${esc(rec.actionLabel)}
            </button>
            <a class="btn" href="documents/COMPENDIO_TEORICO_FINAL_6_HOJAS.pdf" target="_blank" rel="noopener">📥 Compendio 6 Hojas (PDF)</a>
            <a class="btn" href="documents/SOLUCIONARIO_MAESTRO_10_EXAMENES.md" target="_blank" rel="noopener">📑 Solucionario</a>
          </div>
        </div>

        <div class="card">
          <h3 style="margin-top:0;">🚨 Bloques Prioritarios por Reforzar</h3>
          <div style="display:grid;gap:8px;">
            ${weakBlocks.map(b => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border:1px solid var(--border);border-radius:8px;">
                <div>
                  <strong>B${String(b.blockNumber).padStart(2, '0')} · ${esc(b.title)}</strong>
                  <span class="badge ${b.sourceStatus === 'confirmado' ? 'badge-confirmado' : 'badge-silabo'}" style="margin-left:6px;">
                    ${b.sourceStatus === 'confirmado' ? 'Confirmado' : 'Complemento Sílabo'}
                  </span>
                </div>
                <button class="btn btn-sm open-block-btn" data-block="${b.blockNumber}" type="button">${b.masteryPct}% · Repasar</button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:16px;">
        <div class="card">
          <h3 style="margin-top:0;">Dominio por los 12 Bloques Temáticos</h3>
          ${Analytics.renderBlockMasteryBarChart(masteryList)}
        </div>
        <div class="card">
          <h3 style="margin-top:0;">Evolución de Notas (/20)</h3>
          ${Analytics.renderScoreHistoryChart(history)}
          <div style="margin-top:12px;">
            ${Analytics.renderAccuracyDonut(okCount, partCount, badCount)}
          </div>
        </div>
      </div>

      <div class="card">
        <h3 style="margin-top:0;">💾 Gestión de Datos, Ponderación y Respaldo</h3>
        <div class="toolbar">
          <label style="font-size:0.86rem;">Nombre en Hoja A4:
            <input class="input" id="student-name-input" type="text" value="${esc(ui.state.studentName)}" style="margin-left:6px;width:220px;" />
          </label>
          <button class="btn btn-sm" id="save-name-btn" type="button">Guardar Nombre</button>
          <button class="btn btn-sm" id="export-json-btn" type="button">📤 Exportar Respaldo JSON</button>
          <label class="btn btn-sm" style="cursor:pointer;">
            📥 Importar JSON
            <input type="file" id="import-json-input" accept=".json,application/json" style="display:none;" />
          </label>
          <button class="btn btn-sm btn-bad" id="reset-progress-btn" type="button">🗑 Reiniciar Todo</button>
        </div>
        ${history.length > 0 ? `
          <h4 style="margin:12px 0 8px;">Historial Reciente de Exámenes</h4>
          <table class="table-clean">
            <thead><tr><th>Examen / Modo</th><th>Tipo</th><th>Obj.</th><th>Des.</th><th>Nota /20</th><th>Estado</th></tr></thead>
            <tbody>
              ${history.slice(0, 8).map(h => `
                <tr>
                  <td><strong>${esc(h.title)}</strong><br><small style="color:var(--muted-text)">${esc((h.dateIso || '').slice(0, 16).replace('T', ' '))}</small></td>
                  <td>${h.mode === 'examen' ? 'Examen' : 'Práctica'}</td>
                  <td>${h.rawObjEarned}/${h.rawObjMax}</td>
                  <td>${h.rawWrtEarned}/${h.rawWrtMax}</td>
                  <td><strong>${h.score20}/20</strong></td>
                  <td><span class="pill pill-${esc(h.classification?.badge || 'primary')}">${esc(h.classification?.label || '')}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}
      </div>
    `;
  }

  function renderPlan() {
    const planProg = Adaptive.getNineHourPlanProgress(ui.state);
    return `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <h2 style="margin:0;">🕘 Plan Adaptativo de Estudio Continuo — 9 Horas (07:00 a 16:00)</h2>
            <p style="margin:4px 0 0;color:var(--muted);">Marca cada bloque conforme lo completes. Cada tramo enlaza directo con su actividad.</p>
          </div>
          <span class="pill pill-primary" style="font-size:0.95rem;">Progreso: ${planProg.completedCount}/${planProg.totalCount} (${planProg.percentage}%)</span>
        </div>
      </div>
      <div>
        ${planProg.slots.map(s => `
          <div class="slot-row ${s.completed ? 'done' : ''}">
            <input type="checkbox" class="plan-check" data-slot="${esc(s.id)}" ${s.completed ? 'checked' : ''} style="width:20px;height:20px;cursor:pointer;" />
            <div class="slot-time">${esc(s.time)}</div>
            <div>
              <div style="font-weight:700;">${esc(s.phase)} — ${esc(s.title)}</div>
              <div style="font-size:0.86rem;color:var(--muted);">${esc(s.activity)}</div>
            </div>
            <button class="btn btn-sm btn-primary slot-cta" type="button"
              data-view="${esc(s.ctaView || '')}"
              data-mode="${esc(s.ctaMode || '')}"
              data-block="${esc(s.ctaBlock || '')}"
              data-exam="${esc(s.ctaExam || '')}">
              Ir ahora →
            </button>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderTheory() {
    const blocks = ui.banks.theory.blocks || [];
    const topics = ui.banks.theory.topics || [];
    const q = Grading.normalizeText(ui.theorySearch);

    const filtered = topics.filter(t => {
      if (ui.theoryFilterBlock !== 'all' && Number(ui.theoryFilterBlock) !== t.blockNumber) return false;
      if (!q) return true;
      const haystack = Grading.normalizeText([
        t.id, t.title, t.blockTitle, t.technicalExplanation, t.simpleExplanation,
        ...(t.keywords || []), ...(t.applications || [])
      ].join(' '));
      return haystack.includes(q);
    });

    return `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <h2 style="margin:0;">📘 Compendio Teórico Estructurado (24 Temas · 12 Bloques)</h2>
            <p style="margin:4px 0 0;font-size:0.86rem;color:var(--muted);">
              <span class="badge badge-confirmado">Confirmado en cuaderno/clase/manuales</span> (T01–T23) ·
              <span class="badge badge-silabo">Complemento del Sílabo U4</span> (T24: Saint-Venant). Palabras clave resaltadas.
            </p>
          </div>
          <a class="btn btn-primary btn-sm" href="documents/COMPENDIO_TEORICO_FINAL_6_HOJAS.pdf" target="_blank" rel="noopener">📥 Descargar PDF 6 Hojas</a>
        </div>
        <div class="toolbar" style="margin-bottom:0;">
          <input class="input" id="theory-search-input" type="search" placeholder="Buscar concepto (ej. tirantes conjugados, Art. 35, USBR, sifón)..." value="${esc(ui.theorySearch)}" style="flex:1;min-width:240px;" />
          <select class="select" id="theory-block-select">
            <option value="all">Todos los bloques (12)</option>
            ${blocks.map(b => `<option value="${b.block}" ${Number(ui.theoryFilterBlock) === b.block ? 'selected' : ''}>B${String(b.block).padStart(2, '0')} · ${esc(b.title)}</option>`).join('')}
          </select>
        </div>
      </div>

      ${filtered.length === 0 ? '<div class="card">No se encontraron temas con ese criterio de búsqueda.</div>' : ''}

      ${filtered.map(t => {
        const mStatus = ui.state.topicStatus[t.id] || 'pendiente';
        return `
          <article class="card topic-card">
            <div class="topic-header">
              <div>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:4px;">
                  <span class="pill">B${String(t.blockNumber).padStart(2, '0')} · ${esc(t.id)}</span>
                  <span class="badge ${t.sourceStatus === 'confirmado' ? 'badge-confirmado' : 'badge-silabo'}">
                    ${t.sourceStatus === 'confirmado' ? 'Confirmado curso' : 'Complemento Sílabo'}
                  </span>
                  <span class="badge badge-status-${esc(mStatus)}">${esc(mStatus.toUpperCase())}</span>
                </div>
                <h3 style="margin:4px 0;">${esc(t.title)}</h3>
                <small style="color:var(--muted-text);">Unidad ${esc(t.unit)} · Fuentes: ${(t.sources || []).map(esc).join(', ')}</small>
              </div>
              <div>
                <select class="select topic-status-select" data-tid="${esc(t.id)}" aria-label="Estado de dominio para ${esc(t.id)}">
                  <option value="pendiente" ${mStatus === 'pendiente' ? 'selected' : ''}>⬜ Pendiente</option>
                  <option value="proceso" ${mStatus === 'proceso' ? 'selected' : ''}>🟡 En proceso</option>
                  <option value="aprendido" ${mStatus === 'aprendido' ? 'selected' : ''}>✅ Aprendido</option>
                </select>
              </div>
            </div>

            <p><strong>Explicación técnica rigurosa:</strong> ${highlightKeywords(t.technicalExplanation, t.keywords)}</p>
            <p><strong>En palabras simples (para recordar en el examen):</strong> ${highlightKeywords(t.simpleExplanation, t.keywords)}</p>

            ${(t.formulas || []).length ? `
              <div class="formula-row">
                ${t.formulas.map(f => `
                  <div class="formula-chip">
                    <div class="f-math">$${esc(f.latex)}$</div>
                    <small>${esc(f.meaning)}</small>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            <div class="grid-2" style="margin-top:10px;">
              <div>
                <strong>Aplicaciones en obras reales:</strong>
                <ul style="margin:6px 0;padding-left:18px;font-size:0.88rem;">
                  ${(t.applications || []).map(a => `<li>${esc(a)}</li>`).join('')}
                </ul>
              </div>
              <div>
                <strong>Errores típicos que debes evitar:</strong>
                <ul style="margin:6px 0;padding-left:18px;font-size:0.88rem;color:var(--bad);">
                  ${(t.commonMistakes || []).map(m => `<li>${esc(m)}</li>`).join('')}
                </ul>
              </div>
            </div>

            ${(t.comparisons || []).length ? `
              <table class="table-clean">
                <thead><tr><th>Concepto A</th><th>Concepto B</th><th>Diferencia clave</th></tr></thead>
                <tbody>
                  ${t.comparisons.map(c => `<tr><td><strong>${esc(c.conceptA)}</strong></td><td><strong>${esc(c.conceptB)}</strong></td><td>${esc(c.difference)}</td></tr>`).join('')}
                </tbody>
              </table>
            ` : ''}

            ${(t.professorQuestions || []).length ? `
              <div class="notice" style="margin-top:10px;margin-bottom:0;">
                <strong>Preguntas probables de examen:</strong>
                <ul style="margin:4px 0 0;padding-left:18px;">
                  ${t.professorQuestions.map(pq => `<li>${esc(pq)}</li>`).join('')}
                </ul>
              </div>
            ` : ''}
          </article>
        `;
      }).join('')}
    `;
  }

  function rebuildFlashcardQueue() {
    ui.fcQueue = Flashcards.buildQueue(ui.banks.flashcards, ui.state.srs, {
      blockNumber: ui.fcBlock,
      category: ui.fcCategory,
      difficulty: ui.fcDifficulty,
      onlyDue: ui.fcOnlyDue
    });
    ui.fcIndex = 0;
    ui.fcFlipped = false;
  }

  function renderFlashcards() {
    if (!ui.fcQueue.length) {
      ui.fcQueue = Flashcards.buildQueue(ui.banks.flashcards, ui.state.srs, {
        blockNumber: ui.fcBlock, category: ui.fcCategory, difficulty: ui.fcDifficulty, onlyDue: ui.fcOnlyDue
      });
    }
    const stats = Flashcards.getStats(ui.banks.flashcards, ui.state.srs);
    const card = ui.fcQueue[ui.fcIndex] || null;
    const blocks = ui.banks.theory.blocks || [];
    const cats = [...new Set((ui.banks.flashcards || []).map(c => c.category))];

    return `
      <div class="fc-wrapper">
        <div class="card" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
            <h2 style="margin:0;">🗂 Sistema SRS Intradía (${stats.total} Tarjetas)</h2>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <span class="pill pill-ok">Dominadas: ${stats.mastered}</span>
              <span class="pill pill-warn">Vencidas: ${stats.dueNow}</span>
              <span class="pill">Nuevas: ${stats.unseen}</span>
            </div>
          </div>
          <div class="toolbar" style="margin-bottom:0;">
            <select class="select" id="fc-block-filter">
              <option value="all">Todos los bloques</option>
              ${blocks.map(b => `<option value="${b.block}" ${Number(ui.fcBlock) === b.block ? 'selected' : ''}>B${String(b.block).padStart(2, '0')} · ${esc(b.title)}</option>`).join('')}
            </select>
            <select class="select" id="fc-cat-filter">
              <option value="all">Todas las categorías</option>
              ${cats.map(c => `<option value="${esc(c)}" ${ui.fcCategory === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
            <select class="select" id="fc-diff-filter">
              <option value="all">Todas las dificultades</option>
              <option value="basico" ${ui.fcDifficulty === 'basico' ? 'selected' : ''}>Básico</option>
              <option value="intermedio" ${ui.fcDifficulty === 'intermedio' ? 'selected' : ''}>Intermedio</option>
              <option value="avanzado" ${ui.fcDifficulty === 'avanzado' ? 'selected' : ''}>Avanzado</option>
            </select>
            <label style="font-size:0.84rem;display:flex;align-items:center;gap:5px;">
              <input type="checkbox" id="fc-only-due" ${ui.fcOnlyDue ? 'checked' : ''} /> Solo vencidas
            </label>
          </div>
        </div>

        ${card ? `
          <div style="display:flex;justify-content:space-between;font-size:0.84rem;color:var(--muted);">
            <span>Tarjeta ${ui.fcIndex + 1} de ${ui.fcQueue.length} · <strong>${esc(card.id)}</strong> (Bloque ${card.blockNumber} · ${esc(card.category)} · ${esc(card.difficulty)})</span>
            <span>Atajos: <kbd>Espacio</kbd> voltear · <kbd>1–4</kbd> calificar</span>
          </div>
          <div class="fc-stage">
            <div class="fc-card ${ui.fcFlipped ? 'flipped' : ''}" id="fc-card-flip" role="button" tabindex="0" aria-label="Voltear flashcard">
              <div class="fc-face">
                <div style="font-size:0.78rem;font-weight:700;color:var(--primary);text-transform:uppercase;">PREGUNTA DE MEMORIA ACTIVA (clic para voltear)</div>
                <div class="fc-q">${esc(card.question)}</div>
                <div style="font-size:0.8rem;color:var(--muted-text);">Palabras clave esperadas: ${(card.keywords || []).length}</div>
              </div>
              <div class="fc-face fc-back">
                <div style="font-size:0.78rem;font-weight:700;color:var(--ok);text-transform:uppercase;">RESPUESTA TÉCNICA OFICIAL</div>
                <div class="fc-a">${highlightKeywords(card.answer, card.keywords)}</div>
                <div style="font-size:0.8rem;color:var(--muted);"><strong>Palabras clave:</strong> ${(card.keywords || []).map(esc).join(' · ')}</div>
              </div>
            </div>
          </div>

          <div class="fc-ratings">
            <button class="btn btn-bad fc-rate-btn" data-rating="no_lo_se" type="button">1 · No lo sé (1m)</button>
            <button class="btn fc-rate-btn" data-rating="cuesta" type="button" style="border-color:var(--warn);">2 · Me cuesta (10m)</button>
            <button class="btn fc-rate-btn" data-rating="parcial" type="button" style="border-color:var(--primary);">3 · Parcial (35m)</button>
            <button class="btn btn-ok fc-rate-btn" data-rating="domino" type="button">4 · Lo domino (2h)</button>
          </div>
        ` : `
          <div class="card" style="text-align:center;">
            <h3>¡Cola actual completada!</h3>
            <p>No quedan tarjetas pendientes para los filtros elegidos.</p>
            <button class="btn btn-primary" id="fc-reset-filters-btn" type="button">Mostrar todas las tarjetas</button>
          </div>
        `}
      </div>
    `;
  }

  function renderExamsHub() {
    if (ui.activeSession) return renderA4Exam();

    const exams = ui.banks.exams || [];
    const historyByExam = new Map();
    for (const h of (ui.state.examHistory || [])) {
      if (!historyByExam.has(h.examId)) historyByExam.set(h.examId, h);
    }

    return `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <h2 style="margin:0;">📄 Simulacros Reales en Hoja A4 (EX-01 a EX-10)</h2>
            <p style="margin:4px 0 0;color:var(--muted);">Cada examen reproduce la estructura del docente: <strong>10 objetivas (10 pts) + 3 desarrollo abierto (3 + 3 + 4 = 10 pts) = 20 pts</strong>. Imprimible en hoja A4.</p>
          </div>
          <a class="btn btn-sm" href="documents/SOLUCIONARIO_MAESTRO_10_EXAMENES.md" target="_blank" rel="noopener">📑 Ver Solucionario Maestro</a>
        </div>
      </div>

      <div class="grid-2">
        ${exams.map(ex => {
          const prev = historyByExam.get(ex.id);
          return `
            <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <span class="pill pill-primary">${esc(ex.id)} · ${ex.durationMinutes} min</span>
                  ${prev ? `<span class="pill pill-${esc(prev.classification?.badge || 'primary')}">Última nota: ${prev.score20}/20</span>` : '<span class="pill">Sin intentar</span>'}
                </div>
                <h3 style="margin:10px 0 4px;">${esc(ex.title)}</h3>
                <div style="font-size:0.86rem;color:var(--muted);">Nivel: <strong>${esc(ex.level)}</strong> · 10 objetivas + 3 abiertas (20 pts)</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button class="btn btn-primary btn-sm start-fixed-exam-btn" data-exam="${esc(ex.id)}" data-fmode="practica" type="button">✏️ Modo Práctica</button>
                <button class="btn btn-sm start-fixed-exam-btn" data-exam="${esc(ex.id)}" data-fmode="examen" type="button">⏱ Modo Examen Real</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderA4Exam() {
    const sess = ui.activeSession;
    const res = ui.activeResult;
    const objAns = sess._objAns || {};
    const wrtAns = sess._wrtAns || {};
    const answeredObjCount = sess.objectives.filter(q => typeof objAns[q.id] === 'number').length;
    const isPracticeImmediate = sess.mode === 'practica' && !res;

    const resObjMap = new Map();
    const resWrtMap = new Map();
    if (res) {
      for (const o of res.objectiveDetails) resObjMap.set(o.id, o);
      for (const w of res.writtenDetails) resWrtMap.set(w.questionId, w);
    }

    return `
      <div class="a4-container">
        <div class="exam-toolbar no-print">
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
            <button class="btn btn-sm" id="back-to-exams-btn" type="button">← Volver</button>
            <span class="pill pill-primary" id="exam-answered-pill">Objetivas: ${answeredObjCount}/${sess.objectives.length}</span>
            <span class="pill ${ui.examRemainingSec <= 300 ? 'timer-warn' : ''}">⏱ <span id="exam-countdown">${formatDuration(ui.examRemainingSec)}</span></span>
            <label style="font-size:0.82rem;">Modo:
              <select class="select" id="switch-exam-mode" style="padding:4px 8px;font-size:0.82rem;" ${res ? 'disabled' : ''}>
                <option value="practica" ${sess.mode === 'practica' ? 'selected' : ''}>Práctica (guía inmediata)</option>
                <option value="examen" ${sess.mode === 'examen' ? 'selected' : ''}>Examen (feedback al entregar)</option>
              </select>
            </label>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm" id="print-blank-a4-btn" type="button">🖨 Imprimir A4 en Blanco</button>
            <button class="btn btn-sm" id="print-current-a4-btn" type="button">🖨 Imprimir A4 Actual</button>
            ${!res
              ? `<button class="btn btn-primary btn-sm" id="submit-exam-btn" type="button">✅ Entregar y Calificar</button>`
              : `<button class="btn btn-ok btn-sm" id="retake-exam-btn" type="button">🔄 Nuevo Intento</button>`
            }
          </div>
        </div>

        <section class="a4-sheet">
          <header class="a4-header">
            <div>
              <div class="a4-univ">Universidad Continental · Ingeniería Civil · Asignatura ASUC00436</div>
              <h1 class="a4-title">${esc(sess.title)}</h1>
              <div class="a4-meta">
                Estudiante: <strong>${esc(ui.state.studentName)}</strong> · Nivel: ${esc(sess.level)} · ${esc(sess.scaleNote)}
              </div>
            </div>
            ${res ? `
              <div class="score-seal ${esc(res.classification.badge)}">
                <div class="score-seal-num">${res.score20}</div>
                <div class="score-seal-lbl">de 20 pts · ${esc(res.classification.label)}</div>
              </div>
            ` : `
              <div class="score-seal">
                <div class="score-seal-num">__ / 20</div>
                <div class="score-seal-lbl">${sess.mode === 'examen' ? 'Evaluación Cerrada' : 'Práctica Guiada'}</div>
              </div>
            `}
          </header>

          ${res ? `
            <div class="notice ${res.score20 >= 13 ? 'notice-ok' : 'notice-warn'} no-print">
              <strong>Resultado Final: ${res.score20} / 20</strong>
              (Objetivas: ${res.rawObjEarned}/${res.rawObjMax} · Desarrollo: ${res.rawWrtEarned}/${res.rawWrtMax}).
              ${esc(Grading.DISCLAIMER_TEXT)}
            </div>
          ` : ''}

          ${sess.objectives.length > 0 ? `
            <div class="a4-section-title">Parte I — Preguntas Objetivas para Marcar (${sess.objectives.length} reactivos)</div>
            ${sess.objectives.map((q, idx) => {
              const sel = objAns[q.id];
              const qRes = resObjMap.get(q.id);
              const showImmediate = (isPracticeImmediate && typeof sel === 'number') || Boolean(res);
              return `
                <div class="question-block" data-qid="${esc(q.id)}">
                  <div class="q-stem">${idx + 1}. <span style="color:var(--muted-text);font-size:0.78rem;">[${esc(q.id)} · B${q.blockNumber}]</span> ${esc(q.prompt)}</div>
                  <div class="options-list">
                    ${q.options.map((opt, oIdx) => {
                      const letter = ['A', 'B', 'C', 'D'][oIdx];
                      const isSel = sel === oIdx;
                      let cls = 'option-item';
                      if (isSel) cls += ' selected';
                      if (showImmediate) {
                        if (oIdx === q.correctIndex) cls += ' opt-correct';
                        else if (isSel && oIdx !== q.correctIndex) cls += ' opt-wrong';
                      }
                      return `
                        <label class="${cls}">
                          <input type="radio" name="obj_${esc(q.id)}" value="${oIdx}" class="obj-radio" data-qid="${esc(q.id)}" ${isSel ? 'checked' : ''} ${res ? 'disabled' : ''} />
                          <span><strong>${letter})</strong> ${esc(opt)}</span>
                        </label>
                      `;
                    }).join('')}
                  </div>
                  ${showImmediate ? `
                    <div class="feedback-box ${sel === q.correctIndex ? 'ok' : 'bad'}">
                      <strong>${sel === q.correctIndex ? '✓ Correcto (+1 pt)' : `✗ Incorrecto — Clave: ${['A','B','C','D'][q.correctIndex]}`}</strong><br>
                      ${esc(q.explanation)}
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          ` : ''}

          ${sess.writtens.length > 0 ? `
            <div class="a4-section-title">Parte II — Preguntas de Desarrollo Escrito (${sess.writtens.length} preguntas)</div>
            ${sess.writtens.map((w, idx) => {
              const textVal = wrtAns[w.id] || '';
              const wCount = textVal.trim() ? textVal.trim().split(/\s+/).length : 0;
              const wRes = resWrtMap.get(w.id);
              const boxCls = !wRes ? '' : (wRes.status === 'correcta' ? 'ok' : (wRes.status === 'parcial' || wRes.status === 'incompleta' ? 'warn' : 'bad'));
              return `
                <div class="question-block" data-wid="${esc(w.id)}">
                  <div class="q-stem">
                    ${sess.objectives.length + idx + 1}. <span class="pill" style="padding:2px 8px;font-size:0.75rem;">${w.points} pts · ${esc(w.id)} (B${w.blockNumber})</span>
                    ${esc(w.prompt)}
                  </div>
                  <textarea class="written-textarea" data-wid="${esc(w.id)}" placeholder="Redacta con tus propias palabras: explica el fundamento físico/normativo, menciona ejemplos de estructuras hidráulicas y diferencia los conceptos..." ${res ? 'readonly' : ''}>${esc(textVal)}</textarea>
                  <div class="written-meta">
                    <span class="word-count" data-wid="${esc(w.id)}">Palabras escritas: ${wCount}</span>
                    <span>Evaluación por conceptos esenciales + detección de contradicciones/inversiones</span>
                  </div>
                  ${wRes ? `
                    <div class="feedback-box ${boxCls}">
                      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
                        <strong>Puntaje: ${wRes.score} / ${wRes.maxPoints} pts (${wRes.percentage}%) — Estado: ${esc(wRes.status.toUpperCase())}</strong>
                        ${wRes.inversionDetected ? '<span class="badge" style="background:var(--bad);color:#fff;">INVERSIÓN CONCEPTUAL</span>' : ''}
                        ${wRes.contradictionDetected ? '<span class="badge" style="background:var(--bad);color:#fff;">CONTRADICCIÓN INTERNA</span>' : ''}
                      </div>
                      <p style="margin:4px 0;">${esc(wRes.explanation)}</p>
                      ${wRes.identifiedConcepts.length ? `<p style="margin:4px 0;"><strong>✓ Conceptos identificados:</strong> ${wRes.identifiedConcepts.map(esc).join(' · ')}</p>` : ''}
                      ${wRes.missingConcepts.length ? `<p style="margin:4px 0;"><strong>⚠ Conceptos faltantes:</strong> ${wRes.missingConcepts.map(esc).join(' · ')}</p>` : ''}
                      ${wRes.errorsFound.length ? `<p style="margin:4px 0;color:var(--bad);"><strong>✗ Errores detectados:</strong> ${wRes.errorsFound.map(esc).join(' · ')}</p>` : ''}
                      <details style="margin-top:6px;">
                        <summary style="cursor:pointer;font-weight:700;">Ver Respuesta Modelo y Recomendación</summary>
                        <p style="margin:6px 0 4px;"><strong>Respuesta Modelo:</strong> ${esc(wRes.modelAnswer)}</p>
                        <p style="margin:0;color:var(--muted);"><strong>Consejo:</strong> ${esc(wRes.recommendation)}</p>
                      </details>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          ` : ''}

          ${!res ? `
            <div style="margin-top:22px;text-align:right;" class="no-print">
              <button class="btn btn-primary" id="submit-exam-bottom-btn" type="button">✅ Finalizar, Corregir Hoja A4 y Guardar Nota (/20)</button>
            </div>
          ` : ''}
        </section>
      </div>
    `;
  }

  function renderModesHub() {
    const errTotal = (ui.state.missedObjectiveIds || []).length + (ui.state.missedWrittenIds || []).length;
    return `
      <div class="card" style="margin-bottom:16px;">
        <h2 style="margin:0;">🎯 7 Modos Inteligentes de Estudio y Recuperación Activa</h2>
        <p style="margin:4px 0 0;color:var(--muted);">Cada modo genera dinámicamente un entrenamiento en hoja A4 adaptado a tu momento de preparación.</p>
      </div>
      <div class="grid-3">
        ${ExamEngine.SPECIAL_MODES.map(m => `
          <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span class="pill pill-primary">${m.defaultDurationMin} min</span>
                ${m.id === 'errores' ? `<span class="pill ${errTotal ? 'pill-warn' : 'pill-ok'}">${errTotal} pendientes</span>` : ''}
              </div>
              <h3 style="margin:10px 0 6px;">${esc(m.name)}</h3>
              <p style="font-size:0.88rem;color:var(--muted);margin:0;">${esc(m.description)}</p>
            </div>
            <button class="btn btn-primary btn-sm start-mode-btn" data-mode="${esc(m.id)}" type="button">Iniciar ${esc(m.name)}</button>
          </div>
        `).join('')}
      </div>
    `;
  }

  function render() {
    const root = document.getElementById('app-root');
    if (!root || !ui.banks) return;

    let html = '';
    if (ui.view === 'dashboard') html = renderDashboard();
    else if (ui.view === 'plan') html = renderPlan();
    else if (ui.view === 'teoria') html = renderTheory();
    else if (ui.view === 'flashcards') html = renderFlashcards();
    else if (ui.view === 'examenes') html = renderExamsHub();
    else if (ui.view === 'modos') html = renderModesHub();

    root.innerHTML = html;
    renderMathIn(root);
    updateHeaderMetrics();
  }

  function submitCurrentExam() {
    if (!ui.activeSession || ui.activeResult) return;
    clearExamTimer();
    const res = ExamEngine.evaluateExam(
      ui.activeSession,
      ui.activeSession._objAns || {},
      ui.activeSession._wrtAns || {},
      ui.banks,
      Grading,
      ui.state.gradingConfig
    );
    ui.activeResult = res;

    ui.state = Storage.update(st => {
      st.activeExam = null;
      st.examHistory = [res, ...(st.examHistory || [])].slice(0, 100);
      return st;
    });
    ui.state = Storage.recordMissed(res.missedObj, res.missedWrt, res.resolvedObj, res.resolvedWrt);

    render();
    showToast(`Hoja A4 calificada: ${res.score20}/20 (${res.classification.label}).`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ===================== EVENTOS =====================

  function attachEvents() {
    document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
      const next = ui.state.theme === 'dark' ? 'light' : 'dark';
      ui.state = Storage.update(st => { st.theme = next; return st; });
      applyTheme(next);
    });

    document.getElementById('nav-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.nav-btn');
      if (!btn) return;
      ui.view = btn.dataset.view;
      setNavActive(ui.view);
      render();
    });

    document.body.addEventListener('click', (e) => {
      const target = e.target;

      if (target.closest('#resume-exam-btn') && ui.state.activeExam) {
        clearExamTimer();
        const saved = ui.state.activeExam;
        ui.activeSession = {
          ...saved.session,
          _objAns: saved.objectiveAnswers || {},
          _wrtAns: saved.writtenAnswers || {}
        };
        ui.activeResult = null;
        ui.examRemainingSec = typeof saved.remainingSec === 'number'
          ? saved.remainingSec
          : (saved.session.durationMinutes || 45) * 60;
        ui.view = 'examenes';
        setNavActive('examenes');
        render();
        startExamTimer();
        return;
      }

      if (target.closest('#discard-active-exam-btn')) {
        ui.state = Storage.update(st => { st.activeExam = null; return st; });
        render();
        return;
      }

      const recBtn = target.closest('#rec-action-btn, .slot-cta');
      if (recBtn) {
        const v = recBtn.dataset.view;
        const m = recBtn.dataset.mode;
        const b = recBtn.dataset.block;
        const ex = recBtn.dataset.exam;
        if (m) {
          startExamSession(ExamEngine.buildSpecialModeSession(m, ui.banks, ui.state, Adaptive));
        } else if (ex) {
          startExamSession(ExamEngine.buildFixedExamSession(ex, ui.banks, 'practica'));
        } else if (v === 'teoria' && b) {
          ui.theoryFilterBlock = Number(b);
          ui.view = 'teoria';
          setNavActive('teoria');
          render();
        } else if (v) {
          ui.view = v;
          setNavActive(v);
          render();
        }
        return;
      }

      const openBlk = target.closest('.open-block-btn');
      if (openBlk) {
        ui.theoryFilterBlock = Number(openBlk.dataset.block);
        ui.view = 'teoria';
        setNavActive('teoria');
        render();
        return;
      }

      if (target.closest('#save-name-btn')) {
        const val = document.getElementById('student-name-input')?.value?.trim();
        if (val) {
          ui.state = Storage.update(st => { st.studentName = val; return st; });
          showToast('Nombre guardado para tus hojas A4.');
        }
        return;
      }

      if (target.closest('#export-json-btn')) {
        const dataStr = Storage.exportProgress();
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `respaldo-hidroexam-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Respaldo JSON descargado correctamente.');
        return;
      }

      if (target.closest('#reset-progress-btn')) {
        if (window.confirm('¿Seguro que deseas reiniciar todo tu progreso local (notas, flashcards y checklist)?')) {
          clearExamTimer();
          ui.activeSession = null;
          ui.activeResult = null;
          ui.state = Storage.resetProgress();
          applyTheme(ui.state.theme);
          render();
          showToast('Progreso reiniciado desde cero.');
        }
        return;
      }

      if (target.closest('#fc-card-flip')) {
        ui.fcFlipped = !ui.fcFlipped;
        document.getElementById('fc-card-flip')?.classList.toggle('flipped', ui.fcFlipped);
        return;
      }

      const rateBtn = target.closest('.fc-rate-btn');
      if (rateBtn && ui.fcQueue[ui.fcIndex]) {
        const card = ui.fcQueue[ui.fcIndex];
        const rating = rateBtn.dataset.rating;
        const rev = Flashcards.reviewCard(ui.state.srs, card.id, rating);
        ui.state = Storage.update(st => { st.srs = rev.updatedSrs; return st; });
        ui.fcFlipped = false;
        ui.fcIndex++;
        if (ui.fcIndex >= ui.fcQueue.length) rebuildFlashcardQueue();
        render();
        return;
      }

      if (target.closest('#fc-reset-filters-btn')) {
        ui.fcBlock = 'all';
        ui.fcCategory = 'all';
        ui.fcDifficulty = 'all';
        ui.fcOnlyDue = false;
        rebuildFlashcardQueue();
        render();
        return;
      }

      const startExBtn = target.closest('.start-fixed-exam-btn');
      if (startExBtn) {
        const exId = startExBtn.dataset.exam;
        const fmode = startExBtn.dataset.fmode || 'practica';
        startExamSession(ExamEngine.buildFixedExamSession(exId, ui.banks, fmode));
        return;
      }

      const startModeBtn = target.closest('.start-mode-btn');
      if (startModeBtn) {
        const mId = startModeBtn.dataset.mode;
        startExamSession(ExamEngine.buildSpecialModeSession(mId, ui.banks, ui.state, Adaptive));
        return;
      }

      if (target.closest('#back-to-exams-btn')) {
        clearExamTimer();
        ui.activeSession = null;
        ui.activeResult = null;
        render();
        return;
      }

      if (target.closest('#print-blank-a4-btn')) {
        document.body.classList.add('print-blank');
        window.print();
        setTimeout(() => document.body.classList.remove('print-blank'), 500);
        return;
      }

      if (target.closest('#print-current-a4-btn')) {
        document.body.classList.remove('print-blank');
        window.print();
        return;
      }

      if (target.closest('#submit-exam-btn') || target.closest('#submit-exam-bottom-btn')) {
        submitCurrentExam();
        return;
      }

      if (target.closest('#retake-exam-btn') && ui.activeSession) {
        const sess = ui.activeSession;
        if (sess.sourceType === 'fixed') {
          startExamSession(ExamEngine.buildFixedExamSession(sess.examId, ui.banks, sess.mode));
        } else {
          startExamSession(ExamEngine.buildSpecialModeSession(sess.examId, ui.banks, ui.state, Adaptive));
        }
        return;
      }
    });

    document.body.addEventListener('change', (e) => {
      const target = e.target;

      if (target.classList.contains('plan-check')) {
        const slotId = target.dataset.slot;
        ui.state = Storage.update(st => {
          st.planChecks[slotId] = target.checked;
          return st;
        });
        render();
        return;
      }

      if (target.id === 'theory-block-select') {
        ui.theoryFilterBlock = target.value;
        render();
        return;
      }

      if (target.classList.contains('topic-status-select')) {
        const tid = target.dataset.tid;
        ui.state = Storage.update(st => {
          st.topicStatus[tid] = target.value;
          return st;
        });
        render();
        return;
      }

      if (target.id === 'fc-block-filter') { ui.fcBlock = target.value; rebuildFlashcardQueue(); render(); return; }
      if (target.id === 'fc-cat-filter') { ui.fcCategory = target.value; rebuildFlashcardQueue(); render(); return; }
      if (target.id === 'fc-diff-filter') { ui.fcDifficulty = target.value; rebuildFlashcardQueue(); render(); return; }
      if (target.id === 'fc-only-due') { ui.fcOnlyDue = target.checked; rebuildFlashcardQueue(); render(); return; }

      if (target.id === 'switch-exam-mode' && ui.activeSession && !ui.activeResult) {
        ui.activeSession.mode = target.value;
        persistActiveExam();
        render();
        return;
      }

      if (target.classList.contains('obj-radio') && ui.activeSession && !ui.activeResult) {
        const qid = target.dataset.qid;
        const val = Number(target.value);
        ui.activeSession._objAns[qid] = val;
        persistActiveExam();

        if (ui.activeSession.mode === 'practica') {
          render();
        } else {
          const blk = target.closest('.question-block');
          if (blk) {
            blk.querySelectorAll('.option-item').forEach((lbl, idx) => {
              lbl.classList.toggle('selected', idx === val);
            });
          }
          const ansCnt = ui.activeSession.objectives.filter(q => typeof ui.activeSession._objAns[q.id] === 'number').length;
          const pill = document.getElementById('exam-answered-pill');
          if (pill) pill.textContent = `Objetivas: ${ansCnt}/${ui.activeSession.objectives.length}`;
        }
        return;
      }

      if (target.id === 'import-json-input' && target.files && target.files[0]) {
        const reader = new FileReader();
        reader.onload = () => {
          try {
            ui.state = Storage.importProgress(String(reader.result || ''));
            applyTheme(ui.state.theme);
            render();
            showToast('Progreso importado correctamente desde JSON.');
          } catch (err) {
            alert(`No se pudo importar el archivo: ${err.message}`);
          }
        };
        reader.readAsText(target.files[0]);
      }
    });

    document.body.addEventListener('input', (e) => {
      const target = e.target;
      if (target.id === 'theory-search-input') {
        const cursor = target.selectionStart || 0;
        ui.theorySearch = target.value;
        render();
        const fresh = document.getElementById('theory-search-input');
        if (fresh) {
          fresh.focus();
          fresh.setSelectionRange(cursor, cursor);
        }
        return;
      }

      if (target.classList.contains('written-textarea') && ui.activeSession && !ui.activeResult) {
        const wid = target.dataset.wid;
        ui.activeSession._wrtAns[wid] = target.value;
        persistActiveExam();
        const cntEl = document.querySelector(`.word-count[data-wid="${wid}"]`);
        if (cntEl) {
          const words = target.value.trim() ? target.value.trim().split(/\s+/).length : 0;
          cntEl.textContent = `Palabras escritas: ${words}`;
        }
      }
    });

    document.addEventListener('keydown', (e) => {
      if (ui.view !== 'flashcards') return;
      const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.code === 'Space') {
        e.preventDefault();
        ui.fcFlipped = !ui.fcFlipped;
        document.getElementById('fc-card-flip')?.classList.toggle('flipped', ui.fcFlipped);
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        const map = { '1': 'no_lo_se', '2': 'cuesta', '3': 'parcial', '4': 'domino' };
        const btn = document.querySelector(`.fc-rate-btn[data-rating="${map[e.key]}"]`);
        if (btn) btn.click();
      }
    });
  }

  async function init() {
    applyTheme(ui.state.theme);
    attachEvents();

    // Reloj de estudio acumulado
    setInterval(() => {
      ui.state.studySeconds = (ui.state.studySeconds || 0) + 1;
      const tText = document.getElementById('study-timer-text');
      if (tText) tText.textContent = formatDuration(ui.state.studySeconds);
      if (ui.state.studySeconds % 10 === 0) {
        Storage.save(ui.state);
      }
    }, 1000);

    try {
      const [theory, flashcards, questions, rubrics, exams] = await Promise.all([
        fetch('data/theory.json').then(r => r.json()),
        fetch('data/flashcards.json').then(r => r.json()),
        fetch('data/questions.json').then(r => r.json()),
        fetch('data/rubrics.json').then(r => r.json()),
        fetch('data/exams.json').then(r => r.json())
      ]);
      ui.banks = { theory, flashcards, questions, rubrics, exams };
      render();
    } catch (err) {
      const root = document.getElementById('app-root');
      if (root) {
        root.innerHTML = `<div class="card"><h2>Error al cargar datos del curso</h2><p>Si abriste <code>index.html</code> directamente como <code>file://</code>, tu navegador bloquea <code>fetch()</code> local. Ábrelo desde un servidor HTTP local o desde GitHub Pages.</p><pre>${esc(err.message)}</pre></div>`;
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
