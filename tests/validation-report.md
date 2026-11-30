# Informe Integral de Validación en 6 Fases — Sistema HIDROEXAM (`ASUC00436`)

**Proyecto:** Exámenes Teóricos, Compendio y Entrenador Adaptativo — *Hidráulica de Canales Abiertos (ASUC00436)*  
**Repositorio público:** `https://github.com/72008081-pixel/examenes-teoricos-canales`  
**Aplicación en vivo (GitHub Pages):** `https://72008081-pixel.github.io/examenes-teoricos-canales/`  
**Ciclo aplicado:** Analizar → Planificar → Desarrollar → Probar → Identificar Errores → Corregir → Reprobar → Validar  

---

## Resumen Ejecutivo de Resultados

| Fase / Testeo | Alcance Verificado | Resultado Inicial | Hallazgos / Correcciones Aplicadas | Resultado Final Verificado |
|---|---|---|---|---|
| **Testeo 1 — Rigor Académico y Normativo** | Auditoría de 48 fotos de cuaderno/práctica, prototipo HTML, sílabo, manuales ANA/MTC y Ley N.° 29338; compilación PDF 6 hojas | 4 solapamientos visuales en TikZ/tablas (`p1, p3, p5, p6`) | Reacomodo de nodos TikZ, etiquetas con fondo, ajuste de ancho en `tabularx` y verificación PNG página por página | **PASS** · **6 páginas A4** (`595.28 × 841.89 pt`), `Overfull \hbox = 0`, `Overfull \vbox = 0`, Ley 29338 verificada (**Art. 35**) |
| **Testeo 2 — Integridad de Bancos y Cobertura** | `tests/content-validation.js` sobre `theory.json`, `flashcards.json`, `questions.json`, `rubrics.json`, `exams.json` | Desequilibrio `A/B/C/D = 38/51/11/0` (cero claves D) | Permutación determinista con semilla fija protegiendo opciones posicionales + aserción `20 <= clave <= 30` | **PASS** · 12 bloques, 24 temas (`T01–T23` confirmados + `T24` sílabo), 160 flashcards, 100 obj (`25/25/25/25`), 30 des, 10 exámenes, **0 errores** |
| **Testeo 3 — Corrección de Respuestas Abiertas** | `tests/grading-tests.js`: **30 rúbricas × 8 variantes = 240 casos deterministas** | `199/240` (`83%`), 41 fallos detectados | 5 correcciones en `grading-engine.js` (detalladas abajo); subida a `237/240` y luego `240/240` | **PASS** · **240/240 (100%)**; inversiones, contradicciones y relleno sancionados |
| **Testeo 4 — Funcionalidad Modular + E2E Local** | `tests/functional-tests.js` (8 suites) + Chromium Headless (`153.0.8010.12`) en `http://localhost:8765/` | Salto de línea en `.btn-sm` y retardo visual en transición de botones en modo oscuro | `white-space: nowrap; flex-shrink: 0;` y eliminación de lag de fondo en `.btn` (`css/styles.css`) | **PASS** · **8/8** suites Node + E2E completo (`20.0/20` en EX-01, persistencia `reload()`, móvil `375/375px` sin desborde) |
| **Testeo 5 — Privacidad y Repositorio Público** | Auditoría de archivos antes de `git init` y publicación con `gh repo create` | — | Verificado cero `.jpg/.jpeg/.png`, cero `.tex/.aux/.log`, cero credenciales; solo 27 archivos públicos | **PASS** · Repo público `643cf36` creado y Pages activado con HTTPS forzado |
| **Testeo 6 — Verificación Real en Vivo (GitHub Pages)** | Chromium Headless contra `https://72008081-pixel.github.io/examenes-teoricos-canales/` | — | Validación completa en producción: HTML/CSS/JS/JSON `200 OK`, simulación EX-01 completa, recarga y descarga de PDF | **PASS** · EX-01 `20.0/20`, PDF `200 OK` (`425 238 bytes`), móvil `375/375px`, **0 errores JS/consola/red** |

---

## Detalle Técnico de Errores Detectados y Corregidos

### 1. Compendio PDF (`COMPENDIO_TEORICO_FINAL_6_HOJAS.tex` / `.pdf`)
- **Detectado en inspección visual (`comp6_p1.png`–`p6.png`):** Título superior TikZ en Pág. 1 cercano al borde, etiqueta de sección en Pág. 3 con ligero roce, tabla en Pág. 5 con desbordamiento horizontal menor e interlineado apretado en Pág. 6.
- **Corrección:** Ajuste de coordenadas TikZ, ajuste de anchos en columnas `tabularx` y espaciado vertical; recompilación doble con `pdflatex` hasta obtener `Overfull \hbox: 0`, `Overfull \vbox: 0` y exactamente **6 páginas A4**.

