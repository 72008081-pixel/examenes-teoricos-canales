/**
 * Motor de Corrección Inteligente Basado en Reglas para Preguntas de Desarrollo
 * Hidráulica de Canales Abiertos (ASUC00436)
 *
 * Alcance honesto: evaluación heurística determinista mediante normalización,
 * grupos de sinónimos técnicos, tolerancia ortográfica (Levenshtein),
 * segmentación por cláusulas contrastivas, detección de negaciones,
 * reglas de inversión conceptual (contrastRules) y errores críticos.
 * No sustituye la evaluación semántica de un docente ni de un modelo de lenguaje.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.HIDRO_Grading = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const DISCLAIMER_TEXT =
    'Evaluación automática basada en reglas locales (palabras clave, sinónimos, cláusulas contrastivas y detección de inversiones). No constituye comprensión semántica total; compara siempre tu respuesta con la Respuesta Modelo.';

  const NEGATION_TOKENS = new Set([
    'no', 'nunca', 'jamas', 'sin', 'ni', 'tampoco', 'carece', 'ausencia',
    'imposible', 'falso', 'incorrecto', 'nulo', 'ningun', 'ninguna', 'evita'
  ]);

  const CONTRAST_RESET_TOKENS = new Set([
    'pero', 'sino', 'aunque', 'mientras', 'contrario', 'cambio', 'diferencia', 'frente', 'versus', 'vs'
  ]);

  const STOPWORDS = new Set([
    'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'al', 'a', 'en',
    'y', 'o', 'u', 'e', 'que', 'se', 'su', 'sus', 'por', 'para', 'con', 'como', 'es', 'son',
    'era', 'fue', 'esta', 'este', 'esto', 'estos', 'estas', 'mas', 'muy', 'si', 'cuando',
    'donde', 'cual', 'cuales', 'entre', 'hacia', 'sobre', 'bajo', 'mediante', 'tambien', 'solo'
  ]);

  // Grupos bidireccionales de sinónimos y paráfrasis técnicas hidráulicas
  const SYNONYM_GROUPS = [
    ['superficie libre', 'pelo libre', 'lamina libre', 'espejo libre', 'superficie expuesta al aire', 'superficie abierta', 'abierta a la atmosfera', 'expuesta a la atmosfera', 'contacto con la atmosfera'],
    ['presion atmosferica', 'patm', 'p atm', 'p_atm', 'presion del aire', 'atmosfera'],
    ['tubo lleno', 'totalmente lleno', 'conducto lleno', 'a seccion llena', 'lleno a presion', 'conducto presurizado'],
    ['sin superficie libre', 'carece de superficie libre', 'no tiene superficie libre', 'no hay superficie libre'],
    ['diferencia de presion', 'gradiente piezometrico', 'gradiente hidraulico', 'presion interna', 'empuje de presion', 'sobrepresion'],
    ['tirante', 'calado', 'profundidad del agua', 'altura de agua', 'profundidad de flujo'],
    ['caudal', 'gasto', 'descarga', 'flujo volumetrico'],
    ['resalto hidraulico', 'salto hidraulico', 'brinco hidraulico'],
    ['perdida de carga', 'perdida de energia', 'disipacion de energia', 'perdida hidraulica'],
    ['minima perdida', 'baja perdida', 'poca perdida', 'despreciable perdida', 'menor perdida'],
    ['alta perdida', 'gran perdida', 'elevada perdida', 'mayor perdida'],
    ['subcritico', 'flujo tranquilo', 'regimen tranquilo', 'regimen fluvial', 'fr<1', 'fr < 1', 'menor que uno', 'menor a 1'],
    ['supercritico', 'flujo torrencial', 'regimen torrencial', 'flujo rapido', 'fr>1', 'fr > 1', 'mayor que uno', 'mayor a 1'],
    ['aguas arriba', 'corriente arriba', 'hacia atras', 'rio arriba'],
    ['aguas abajo', 'corriente abajo', 'hacia adelante', 'rio abajo'],
    ['remontan', 'viajan aguas arriba', 'retroceden', 'suben hacia atras'],
    ['arrastradas', 'barridas', 'llevadas aguas abajo'],
    ['autolimpiante', 'no acumula sedimentos', 'no retiene sedimentos', 'arrastra sedimentos', 'pasan sedimentos', 'deja pasar sedimentos', 'limpia sedimentos'],
    ['vacio parcial', 'presion negativa', 'presion manometrica negativa', 'subatmosferica', 'succion'],
    ['aplastamiento', 'colapso', 'aplastar', 'implosion'],
    ['succiona aire', 'entra aire', 'entrada de aire', 'aspira aire', 'ingreso de aire'],
    ['cavitacion', 'burbujas de vapor', 'ruptura de columna'],
    ['patrimonio de la nacion', 'bienes de dominio publico', 'dominio publico hidraulico', 'no hay propiedad privada', 'no es propiedad privada', 'sin dueno privado', 'no tiene dueno privado'],
    ['inalienable', 'no se vende', 'no puede venderse', 'no enajenable'],
    ['imprescriptible', 'no prescribe', 'no se pierde con el tiempo'],
    ['radio hidraulico', 'r=a/p', 'a/p'],
    ['profundidad hidraulica', 'tirante hidraulico', 'tirante medio', 'd=a/t', 'a/t'],
    ['permanente', 'estacionario', 'constante en el tiempo', 'no varia en el tiempo', 'no cambia con el tiempo', 'independiente del tiempo'],
    ['uniforme', 'constante en el espacio', 'no varia en el espacio', 'secciones iguales', 'fondo y pelo paralelos'],
    ['fgv', 'gradualmente variado'],
    ['frv', 'rapidamente variado'],
    ['pendiente suave', 'subcritica', 'yn>yc', 'yn > yc'],
    ['pendiente fuerte', 'supercritica', 'yn<yc', 'yn < yc'],
    ['energias especificas', 'energia especifica', 'misma energia especifica', 'igual e'],
    ['fuerza especifica', 'momentum', 'cantidad de movimiento', 'mismo momentum'],
    ['collarin', 'collarines', 'pantallas antifiltracion', 'pantalla cortafuga'],
    ['borde libre', 'resguardo'],
    ['maximas avenidas', 'avenida maxima', 'crecidas extremas', 'inundaciones'],
    ['no es para maximas avenidas', 'no esta pensado para avenidas', 'no para inundaciones', 'no debe contener avenidas', 'no se disena para avenidas'],
    ['no conserva energia', 'no se conserva la energia', 'energia no se conserva', 'pierde energia', 'disipa energia'],
    ['no es adimensional', 'no carece de unidades', 'tiene unidades', 'posee dimensiones'],
    ['meh', 'maxima eficiencia hidraulica', 'eficiencia hidraulica'],
    ['mi', 'minima infiltracion', 'infiltracion minima'],
    ['fuerza tractiva', 'esfuerzo cortante', 'tension tangencial', 'corte de fondo'],
    ['decantar', 'sedimentar', 'retener arenas', 'retiene arena'],
    ['dividir caudal', 'repartir caudal', 'reparte proporcionalmente', 'distribuye proporcionalmente', 'distribuye el caudal'],
    ['velocidad disminuye', 'disminuye la velocidad', 'disminuye la velocidad media', 'baja la velocidad', 'menor velocidad', 'reduce la velocidad', 'frena el agua'],
    ['tirante aumenta', 'aumenta el tirante', 'aumenta el tirante normal', 'sube el tirante', 'mayor tirante', 'eleva el tirante'],
    ['aliviadero', 'evacua excesos', 'descarga excedentes'],
    ['curvas m1', 'perfil m1', 'm1'],
    ['curvas m2', 'perfil m2', 'm2']
  ];

  // Mapa rápido frase normalizada -> grupo de equivalentes
  const PHRASE_EQUIV_MAP = new Map();

  function normalizeText(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/≥/g, '>=')
      .replace(/≤/g, '<=')
      .replace(/≠/g, '!=')
      .replace(/√/g, ' raiz ')
      .replace(/[·×*]/g, ' ')
      .replace(/[₁]/g, '1')
      .replace(/[₂]/g, '2')
      .replace(/[⁰]/g, '0')
      .replace(/[¹]/g, '1')
      .replace(/[³]/g, '3')
      .replace(/θ/g, 'theta')
      .replace(/τ/g, 'tau')
      .replace(/φ/g, 'phi')
      .replace(/α/g, 'alpha')
      .replace(/p_atm|p\s+atm/g, 'patm')
      .replace(/p_int|p\s+int/g, 'pint')
      .replace(/p_ext|p\s+ext/g, 'pext')
      .replace(/\bn\.?°|\bnro\.?\b/g, 'nro')
      .replace(/\bart\.?\b/g, 'articulo')
      .replace(/[^\w\s/<>=+\-.,;:\n()]/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .trim();
  }

  for (const grp of SYNONYM_GROUPS) {
    const normGrp = grp.map(normalizeText).filter(Boolean);
    for (const phrase of normGrp) {
      const existing = PHRASE_EQUIV_MAP.get(phrase) || [];
      for (const alt of normGrp) {
        if (!existing.includes(alt)) existing.push(alt);
      }
      PHRASE_EQUIV_MAP.set(phrase, existing);
    }
  }

  function tokenize(normStr) {
    if (!normStr) return [];
    const cleaned = normStr
      .replace(/(\d)\.(\d)/g, '$1__DOT__$2')
      .replace(/[.,;:()\n]/g, ' ')
      .replace(/__DOT__/g, '.');
    return cleaned.split(/\s+/).filter(Boolean);
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const al = a.length;
    const bl = b.length;
    if (al === 0) return bl;
    if (bl === 0) return al;
    const prev = new Array(bl + 1);
    const curr = new Array(bl + 1);
    for (let j = 0; j <= bl; j++) prev[j] = j;
    for (let i = 1; i <= al; i++) {
      curr[0] = i;
      for (let j = 1; j <= bl; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= bl; j++) prev[j] = curr[j];
    }
    return prev[bl];
  }

  /**
   * Decide si dos tokens individuales coinciden considerando tolerancia ortográfica
   * solo para palabras alfabéticas >= 5 caracteres (protege códigos como M1/M2, 0.010/0.014, Fr<1).
   */
  function tokenMatches(tok, target) {
    if (tok === target) return true;
    const isPureAlpha = /^[a-z]+$/.test(tok) && /^[a-z]+$/.test(target);
    if (!isPureAlpha) return false;
    if (target.length < 5 || tok.length < 4) return false;
    const dist = levenshtein(tok, target);
    if (target.length >= 8) return dist <= 2;
    return dist <= 1;
  }

  /**
   * Determina si un patrón normalizado ya contiene una negación intrínseca.
   */
  function patternHasIntrinsicNegation(normPat) {
    const toks = tokenize(normPat);
    return toks.some(t => NEGATION_TOKENS.has(t));
  }

  /**
   * Busca un patrón puntual en una secuencia de tokens y devuelve los índices donde inicia
   * junto con si fue negado por contexto precedente (cuando el patrón no es intrínsecamente negativo).
   */
  function findRawPatternOccurrences(clauseTokens, normClause, rawPat) {
    const np = normalizeText(rawPat);
    if (!np) return [];
    const results = [];
    const intrinsicNeg = patternHasIntrinsicNegation(np);

    // Coincidencia exacta por subcadena limpia para símbolos tipo a/p, fr<1, 0.010, s/m^(1/3)
    const patTokens = tokenize(np);
    if (patTokens.length === 0) return results;

    if (patTokens.length === 1) {
      const target = patTokens[0];
      for (let i = 0; i < clauseTokens.length; i++) {
        if (tokenMatches(clauseTokens[i], target) ||
            (target.includes('/') && clauseTokens[i].includes(target)) ||
            (/[<>]/.test(target) && normClause.includes(target))) {
          const neg = intrinsicNeg ? false : hasPrecedingNegation(clauseTokens, i);
          results.push({ startIdx: i, endIdx: i, negated: neg, intrinsicNeg });
          if (/[<>]/.test(target)) break;
        }
      }
      if (results.length === 0 && /[<>]/.test(np) && normClause.replace(/\s+/g, '').includes(np.replace(/\s+/g, ''))) {
        results.push({ startIdx: 0, endIdx: 0, negated: false, intrinsicNeg });
      }
      return results;
    }

    // Búsqueda secuencial en ventana flexible (permite artículos/preposiciones intercaladas hasta +2 tokens)
    for (let i = 0; i < clauseTokens.length; i++) {
      if (!tokenMatches(clauseTokens[i], patTokens[0])) continue;
      let ci = i + 1;
      let pi = 1;
      let matchedAll = true;
      let skips = 0;
      while (pi < patTokens.length) {
        let foundAt = -1;
        const limit = Math.min(clauseTokens.length, ci + 3);
        for (let k = ci; k < limit; k++) {
          if (tokenMatches(clauseTokens[k], patTokens[pi])) {
            foundAt = k;
            break;
          }
        }
        if (foundAt === -1) {
          matchedAll = false;
          break;
        }
        skips += (foundAt - ci);
        ci = foundAt + 1;
        pi++;
      }
      if (matchedAll && skips <= 3) {
        const neg = intrinsicNeg ? false : hasPrecedingNegation(clauseTokens, i);
        results.push({ startIdx: i, endIdx: ci - 1, negated: neg, intrinsicNeg });
      }
    }
    return results;
  }

  function isRealNegationAt(tokens, idx) {
    const tok = tokens[idx];
    if (!NEGATION_TOKENS.has(tok)) return false;
    if (tok === 'sin' && tokens[idx + 1] === 'embargo') return false;
    if (tok === 'no' && tokens[idx + 1] === 'solo') return false;
    return true;
  }

  function hasPrecedingNegation(tokens, matchStartIdx) {
    const startScan = Math.max(0, matchStartIdx - 4);
    for (let j = matchStartIdx - 1; j >= startScan; j--) {
      const tok = tokens[j];
      if (CONTRAST_RESET_TOKENS.has(tok)) break;
      if (tok === 'sin' && tokens[j + 1] === 'embargo') break;
      if (isRealNegationAt(tokens, j)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Busca un patrón y todos sus sinónimos conocidos dentro de una cláusula.
   */
  function matchPatternWithSynonyms(clauseTokens, normClause, rawPat) {
    const np = normalizeText(rawPat);
    const variants = [np];
    const eq = PHRASE_EQUIV_MAP.get(np);
    if (eq) {
      for (const alt of eq) {
        if (!variants.includes(alt)) variants.push(alt);
      }
    }
    let positiveHit = false;
    let negatedHit = false;
    for (const v of variants) {
      const occs = findRawPatternOccurrences(clauseTokens, normClause, v);
      for (const o of occs) {
        if (o.negated) negatedHit = true;
        else positiveHit = true;
      }
    }
    return { positiveHit, negatedHit };
  }

  /**
   * Segmenta la respuesta en cláusulas respetando signos y conectores de contraste
   * (sin romper decimales como 0.010 ni frases "sin embargo").
   */
  function splitClauses(normText) {
    if (!normText) return [];
    const protectedDots = normText.replace(/(\d)\.(\d)/g, '$1__DOT__$2');
    const primary = protectedDots
      .replace(/([.;:\n])+/g, ' |SPLIT| ')
      .replace(/\b(mientras que|en cambio|por el contrario|a diferencia de|por otro lado|sin embargo|versus|vs\.?|frente a|pero|mientras|sino que)\b/g, ' |SPLIT| $1 ')
      .replace(/,\s+(y\s+)?(?=(en\s+|el\s+|la\s+|los\s+|un\s+|una\s+|canal|conducto|tuberia|flujo|fgv|frv|subcritico|supercritico|permiso|autorizacion|limnimetro|limnigrafo|vertedero|parshall|alternos|conjugados|rectangular|trapezoidal|paso|m1|m2|usbr|meh|minima|rugosidad|seccion|saint))/g, ' |SPLIT| ')
      .replace(/\s+y\s+(?=(en\s+|el\s+|la\s+|los\s+|para\s+)?(conducto|tuberia|tubo|uniforme|frv|rapidamente|supercritico|limnigrafo|parshall|conjugados|trapezoidal|paso estandar|m2|usbr tipo ii|minima infiltracion|seccion compuesta|saint|no permanente|pext|vacio))/g, ' |SPLIT| ');

    const parts = primary
      .split('|SPLIT|')
      .map(s => s.replace(/__DOT__/g, '.').trim())
      .filter(Boolean);
    return parts.map(p => ({
      text: p,
      tokens: tokenize(p)
    }));
  }

  function findFirstAnchorPos(clause, anchors) {
    if (!anchors || anchors.length === 0) return -1;
    let bestPos = Infinity;
    for (const a of anchors) {
      const occs = findRawPatternOccurrences(clause.tokens, clause.text, normalizeText(a));
      for (const o of occs) {
        if (!o.negated && o.startIdx < bestPos) {
          bestPos = o.startIdx;
        }
      }
    }
    return bestPos === Infinity ? -1 : bestPos;
  }

  function evaluateEntityInClause(cl, entity, labelList, trackObj, anyPositiveNormSet) {
    for (const vp of (entity.valid || [])) {
      const m = matchPatternWithSynonyms(cl.tokens, cl.text, vp);
      if (m.positiveHit) {
        trackObj.validHits++;
        anyPositiveNormSet.add(normalizeText(vp));
      } else if (m.negatedHit && tokenize(normalizeText(vp)).length >= 2) {
        // Solo penalizar negación de rasgo válido de >=2 palabras si no es un sustantivo suelto
        // que ya aparece negado legítimamente ("no varia en el tiempo")
        const normVp = normalizeText(vp);
        const coveredByAnotherValid = (entity.valid || []).some(other => {
          const nOther = normalizeText(other);
          return nOther !== normVp && patternHasIntrinsicNegation(nOther) && nOther.includes(normVp);
        });
        if (!coveredByAnotherValid) {
          trackObj.forbiddenHits++;
          labelList.push(`Niega rasgo propio de ${entity.name}: "${vp}"`);
        }
      }
    }
    for (const fp of (entity.forbidden || [])) {
      const m = matchPatternWithSynonyms(cl.tokens, cl.text, fp);
      if (m.positiveHit) {
        trackObj.forbiddenHits++;
        labelList.push(`Atribuye a ${entity.name} un rasgo erróneo ("${fp}")`);
      }
    }
  }

  function evaluateContrast(clauses, contrastRules) {
    const result = {
      inversionDetected: false,
      contradictionDetected: false,
      errors: []
    };
    if (!contrastRules || !contrastRules.entityA || !contrastRules.entityB) {
      return result;
    }
    const { entityA, entityB } = contrastRules;

    const track = {
      A: { validHits: 0, forbiddenHits: 0, labelsBad: [], posSet: new Set() },
      B: { validHits: 0, forbiddenHits: 0, labelsBad: [], posSet: new Set() }
    };

    for (const cl of clauses) {
      const posA = findFirstAnchorPos(cl, entityA.anchors);
      const posB = findFirstAnchorPos(cl, entityB.anchors);
      const hasA = posA >= 0;
      const hasB = posB >= 0;

      if (hasA && !hasB) {
        evaluateEntityInClause(cl, entityA, track.A.labelsBad, track.A, track.A.posSet);
      } else if (hasB && !hasA) {
        evaluateEntityInClause(cl, entityB, track.B.labelsBad, track.B, track.B.posSet);
      } else if (hasA && hasB) {
        // Si ambas aparecen en la misma cláusula (p.ej. "En M1 ocurre abatimiento..."),
        // solo evaluar rasgos prohibidos contra el sujeto dominante (ancla que aparece primero)
        // siempre que no empiece por "a diferencia de"
        if (!/^(a diferencia|frente a)\b/.test(cl.text)) {
          if (posA < posB) {
            for (const fp of (entityA.forbidden || [])) {
              if (matchPatternWithSynonyms(cl.tokens, cl.text, fp).positiveHit) {
                track.A.forbiddenHits++;
                track.A.labelsBad.push(`Atribuye a ${entityA.name} un rasgo erróneo ("${fp}")`);
              }
            }
          } else {
            for (const fp of (entityB.forbidden || [])) {
              if (matchPatternWithSynonyms(cl.tokens, cl.text, fp).positiveHit) {
                track.B.forbiddenHits++;
                track.B.labelsBad.push(`Atribuye a ${entityB.name} un rasgo erróneo ("${fp}")`);
              }
            }
          }
        }
      }
    }

    if ((track.A.validHits > 0 && track.A.forbiddenHits > 0) ||
        (track.B.validHits > 0 && track.B.forbiddenHits > 0)) {
      result.contradictionDetected = true;
    }
    if (track.A.forbiddenHits > 0 || track.B.forbiddenHits > 0) {
      if (!result.contradictionDetected) {
        result.inversionDetected = true;
      }
      result.errors.push(...track.A.labelsBad, ...track.B.labelsBad);
    }

    return result;
  }

  /**
   * Evalúa un concepto individual (indispensable o complementario) en toda la respuesta.
   */
  function evaluateConcept(clauses, fullClause, concept) {
    const patterns = concept.patterns || [];
    let matchedPositive = false;
    let matchedNegated = false;

    for (const pat of patterns) {
      for (const cl of clauses) {
        const res = matchPatternWithSynonyms(cl.tokens, cl.text, pat);
        if (res.positiveHit) matchedPositive = true;
        if (res.negatedHit) matchedNegated = true;
      }
      if (!matchedPositive && !matchedNegated) {
        const resFull = matchPatternWithSynonyms(fullClause.tokens, fullClause.text, pat);
        if (resFull.positiveHit) matchedPositive = true;
        if (resFull.negatedHit) matchedNegated = true;
      }
    }

    return {
      id: concept.id,
      label: concept.label,
      weight: concept.weight || 1,
      matched: matchedPositive,
      contradictedByNegation: !matchedPositive && matchedNegated
    };
  }

  /**
   * Segmenta a nivel de oración (sin cortar conectores internos "y" como "permanente y uniforme")
   * para evaluar errores críticos compuestos.
   */
  function splitSentences(normText) {
    if (!normText) return [];
    const protectedDots = normText.replace(/(\d)\.(\d)/g, '$1__DOT__$2');
    const primary = protectedDots
      .replace(/([.;:\n])+/g, ' |SPLIT| ')
      .replace(/\b(en cambio|por el contrario|sin embargo|pero)\b/g, ' |SPLIT| $1 ');
    return primary
      .split('|SPLIT|')
      .map(s => s.replace(/__DOT__/g, '.').trim())
      .filter(Boolean)
      .map(p => ({ text: p, tokens: tokenize(p) }));
  }

  /**
   * Detecta afirmaciones erróneas críticas preservando orden secuencial dentro de la oración
   * para evitar falsos positivos en respuestas correctas que contrastan conceptos opuestos.
   */
  function checkCriticalErrors(sentences, criticalErrors) {
    const hits = [];
    if (!Array.isArray(criticalErrors) || criticalErrors.length === 0) return hits;

    for (const err of criticalErrors) {
      const normErr = normalizeText(err);
      const allErrToks = tokenize(normErr);
      const errContent = allErrToks.filter(t => !STOPWORDS.has(t));
      if (errContent.length === 0) continue;

      const errIntrinsicNeg = allErrToks.some(t => NEGATION_TOKENS.has(t));

      for (const cl of sentences) {
        // 1) Coincidencia secuencial de la frase de error exacta/sinónimos
        const directOccs = findRawPatternOccurrences(cl.tokens, cl.text, normErr);
        const directValid = directOccs.some(o => errIntrinsicNeg ? true : !o.negated);
        if (directValid) {
          hits.push(err);
          break;
        }

        // 2) Coincidencia secuencial estricta de términos clave en la misma oración
        if (errContent.length >= 3) {
          let searchFrom = 0;
          let firstMatch = -1;
          let lastMatch = -1;
          let orderedHits = 0;
          for (const et of errContent) {
            for (let k = searchFrom; k < cl.tokens.length; k++) {
              if (firstMatch !== -1 && (k - lastMatch) > 4) break;
              if (tokenMatches(cl.tokens[k], et)) {
                if (firstMatch === -1) firstMatch = k;
                lastMatch = k;
                searchFrom = k + 1;
                orderedHits++;
                break;
              }
            }
          }
          if (orderedHits === errContent.length && firstMatch !== -1) {
            // Contar negaciones reales en el tramo afectado (+2 tokens previos)
            const spanStart = Math.max(0, firstMatch - 2);
            let realNegsInSpan = 0;
            for (let j = spanStart; j <= lastMatch; j++) {
              if (isRealNegationAt(cl.tokens, j)) realNegsInSpan++;
            }
            const negMatches = errIntrinsicNeg ? (realNegsInSpan > 0) : (realNegsInSpan === 0);
            if (negMatches) {
              hits.push(err);
              break;
            }
          }
        }
      }
    }
    return [...new Set(hits)];
  }

  /**
   * Verifica negaciones obligatorias (ej. "el agua no es propiedad privada", "no conserva energía").
   */
  function checkRequiredNegations(clauses, fullClause, requiredNegations) {
    if (!Array.isArray(requiredNegations) || requiredNegations.length === 0) {
      return { satisfied: true, missing: false };
    }
    for (const req of requiredNegations) {
      for (const cl of clauses) {
        if (matchPatternWithSynonyms(cl.tokens, cl.text, req).positiveHit) {
          return { satisfied: true, missing: false };
        }
      }
      if (matchPatternWithSynonyms(fullClause.tokens, fullClause.text, req).positiveHit) {
        return { satisfied: true, missing: false };
      }
    }
    return { satisfied: false, missing: true };
  }

  /**
   * Detecta auto-contradicción interna dentro de la respuesta (ej. afirmar y negar
   * un mismo concepto esencial o afirmar un concepto positivo más un error crítico).
   */
  function detectInternalContradiction(conceptResults, criticalHits, contrastRes) {
    if (contrastRes.contradictionDetected) return true;
    const anyPosAndNeg = conceptResults.some(c => c.matched && c.contradictedByNegation);
    if (anyPosAndNeg) return true;
    // Si tiene >= 2 conceptos válidos Y además cayó en un error crítico directo
    const validCount = conceptResults.filter(c => c.matched).length;
    if (validCount >= 2 && criticalHits.length > 0) return true;
    return false;
  }

  function roundStep(val, step) {
    return Math.round(val / step) * step;
  }

  /**
   * Califica la respuesta escrita de un estudiante contra la rúbrica oficial.
   * @param {string|object} questionOrId
   * @param {string} userText
   * @param {object} rubric
   */
  function gradeWrittenAnswer(questionOrId, userText, rubric) {
    const qId = typeof questionOrId === 'string' ? questionOrId : (questionOrId && questionOrId.id) || rubric?.questionId || 'DEV';
    if (!rubric) {
      throw new Error(`Rúbrica no encontrada para ${qId}`);
    }
    const maxPoints = Number(rubric.points) || 3;
    const norm = normalizeText(userText || '');

    if (!norm || norm.length < 12 || tokenize(norm).length < 3) {
      return {
        questionId: qId,
        maxPoints,
        score: 0,
        percentage: 0,
        status: 'incorrecta',
        identifiedConcepts: [],
        missingConcepts: (rubric.essentialConcepts || []).map(c => c.label),
        errorsFound: ['Respuesta vacía o demasiado breve para demostrar comprensión técnica.'],
        inversionDetected: false,
        contradictionDetected: false,
        needsManualReview: false,
        explanation: 'No se detectaron conceptos técnicos suficientes en tu respuesta.',
        modelAnswer: rubric.modelAnswer || '',
        recommendation: rubric.recommendation || '',
        disclaimer: DISCLAIMER_TEXT
      };
    }

    const fullClause = { text: norm, tokens: tokenize(norm) };
    const clauses = splitClauses(norm);
    const sentences = splitSentences(norm);

    const essentialResults = (rubric.essentialConcepts || []).map(c => evaluateConcept(clauses, fullClause, c));
    const complementaryResults = (rubric.complementaryConcepts || []).map(c => evaluateConcept(clauses, fullClause, c));

    const totalEssentialWeight = essentialResults.reduce((acc, c) => acc + c.weight, 0) || 1;
    let earnedWeight = essentialResults.reduce((acc, c) => acc + (c.matched ? c.weight : 0), 0);

    // Bonus moderado de conceptos complementarios (solo si ya logró algo esencial)
    let bonusWeight = 0;
    if (earnedWeight > 0) {
      bonusWeight = complementaryResults.reduce((acc, c) => acc + (c.matched ? c.weight * 0.5 : 0), 0);
    }

    const contrastRes = evaluateContrast(clauses, rubric.contrastRules);
    const criticalHits = checkCriticalErrors(sentences, rubric.criticalErrors);
    const negCheck = checkRequiredNegations(clauses, fullClause, rubric.requiredNegations);

    // Verificar si la negación obligatoria fue contradicha por afirmación contraria
    let negationViolation = false;
    if (negCheck.missing && Array.isArray(rubric.requiredNegations) && rubric.requiredNegations.length > 0) {
      // Si el concepto que exigía negación se expresó como afirmación (ej. "es propiedad privada", "es adimensional", "conserva energia")
      for (const req of rubric.requiredNegations) {
        const cleanPos = normalizeText(req).replace(/^\s*(no\s+hay|no\s+es|no\s+tiene|no\s+se|no)\s+/, '');
        if (cleanPos && cleanPos.length >= 6) {
          for (const cl of clauses) {
            if (matchPatternWithSynonyms(cl.tokens, cl.text, cleanPos).positiveHit) {
              negationViolation = true;
              break;
            }
          }
        }
      }
    }

    const contradictionDetected = detectInternalContradiction(essentialResults, criticalHits, contrastRes) ||
      (essentialResults.some(c => c.matched) && negationViolation);
    const inversionDetected = contrastRes.inversionDetected;

    const errorsFound = [];
    for (const e of contrastRes.errors) errorsFound.push(e);
    for (const cErr of criticalHits) errorsFound.push(`Error conceptual crítico detectado: "${cErr}".`);
    if (negationViolation) errorsFound.push('Contradice una restricción normativa o física fundamental (negación obligatoria incumplida).');

    let ratio = Math.min(1, (earnedWeight + bonusWeight) / totalEssentialWeight);

    // Penalizaciones severas por inversión conceptual, contradicción o errores críticos
    if (inversionDetected) {
      ratio = Math.min(ratio * 0.25, 0.15);
    }
    if (contradictionDetected) {
      ratio = Math.min(ratio * 0.45, 0.35);
    }
    if (criticalHits.length > 0 && !inversionDetected) {
      ratio = Math.min(Math.max(0, ratio - 0.35 * criticalHits.length), 0.35);
    }
    if (negationViolation) {
      ratio = Math.min(ratio * 0.4, 0.30);
    }

    // Penalización por negación explícita de concepto esencial
    const explicitlyNegatedEss = essentialResults.filter(c => c.contradictedByNegation).length;
    if (explicitlyNegatedEss > 0) {
      ratio = Math.max(0, ratio - 0.25 * explicitlyNegatedEss);
    }

    let score = roundStep(ratio * maxPoints, 0.25);
    score = Math.max(0, Math.min(maxPoints, score));
    if (ratio > 0 && ratio < 0.10) score = 0;

    const percentage = Math.round((score / maxPoints) * 100);
    const identifiedConcepts = [
      ...essentialResults.filter(c => c.matched).map(c => c.label),
      ...complementaryResults.filter(c => c.matched).map(c => `(+) ${c.label}`)
    ];
    const missingConcepts = essentialResults.filter(c => !c.matched).map(c => c.label);

    let status = 'incorrecta';
    if (inversionDetected || contradictionDetected || criticalHits.length > 0 || negationViolation) {
      status = percentage >= 25 && !inversionDetected ? 'parcial' : 'incorrecta';
      if (percentage === 0 || inversionDetected) status = 'incorrecta';
    } else if (percentage >= 80 && missingConcepts.length <= 1) {
      status = 'correcta';
    } else if (percentage >= 45) {
      status = 'parcial';
    } else if (percentage > 0) {
      status = 'incompleta';
    } else {
      status = 'incorrecta';
    }

    // Bandera transparente de revisión manual si escribió bastante texto técnico pero no coincidieron patrones
    const needsManualReview =
      norm.length >= 110 &&
      identifiedConcepts.length === 0 &&
      !inversionDetected &&
      !contradictionDetected &&
      criticalHits.length === 0;

    if (needsManualReview) {
      status = 'revision_manual';
    }

    const explanationParts = [];
    if (status === 'correcta') {
      explanationParts.push(`Excelente desarrollo: cubriste ${identifiedConcepts.length} conceptos clave de la rúbrica.`);
    } else if (inversionDetected) {
      explanationParts.push('Se detectó una inversión conceptual entre las entidades comparadas: el puntaje fue fuertemente penalizado.');
    } else if (contradictionDetected) {
      explanationParts.push('Se detectó una contradicción interna o relleno de términos incompatibles en tu explicación.');
    } else if (needsManualReview) {
      explanationParts.push('Escribiste una respuesta extensa con redacción no prevista en los patrones locales. Compárala manualmente con la Respuesta Modelo.');
    } else if (identifiedConcepts.length > 0) {
      explanationParts.push(`Respuesta ${status}: incluiste ${identifiedConcepts.length} punto(s) válido(s), pero faltaron elementos clave.`);
    } else {
      explanationParts.push('No se reconocieron los fundamentos técnicos esenciales esperados para esta pregunta.');
    }

    return {
      questionId: qId,
      maxPoints,
      score,
      percentage,
      status,
      identifiedConcepts,
      missingConcepts,
      errorsFound: [...new Set(errorsFound)],
      inversionDetected,
      contradictionDetected,
      needsManualReview,
      explanation: explanationParts.join(' '),
      modelAnswer: rubric.modelAnswer || '',
      recommendation: rubric.recommendation || '',
      disclaimer: DISCLAIMER_TEXT
    };
  }

  return {
    DISCLAIMER_TEXT,
    normalizeText,
    tokenize,
    levenshtein,
    splitClauses,
    evaluateContrast,
    evaluateConcept,
    gradeWrittenAnswer
  };
});
