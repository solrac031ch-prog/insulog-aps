"use strict";

(() => {
  const runtime = window.InsulogRuntime;
  const clinicalEngine = window.InsulogClinicalEngine;
  const app = window.InsulogApp;

  if (!runtime) throw new Error("InsulogRuntime debe cargarse antes de aps-safety-2026.js");
  if (!clinicalEngine) throw new Error("InsulogClinicalEngine debe cargarse antes de aps-safety-2026.js");
  if (!app) throw new Error("InsulogApp debe cargarse antes de aps-safety-2026.js");

  const { go } = runtime.navigation;
  const state = runtime.state;
  const actions = runtime.actions;
  const renderNotaClinica = app.notes.render;

  const NOTA_EFICACIA = "* pp = puntos porcentuales. Descensos orientativos de HbA1c observados en estudios poblacionales; varían con HbA1c basal, dosis, adherencia, función renal y tratamiento previo. No sumar cifras de forma mecánica ni usarlas para calcular la dosis de NPH.";

  const MEDICAMENTOS_APS = [
    {
      value: "metformina850",
      label: "Metformina 850 mg",
      availability: "aps",
      groups: ["metformina-simple"],
      efficacy: "HbA1c: metformina suele ↓≈1 pp* con dosis terapéuticas; el efecto depende de la dosis total diaria.",
      doses: ["850 mg/día", "1.700 mg/día", "2.550 mg/día (máx.)"],
      safety: "Contraindicada con eGFR <30 mL/min/1,73 m². No iniciar si eGFR <45; si ya está en uso, reevaluar/reducir dosis cuando eGFR cae <45. Vigilar RAM gastrointestinales y déficit de vitamina B12."
    },
    {
      value: "metforminaXR1000",
      label: "Metformina XR 1.000 mg",
      availability: "aps",
      groups: ["metformina-simple"],
      efficacy: "HbA1c: ↓≈0,7 pp* con 1.000 mg/día; la formulación XR mantiene eficacia glucémica comparable.",
      doses: ["1.000 mg/día", "2.000 mg/día (máx.)"],
      safety: "Útil cuando existe intolerancia gastrointestinal a formulación convencional. Contraindicada con eGFR <30; no iniciar si eGFR <45. Vigilar RAM gastrointestinales y vitamina B12."
    },
    {
      value: "dapagliflozina10",
      label: "Dapagliflozina",
      availability: "aps",
      groups: ["sglt2"],
      efficacy: "HbA1c: ↓≈0,7 pp*; referencia comparativa ≈0,73 pp.",
      doses: ["10 mg/día"],
      safety: "Evitar en enfermedad grave, cetonemia/cetonuria, ayuno prolongado y período perioperatorio; suspender 3–4 días antes de cirugía programada. Riesgo de DKA/euglucémica, infecciones genitourinarias y depleción de volumen. El efecto glucémico disminuye con deterioro de función renal."
    },
    {
      value: "vildagliptina50",
      label: "Vildagliptina 50 mg",
      availability: "aps",
      groups: ["vildagliptina"],
      efficacy: "HbA1c: ↓≈0,5–0,8 pp* para la clase DPP-4; depende del esquema total y la frecuencia utilizada.",
      doses: ["50 mg cada 24 h", "50 mg cada 12 h"],
      safety: "Evitar con hepatopatía o ALT/AST >3× LSN y controlar función hepática. En insuficiencia renal moderada-grave suele requerirse reducción de dosis. No usar en DM1 ni para tratar DKA. Suspender si se sospecha pancreatitis."
    },
    {
      value: "metformina500",
      label: "Metformina 500 mg",
      availability: "particular",
      groups: ["metformina-simple"],
      efficacy: "HbA1c: metformina suele ↓≈1 pp* con dosis terapéuticas; el efecto depende de la dosis total diaria.",
      doses: ["500 mg/día", "1.000 mg/día", "1.500 mg/día", "2.000 mg/día", "2.500 mg/día"],
      safety: "Contraindicada con eGFR <30 mL/min/1,73 m². No iniciar si eGFR <45; si ya está en uso, reevaluar/reducir dosis cuando eGFR cae <45. Vigilar RAM gastrointestinales y déficit de vitamina B12."
    },
    {
      value: "metformina750",
      label: "Metformina 750 mg",
      availability: "particular",
      groups: ["metformina-simple"],
      efficacy: "HbA1c: metformina suele ↓≈1 pp* con dosis terapéuticas; el efecto depende de la dosis total diaria.",
      doses: ["750 mg/día", "1.500 mg/día", "2.250 mg/día"],
      safety: "Contraindicada con eGFR <30 mL/min/1,73 m². No iniciar si eGFR <45; si ya está en uso, reevaluar/reducir dosis cuando eGFR cae <45. Vigilar RAM gastrointestinales y déficit de vitamina B12."
    },
    {
      value: "empagliflozina",
      label: "Empagliflozina",
      availability: "particular",
      groups: ["sglt2"],
      efficacy: "HbA1c: ↓≈0,7–0,8 pp*; referencia comparativa con 25 mg ≈0,77 pp. El efecto depende de la dosis y la función renal.",
      doses: ["10 mg/día", "12,5 mg/día", "25 mg/día"],
      safety: "Evitar en enfermedad grave, cetonemia/cetonuria, ayuno prolongado y período perioperatorio; suspender 3–4 días antes de cirugía programada. Riesgo de DKA/euglucémica, infecciones genitourinarias y depleción de volumen. El efecto glucémico disminuye con deterioro de función renal."
    },
    {
      value: "empaMet12_5_1000",
      label: "Empagliflozina/metformina",
      availability: "particular",
      groups: ["sglt2"],
      efficacy: "HbA1c: efecto combinado variable y generalmente mayor que cada componente aislado; no es correcto sumar sus cifras de forma automática.",
      doses: ["12,5/850 mg/día", "12,5/1.000 mg/día"],
      safety: "Aplican precauciones de ambos componentes: por metformina considerar función renal, tolerancia gastrointestinal y vitamina B12; por iSGLT2 considerar DKA/euglucémica, infecciones genitourinarias, depleción de volumen y suspensión 3–4 días antes de cirugía o durante ayuno/enfermedad grave."
    },
    {
      value: "vildaMet",
      label: "Vildagliptina/metformina",
      availability: "particular",
      groups: ["vildagliptina"],
      efficacy: "HbA1c: efecto combinado variable y habitualmente mayor que cada componente aislado; depende de HbA1c basal y dosis utilizada.",
      doses: ["50/500 mg", "50/850 mg", "50/1.000 mg"],
      safety: "Aplican precauciones de ambos componentes: revisar función renal y tolerancia a metformina; evitar vildagliptina con hepatopatía o ALT/AST >3× LSN, controlar función hepática y suspender si se sospecha pancreatitis."
    }
  ];

  const safetyState = {
    clasificacionHipo: "",
    revisionHipo: null,
    nivel3SinMedicion: false
  };

  function buscarMedicamento(input) {
    if (!input) return null;
    const key = input.dataset.medKey;
    return MEDICAMENTOS_APS.find((med) => med.value === key) || null;
  }

  function obtenerSeleccionados(scope) {
    return Array.from(document.querySelectorAll(`input[data-aps-med="${scope}"]:checked`))
      .map((input) => input.dataset.label)
      .filter(Boolean);
  }

  function tratamientoTexto(scope) {
    const seleccionados = obtenerSeleccionados(scope);
    return seleccionados.length ? seleccionados.join("; ") : "No registrado";
  }

  function opcionesDosisHTML(med) {
    return med.doses
      .map((dose, index) => `<option value="${dose}"${index === 0 ? " selected" : ""}>${dose}</option>`)
      .join("");
  }

  function contenidoMedicamento(med, scope) {
    return `
      <span class="aps-med-copy">
        <span class="aps-med-name">${med.label}</span>
        <small class="aps-med-efficacy">${med.efficacy}</small>
        <span class="aps-med-dose-row">
          <span class="aps-med-dose-label">Dosis</span>
          <select class="aps-med-dose" data-med-dose="${med.value}" data-aps-scope="${scope}" disabled>${opcionesDosisHTML(med)}</select>
        </span>
        <small class="aps-med-safety"><strong>Precauciones / evitar:</strong> ${med.safety}</small>
      </span>`;
  }

  function opcionMedicamentoHTML(med, scope) {
    return `
      <label class="aps-med-option">
        <input type="checkbox" data-aps-med="${scope}" data-med-key="${med.value}" data-label="${med.label}">
        ${contenidoMedicamento(med, scope)}
      </label>`;
  }

  function sincronizarSelectorDosis(input) {
    const med = buscarMedicamento(input);
    const label = input?.closest("label");
    const select = label?.querySelector(".aps-med-dose");
    if (!med || !select) return;

    select.disabled = !input.checked;
    input.dataset.baseLabel = med.label;
    input.dataset.label = input.checked ? `${med.label}: ${select.value}` : med.label;
  }

  function activarSelectoresDosis(root = document) {
    root.querySelectorAll('input[data-aps-med]').forEach((input) => {
      if (input.dataset.doseSelectorActivo === "true") {
        sincronizarSelectorDosis(input);
        return;
      }

      const med = buscarMedicamento(input);
      const select = input.closest("label")?.querySelector(".aps-med-dose");
      if (!med || !select) return;

      input.dataset.doseSelectorActivo = "true";
      select.addEventListener("change", () => sincronizarSelectorDosis(input));
      input.addEventListener("change", () => sincronizarSelectorDosis(input));
      sincronizarSelectorDosis(input);
    });
  }

  function comparteGrupo(medA, medB) {
    if (!medA || !medB) return false;
    return medA.groups.some((grupo) => medB.groups.includes(grupo));
  }

  function desmarcarConflictos(input) {
    if (!input.checked) return;
    const med = buscarMedicamento(input);
    const scope = input.dataset.apsMed;
    if (!med || !scope) return;

    document.querySelectorAll(`input[data-aps-med="${scope}"]:checked`).forEach((otro) => {
      if (otro === input) return;
      const medOtro = buscarMedicamento(otro);
      if (!comparteGrupo(med, medOtro)) return;
      otro.checked = false;
      sincronizarSelectorDosis(otro);
    });
  }

  function activarExclusividadFarmacologica(root = document) {
    root.querySelectorAll('input[data-aps-med]').forEach((input) => {
      if (input.dataset.exclusividadActiva === "true") return;
      input.dataset.exclusividadActiva = "true";
      input.addEventListener("change", () => desmarcarConflictos(input));
    });
  }

  function llenarTarjetaMedicamentos(card, scope, { mostrarTitulo = true } = {}) {
    const aps = MEDICAMENTOS_APS.filter((med) => med.availability === "aps");
    const particulares = MEDICAMENTOS_APS.filter((med) => med.availability === "particular");

    card.className = "card card-blue text-left aps-context-card";
    card.id = `tratamiento-concomitante-${scope}`;
    card.innerHTML = `
      ${mostrarTitulo ? '<p class="card-title text-center">Tratamiento concomitante</p>' : ""}
      <section class="aps-med-section">
        <div class="aps-med-section-title">Disponible en APS</div>
        <div class="aps-med-grid">${aps.map((med) => opcionMedicamentoHTML(med, scope)).join("")}</div>
      </section>
      <section class="aps-med-section aps-med-section-secondary">
        <div class="aps-med-section-title">Otras opciones / compra particular</div>
        <div class="aps-med-grid">${particulares.map((med) => opcionMedicamentoHTML(med, scope)).join("")}</div>
      </section>
      <p class="aps-efficacy-note">${NOTA_EFICACIA}</p>`;
  }

  function crearTarjetaMedicamentos(scope, { mostrarTitulo = true } = {}) {
    const card = document.createElement("div");
    llenarTarjetaMedicamentos(card, scope, { mostrarTitulo });
    return card;
  }

  function enriquecerTratamientoSeguimiento() {
    const card = document.getElementById("tratamiento-concomitante-seguimiento");
    if (!card) return;
    const page = document.getElementById("p35");
    const heading = page?.querySelector("h2");
    const lead = page?.querySelector(".lead");
    if (heading) heading.textContent = "Tratamiento concomitante";
    if (lead) lead.textContent = "Marque los medicamentos que el paciente utiliza actualmente antes de registrar sus glicemias de seguimiento.";
    llenarTarjetaMedicamentos(card, "seguimiento", { mostrarTitulo: false });
  }

  function insertarPaginaTratamientoInicio() {
    if (document.getElementById("p25")) return;

    const p2 = document.getElementById("p2");
    if (!p2) return;

    const page = document.createElement("section");
    page.id = "p25";
    page.className = "page page-center";
    page.setAttribute("aria-hidden", "true");
    page.innerHTML = `
      <div class="page-label">[P2.5] Tratamiento concomitante antes de dosificación</div>
      <h2>Tratamiento concomitante</h2>
      <p class="lead">Marque los medicamentos que el paciente utiliza actualmente y seleccione la dosis antes de calcular la dosis inicial de insulina NPH.</p>
      <div data-inicio-med-host></div>
      <button id="continuar-dosificacion-inicio" type="button" class="btn btn-main btn-narrow section-action">CONTINUAR A DOSIFICACIÓN NPH</button>
      <button id="volver-criterios-inicio" type="button" class="btn btn-narrow section-action">VOLVER</button>`;

    const host = page.querySelector("[data-inicio-med-host]");
    host?.replaceWith(crearTarjetaMedicamentos("inicio", { mostrarTitulo: false }));
    p2.insertAdjacentElement("afterend", page);

    page.querySelector("#continuar-dosificacion-inicio")?.addEventListener("click", () => {
      state.patch({ tratamientoConcomitante: tratamientoTexto("inicio") });
      go(3);
    });

    page.querySelector("#volver-criterios-inicio")?.addEventListener("click", () => go(2));
  }

  function actualizarTerminologia() {
    const bibliografia = Array.from(document.querySelectorAll(".bibliography-card li"));
    const ada = bibliografia.find((item) => item.textContent.includes("ADA Standards of Care"));
    if (ada) ada.textContent = "ADA Standards of Care 2026 (seguridad, hipoglicemia e individualización)";

  }

  function inputsGlicemiaSeguimiento() {
    return Array.from(document.querySelectorAll("#p4 .glicemia"));
  }

  function firmaRegistroGlicemias() {
    return inputsGlicemiaSeguimiento()
      .map((input) => input.value.trim())
      .join("|");
  }

  function valoresGlicemiaSeguimiento() {
    return inputsGlicemiaSeguimiento()
      .map((input) => parseInt(input.value, 10))
      .filter((value) => Number.isFinite(value));
  }

  function evaluarHipoglicemiaADA(requirioAyuda = false) {
    return clinicalEngine.classifyHypoglycemia(valoresGlicemiaSeguimiento(), requirioAyuda);
  }

  function ocultarRevisionNivel3() {
    const panel = document.getElementById("hipo3-review-panel");
    if (!panel) return;
    panel.classList.add("is-hidden");
    panel.setAttribute("aria-hidden", "true");
  }

  function mostrarRevisionNivel3() {
    const panel = document.getElementById("hipo3-review-panel");
    if (!panel) return;
    panel.classList.remove("is-hidden");
    panel.setAttribute("aria-hidden", "false");
    panel.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function limpiarRevisionNivel3() {
    ["hipo3-momento", "hipo3-causa", "hipo3-neuro"].forEach((id) => {
      const field = document.getElementById(id);
      if (field) field.value = "";
    });
    ocultarRevisionNivel3();
  }

  function ocultarRevisionHipoglicemia() {
    const alerta = document.getElementById("alerta-hipoglicemia-ada");
    if (!alerta) return;
    alerta.classList.add("is-hidden");
    alerta.setAttribute("aria-hidden", "true");
    ocultarRevisionNivel3();
  }

  function mostrarRevisionHipoglicemia(evento) {
    const alerta = document.getElementById("alerta-hipoglicemia-ada");
    const titulo = document.getElementById("hipo-ada-titulo");
    const descripcion = document.getElementById("hipo-ada-descripcion");
    if (!alerta || !titulo || !descripcion) return;

    ocultarRevisionNivel3();
    titulo.textContent = "⚠️ Hipoglicemia detectada";
    descripcion.textContent = evento.nivel === 2
      ? `Se registró al menos un HGT <54 mg/dL (mínimo ${evento.minimo} mg/dL). Antes de ajustar la NPH, confirme si alguno de los episodios fue nivel 3.`
      : `Se registró al menos un HGT entre 54 y 69 mg/dL (mínimo ${evento.minimo} mg/dL). Antes de ajustar la NPH, confirme si alguno de los episodios fue nivel 3.`;

    alerta.classList.remove("is-hidden");
    alerta.setAttribute("aria-hidden", "false");
    alerta.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // ADA define el nivel 3 por la necesidad de asistencia, independientemente de la glicemia.
  function abrirNivel3SinMedicion() {
    const evento = evaluarHipoglicemiaADA();
    safetyState.revisionHipo = null;
    safetyState.nivel3SinMedicion = !evento;
    if (evento) mostrarRevisionHipoglicemia(evento);
    else mostrarRevisionSinMedicion();
    mostrarRevisionNivel3();
  }

  function mostrarRevisionSinMedicion() {
    const alerta = document.getElementById("alerta-hipoglicemia-ada");
    document.getElementById("hipo-ada-titulo").textContent = "⚠️ Hipoglicemia nivel 3 referida";
    document.getElementById("hipo-ada-descripcion").textContent = "No hay un HGT <70 mg/dL en el registro. Confirme que el episodio requirió ayuda de otra persona.";
    alerta.classList.remove("is-hidden");
    alerta.setAttribute("aria-hidden", "false");
    alerta.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function confirmarRevisionNivel3() {
    const timing = document.getElementById("hipo3-momento")?.value || "";
    const reversibleCause = document.getElementById("hipo3-causa")?.value || "";
    const neuro = document.getElementById("hipo3-neuro")?.value || "";

    if (!timing || !reversibleCause || !neuro) {
      alert("Complete momento del episodio, causa precipitante y presencia de pérdida de conciencia/convulsión.");
      return;
    }

    safetyState.revisionHipo = {
      firma: firmaRegistroGlicemias(),
      requirioAyuda: true,
      timing,
      reversibleCause,
      severeNeurologic: neuro === "yes"
    };

    actions.invoke("calculate-followup");
  }

  function configurarRevisionHipoglicemia() {
    const sinAyuda = document.getElementById("hipo-sin-ayuda");
    const conAyuda = document.getElementById("hipo-con-ayuda");
    const continuarNivel3 = document.getElementById("hipo3-continuar");

    sinAyuda?.addEventListener("click", () => resolverRevisionHipoglicemia(false));
    conAyuda?.addEventListener("click", () => resolverRevisionHipoglicemia(true));
    continuarNivel3?.addEventListener("click", confirmarRevisionNivel3);
    document.getElementById("hipo3-sin-medicion")?.addEventListener("click", abrirNivel3SinMedicion);
    limpiarRevisionNivel3();
    ocultarRevisionHipoglicemia();
  }

  function resolverRevisionHipoglicemia(requirioAyuda) {
    const evento = evaluarHipoglicemiaADA();

    if (!evento && requirioAyuda) {
      safetyState.revisionHipo = null;
      safetyState.nivel3SinMedicion = true;
      mostrarRevisionNivel3();
      return;
    }

    if (!evento) {
      safetyState.revisionHipo = null;
      safetyState.nivel3SinMedicion = false;
      limpiarRevisionNivel3();
      ocultarRevisionHipoglicemia();
      actions.invoke("calculate-followup");
      return;
    }

    if (requirioAyuda) {
      safetyState.revisionHipo = null;
      mostrarRevisionNivel3();
      return;
    }

    safetyState.revisionHipo = {
      firma: firmaRegistroGlicemias(),
      requirioAyuda: false
    };

    limpiarRevisionNivel3();
    actions.invoke("calculate-followup");
  }

  function normalizarNotaSeguimiento() {
    const nota = document.getElementById("nota-clinica");
    if (!nota) return;

    const raw = nota.dataset.rawText || nota.innerText || "";
    if (!raw.trim()) return;

    let lineas = raw
      .split("\n")
      .filter((linea) => !linea.toLowerCase().startsWith("hba1c estimada"))
      .map((linea) => linea.replace(/^Promedio global estimado:/i, "Promedio capilar global del registro:"));

    const tratamiento = state.get("tratamientoConcomitante") || "No registrado";
    if (!lineas.some((linea) => linea.startsWith("Tratamiento concomitante:"))) {
      const indiceEsquema = lineas.findIndex((linea) => linea.startsWith("Esquema actual:"));
      lineas.splice(indiceEsquema >= 0 ? indiceEsquema + 1 : 2, 0, `Tratamiento concomitante: ${tratamiento}`);
    }

    if (safetyState.clasificacionHipo && !lineas.some((linea) => linea.startsWith("Clasificación de hipoglicemia:"))) {
      lineas.push(`Clasificación de hipoglicemia: ${safetyState.clasificacionHipo}`);
    }

    renderNotaClinica(lineas.join("\n"));
  }

  function promedio(valores) {
    return valores.length ? Math.round(valores.reduce((a, b) => a + b, 0) / valores.length) : "N/A";
  }

  function etiquetaMomentoNivel3(value) {
    if (value === "fasting") return "Nocturno / madrugada / ayuno";
    if (value === "daytime") return "Mañana / período diurno / pre-almuerzo";
    return "Otro o incierto";
  }

  function etiquetaCausaNivel3(value) {
    const labels = {
      none: "Sin causa reversible clara identificada",
      reduced_intake: "Comida omitida, ayuno o ingesta reducida",
      exercise_alcohol: "Ejercicio o alcohol mayor a lo habitual",
      dose_error: "Error de dosis, horario o administración",
      illness_renal: "Intercurrencia, deterioro renal o cambio clínico relevante",
      other: "Otra causa reversible o incierta"
    };
    return labels[value] || "Causa incierta";
  }

  function manejarHipoglicemiaNivel3() {
    const peso = parseFloat(document.getElementById("peso-seguimiento")?.value);
    const tipo = document.getElementById("tipo-esquema")?.value;
    let am = parseInt(document.getElementById("am-actual")?.value, 10) || 0;
    let pm = parseInt(document.getElementById("pm-actual")?.value, 10) || 0;

    if (!window.InsulogApp.confirmPlausibleWeight(peso)) return true;

    if (tipo === "am") pm = 0;
    if (tipo === "pm") am = 0;

    if ((tipo === "am" && am <= 0) || (tipo === "pm" && pm <= 0) || (tipo === "2" && am <= 0 && pm <= 0)) {
      alert("Ingrese la dosis actual de insulina antes de continuar.");
      return true;
    }

    const revision = safetyState.revisionHipo || {};
    const recommendation = clinicalEngine.recommendLevel3HypoglycemiaAdjustment({
      regimenType: tipo,
      amDose: am,
      pmDose: pm,
      timing: revision.timing,
      reversibleCause: revision.reversibleCause,
      severeNeurologic: revision.severeNeurologic
    });

    const ayunas = Array.from(document.querySelectorAll(".ay"))
      .map((input) => parseInt(input.value, 10))
      .filter((value) => Number.isFinite(value));
    const preonce = Array.from(document.querySelectorAll(".pre"))
      .map((input) => parseInt(input.value, 10))
      .filter((value) => Number.isFinite(value));

    const invalidas = clinicalEngine.normalizeGlucoseValues([...ayunas, ...preonce]).invalid;
    if (invalidas.length) {
      alert(`Glicemias inválidas: ${invalidas.join(", ")} mg/dL. Corrija los valores (20 a 600 mg/dL) antes de continuar.`);
      return true;
    }

    const proposedAm = recommendation.automaticRecommendation ? recommendation.am : am;
    const proposedPm = recommendation.automaticRecommendation ? recommendation.pm : pm;
    const doseLabel = recommendation.implicatedDose === "pm" ? "PM" : (recommendation.implicatedDose === "am" ? "AM" : "");
    const proposedText = recommendation.automaticRecommendation
      ? `PROPUESTA INSULOG: reducir 20% la NPH ${doseLabel} probablemente implicada. Esquema propuesto: AM ${proposedAm} UI | PM ${proposedPm} UI.`
      : `PROPUESTA INSULOG: AJUSTE MÉDICO REQUERIDO. ${recommendation.reason}`;

    const acciones = [
      "Reevaluación clínica prioritaria del esquema de insulina y de las causas del evento.",
      "Reforzar educación estructurada para prevención y tratamiento de hipoglicemia.",
      "Verificar disponibilidad de glucagón y entrenamiento de familiares/cuidadores.",
      "Evitar nuevos aumentos de NPH hasta completar la reevaluación."
    ].map((item) => `- ${item}`).join("\n");

    state.patch({
      amActual: am,
      pmActual: pm,
      am: proposedAm,
      pm: proposedPm,
      promAy: promedio(ayunas),
      promPre: promedio(preonce),
      promedioGlobal: promedio([...ayunas, ...preonce]),
      dosisKg: (proposedAm + proposedPm) / peso,
      acciones,
      tratamientoConcomitante: tratamientoTexto("seguimiento"),
      level3Hypoglycemia: true,
      level3Timing: recommendation.timing,
      level3ReversibleCause: recommendation.reversibleCause,
      level3SevereNeurologic: recommendation.severeNeurologic,
      level3AutomaticRecommendation: recommendation.automaticRecommendation,
      level3RequiresMedicalAdjustment: recommendation.requiresMedicalAdjustment,
      level3ImplicatedDose: recommendation.implicatedDose,
      level3ReductionPercent: recommendation.reductionPercent,
      level3RecommendationReason: recommendation.reason
    });

    const data = state.snapshot();
    const nota = `SEGUIMIENTO APS
ALERTA: HIPOGLICEMIA NIVEL 3 REFERIDA (requirió asistencia de otra persona).
${evaluarHipoglicemiaADA() ? "" : "Glicemia del episodio: sin valor <70 mg/dL registrado.\n"}Promedios descriptivos sin excluir valores: Ayunas ${data.promAy} mg/dL | Pre-almuerzo ${data.promPre} mg/dL
Promedio capilar global del registro: ${data.promedioGlobal} mg/dL
Esquema actual: AM ${am} UI | PM ${pm} UI
Tratamiento concomitante: ${data.tratamientoConcomitante}
Momento del episodio: ${etiquetaMomentoNivel3(recommendation.timing)}
Causa precipitante: ${etiquetaCausaNivel3(recommendation.reversibleCause)}
Pérdida de conciencia / convulsión: ${recommendation.severeNeurologic ? "Sí" : "No"}
${proposedText}
Fundamento de seguridad: ADA 2026 recomienda reevaluar y considerar deintensificación tras hipoglicemia nivel 2 o 3. El 20% es una regla propia de Insulog para un patrón claro y sin causa reversible, no un porcentaje prescrito por ADA.
Conducta complementaria: reevaluación clínica prioritaria, educación estructurada en hipoglicemia y verificación de glucagón en pacientes tratados con insulina.`;

    renderNotaClinica(nota);
    go(5);
    return true;
  }

  actions.decorate("define-initial-scheme", (next) => (context) => {
    const resultado = next(context);
    const paginaDosisActiva = document.getElementById("p3")?.classList.contains("active");
    if (paginaDosisActiva && document.getElementById("p25")) go(25);
    return resultado;
  });

  actions.decorate("calculate-initial", (next) => (context) => {
    state.patch({ tratamientoConcomitante: tratamientoTexto("inicio") });
    const resultado = next(context);
    const nota = document.getElementById("nota-clinica");
    if (document.getElementById("p5")?.classList.contains("active") && nota?.dataset.rawText) {
      const texto = nota.dataset.rawText;
      if (!texto.includes("Tratamiento concomitante:")) {
        renderNotaClinica(`${texto}\nTratamiento concomitante: ${state.get("tratamientoConcomitante")}`);
      }
    }
    return resultado;
  });

  actions.decorate("prepare-followup", (next) => (context) => {
    safetyState.revisionHipo = null;
    safetyState.nivel3SinMedicion = false;
    safetyState.clasificacionHipo = "";
    limpiarRevisionNivel3();
    state.patch({
      level3Hypoglycemia: false,
      level3Timing: "",
      level3ReversibleCause: "",
      level3SevereNeurologic: false,
      level3AutomaticRecommendation: false,
      level3RequiresMedicalAdjustment: false,
      level3ImplicatedDose: "",
      level3ReductionPercent: 0,
      level3RecommendationReason: ""
    });
    ocultarRevisionHipoglicemia();
    return next(context);
  });

  actions.decorate("calculate-followup", (next) => (context) => {
    state.patch({ tratamientoConcomitante: tratamientoTexto("seguimiento") });

    const eventoHipo = evaluarHipoglicemiaADA();
    safetyState.clasificacionHipo = eventoHipo?.nota || "";

    if (!eventoHipo && !safetyState.nivel3SinMedicion) {
      safetyState.revisionHipo = null;
      ocultarRevisionHipoglicemia();
      const resultado = next(context);
      if (document.getElementById("p5")?.classList.contains("active")) {
        normalizarNotaSeguimiento();
      }
      return resultado;
    }

    const firmaActual = firmaRegistroGlicemias();
    const revisionValida = safetyState.revisionHipo?.firma === firmaActual;

    if (!revisionValida) {
      safetyState.revisionHipo = null;
      if (eventoHipo) mostrarRevisionHipoglicemia(eventoHipo);
      else mostrarRevisionSinMedicion();
      return undefined;
    }

    ocultarRevisionHipoglicemia();

    if (safetyState.revisionHipo.requirioAyuda) {
      safetyState.clasificacionHipo = evaluarHipoglicemiaADA(true)?.nota || "";
      const resultado = manejarHipoglicemiaNivel3();
      if (document.getElementById("p5")?.classList.contains("active")) {
        safetyState.revisionHipo = null;
        safetyState.nivel3SinMedicion = false;
      }
      return resultado;
    }

    const resultado = next(context);
    if (document.getElementById("p5")?.classList.contains("active")) {
      normalizarNotaSeguimiento();
      safetyState.revisionHipo = null;
    } else if (!document.getElementById("p4")?.classList.contains("active")) {
      safetyState.revisionHipo = null;
    }
    return resultado;
  });

  actions.decorate("generate-high-dose-note", (next) => (context) => {
    const resultado = next(context);
    normalizarNotaSeguimiento();
    return resultado;
  });

  insertarPaginaTratamientoInicio();
  enriquecerTratamientoSeguimiento();
  activarSelectoresDosis();
  activarExclusividadFarmacologica();
  configurarRevisionHipoglicemia();
  actualizarTerminologia();
})();