### 2. Distribución de Claves Objetivas (`data/questions.json`)
- **Detectado en Testeo 2:** La distribución inicial tenía sesgo `A/B/C/D = 38/51/11/0` (ninguna respuesta correcta en alternativa D).
- **Corrección:** Implementación de balanceo determinista en `gen_questions_part2.py` y nueva regla de bloqueo en `tests/content-validation.js`, logrando **`25 / 25 / 25 / 25`** exactos entre las 100 preguntas objetivas y regenerando `SOLUCIONARIO_MAESTRO_10_EXAMENES.md`.

### 3. Motor de Corrección de Preguntas Abiertas (`js/grading-engine.js`)
Al ejecutar los **240 casos** iniciales de `tests/grading-tests.js`, se identificaron **5 defectos reales** que pasaron de `199/240 (83%)` → `237/240 (99%)` → **`240/240 (100%)`**:
1. **Falsa negación en `"sin embargo"` (`DEV-05, 06, 11, 15, 19, 22`):** La palabra `"sin"` dentro del conector `"sin embargo"` activaba la ventana de negación sobre errores críticos posteriores. *Solución:* `isRealNegationAt()` excluye `"sin"` seguido de `"embargo"`.
2. **Reemplazo sin límite de palabra en `art.` (`DEV-29`):** La expresión `art\.?` convertía `"partidor"` en `"particuloidor"`. *Solución:* delimitación estricta `/\bart\.?\b/g`.
3. **Ruptura de coeficientes decimales (`DEV-22`):** `splitClauses` y `tokenize` partían `"0.010"` y `"0.014"` en fragmentos `"0"` y `"010"`. *Solución:* protección temporal de puntos rodeados por dígitos (`\d\.\d`).
4. **Falsos positivos por contraste léxico (`DEV-08, 09, 23, 30`):** Respuestas modelo correctas que contrastaban una entidad mencionando un rasgo negado o de comparación (p. ej. *"en subcrítico las ondas remontan aguas arriba"* o *"USBR Tipo II elimina los dados"*) disparaban penalización por aparición de vocabulario de la entidad B. *Solución:* evaluación estricta sobre `entity.forbidden` y sujeto dominante por posición cuando ambas entidades comparten oración (excluyendo incisos `"a diferencia de..."`).
5. **Orden secuencial en errores críticos compuestos (`DEV-07, 14, 17, 30`) y sinónimos direccionales (`DEV-10`):** Coincidencia desordenada disparaba errores sobre respuestas correctas (`DEV-14`, `DEV-17`), mientras que el corte en `"y uniforme"` rompía errores compuestos. *Solución:* `splitSentences()` + verificación secuencial ordenada para `checkCriticalErrors()` y ampliación de sinónimos hidráulicos (`"disminuye la velocidad"`, `"aumenta el tirante"`).

### 4. Interfaz Web y Modo Oscuro (`css/styles.css`)
- **Detectado en inspección visual de captura E2E:** En botones pequeños (`.btn-sm`) como `"0% · Repasar"` ocurría salto a dos líneas en tarjetas estrechas y un breve desfase visual durante la transición de fondo al cambiar de tema.
- **Corrección:** Se añadió `white-space: nowrap;` en `.btn-sm`, `flex-shrink: 0;` en `.btn` y eliminación del retardo de transición de color de fondo al alternar tema.

---

## Alcance Real y Limitaciones Transparentes

1. **Persistencia local (`LocalStorage`):** El estado del estudiante (`hidroexam-canales-v1`), historial vigesimal, SRS y avance del plan de 9 horas se almacenan localmente en el navegador del dispositivo actual. No existe base de datos en la nube ni sincronización automática entre PC y móvil; para trasladar el progreso se dispone de los botones **Exportar Respaldo JSON** e **Importar JSON**.
2. **Alcance del evaluador de desarrollo abierto:** El motor (`js/grading-engine.js`) aplica análisis heurístico determinista por reglas (normalización, sinónimos técnicos, Levenshtein, negación contextual, cláusulas contrastivas y rúbricas), **no comprensión semántica generativa de un docente o LLM**. Redacciones muy inusuales reciben la bandera `revision_manual` y siempre se muestra la **Respuesta Modelo** oficial para autoevaluación crítica.
3. **Dependencias externas opcionales:** Las tipografías (`Inter`/`JetBrains Mono`) y el renderizado `KaTeX` se cargan vía CDN; si se utiliza en modo completamente offline sobre un servidor local, la plataforma degrada de forma segura mostrando fórmulas legibles y fuentes del sistema sin fallos de ejecución.
