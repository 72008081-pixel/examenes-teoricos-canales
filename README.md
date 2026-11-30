# HIDROEXAM — Exámenes Teóricos de Hidráulica de Canales Abiertos (`ASUC00436`)

Plataforma web académica e interactiva diseñada para la preparación intensiva del **Examen Final Teórico** de *Hidráulica de Canales Abiertos (ASUC00436 — Ingeniería Civil)*.

- **Sitio en vivo (GitHub Pages):** `https://72008081-pixel.github.io/examenes-teoricos-canales/`
- **Compendio Teórico en PDF (6 hojas A4):** [`documents/COMPENDIO_TEORICO_FINAL_6_HOJAS.pdf`](documents/COMPENDIO_TEORICO_FINAL_6_HOJAS.pdf)
- **Solucionario Maestro:** [`documents/SOLUCIONARIO_MAESTRO_10_EXAMENES.md`](documents/SOLUCIONARIO_MAESTRO_10_EXAMENES.md)
- **Plan de Estudio 9 Horas (07:00–16:00):** [`documents/PLAN_ESTUDIO_9_HORAS.md`](documents/PLAN_ESTUDIO_9_HORAS.md)

## Características Principales

1. **10 Simulacros Reales en Hoja A4 (`EX-01` a `EX-10`):** cada examen replica el formato del docente (**10 preguntas objetivas × 1 pt + 3 preguntas abiertas de desarrollo [3, 3 y 4 pts] = 20 pts vigesimales**), con impresión limpia en A4 en blanco o corregida.
2. **Motor de Corrección Heurística para Respuestas Abiertas:** normalización española, tolerancia ortográfica (`Levenshtein`), sinónimos hidráulicos, segmentación por cláusulas contrastivas, detección de negaciones, inversión conceptual y errores críticos. *Nota transparente: es un evaluador determinista por reglas locales (no un modelo de lenguaje externo); revisa siempre tus respuestas frente a la Respuesta Modelo.*
3. **160 Flashcards con SRS Intradía:** intervalos calibrados para jornada de 9 horas (`1 min`, `10 min`, `35 min`, `120 min`) + atajos de teclado (`Espacio`, `1–4`).
4. **24 Temas en 12 Bloques + 7 Modos Inteligentes:** diferencia explícitamente los temas **confirmados en clase/cuaderno/manuales (`T01–T23`)** del **complemento oficial del sílabo (`T24`: Saint-Venant)**.
5. **Persistencia Local + Portabilidad JSON:** autoguardado automático en `LocalStorage` (`hidroexam-canales-v1`), temporizador de sesión/examen, tema claro/oscuro, exportación e importación JSON. *(No sincroniza en la nube).*

## Estructura del Proyecto

```text
examenes-teoricos-canales/
├── index.html
├── .nojekyll
├── css/            # styles.css, responsive.css, print.css
├── js/             # grading-engine.js, storage.js, flashcards.js, adaptive-learning.js, exam-engine.js, analytics.js, app.js
├── data/           # theory.json, flashcards.json, questions.json, rubrics.json, exams.json
├── documents/      # Compendio PDF 6 hojas, Plan 9h, Solucionario Maestro
├── assets/icons/   # favicon.svg
└── tests/          # content-validation.js, grading-tests.js, functional-tests.js, reportes
```

## Validación y Pruebas Locales

Ejecutar con Node.js desde la raíz del repositorio:

```bash
node tests/content-validation.js   # Testeos 1 y 2: cobertura, Ley 29338 (Art. 35), distribución A/B/C/D
node tests/grading-tests.js        # Testeo 3: 240 casos deterministas (30 rúbricas × 8 variantes)
node tests/functional-tests.js     # Testeo 4: módulos Storage, Flashcards, Adaptive, ExamEngine y Analytics
```
