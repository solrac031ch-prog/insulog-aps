"use strict";

(() => {
  const runtime = window.InsulogRuntime;
  const app = window.InsulogApp;

  if (!runtime) throw new Error("InsulogRuntime debe cargarse antes de app-shell.js");
  if (!app) throw new Error("InsulogApp debe cargarse antes de app-shell.js");

  const { all, byId } = runtime.dom;
  const actions = runtime.actions;
  let pwaUpdatePendingRelease = "";
  let bestReviewStatus = "";
  let bestReviewSignature = "";

  function setupButtonFeedback() {
    document.addEventListener("pointerdown", (event) => {
      const button = event.target.closest(".btn");
      if (button) button.classList.add("is-pressed");
    });
    const release = () => all(".btn.is-pressed").forEach((button) => button.classList.remove("is-pressed"));
    document.addEventListener("pointerup", release);
    document.addEventListener("pointercancel", release);
  }

  function setupAriaPressed() {
    all(".selection-btn, .action-btn").forEach((button) => button.setAttribute("aria-pressed", "false"));
  }

  function setupActionDelegation() {
    document.addEventListener("click", (event) => {
      const element = event.target.closest("[data-action]");
      if (!element || element.disabled) return;
      const action = element.dataset.action;
      if (!action) return;
      try {
        const result = actions.invoke(action, { element, event });
        if (result && typeof result.catch === "function") result.catch((error) => {
          console.error(`Error ejecutando acción ${action}:`, error);
          window.InsulogSafetyGuard?.reportActionError(action, error);
        });
      } catch (error) {
        console.error(`Error ejecutando acción ${action}:`, error);
        window.InsulogSafetyGuard?.reportActionError(action, error);
      }
    });
  }

  function injectClinicalR2Controls() {
    const criteriaGrid = document.querySelector("#criterios .criteria-card .form-grid");
    if (criteriaGrid && !byId("edad-inicio")) {
      criteriaGrid.insertAdjacentHTML("beforeend", `
        <div class="field"><label for="edad-inicio">Edad (años)</label><input type="number" inputmode="numeric" id="edad-inicio" min="18" max="120" placeholder="Ej: 68"></div>
        <div class="field"><label for="imc-inicio">IMC (kg/m²)</label><input type="number" inputmode="decimal" id="imc-inicio" min="10" max="80" step="0.1" placeholder="Ej: 31.4"></div>
        <div class="field"><label for="vfg-inicio">VFG estimada (mL/min/1,73 m²)</label><input type="number" inputmode="numeric" id="vfg-inicio" min="1" max="150" placeholder="Ej: 72"></div>`);
    }

    const preference = document.querySelector('.inicio-btn[data-value="Deseo del paciente"]');
    if (preference) {
      preference.classList.remove("inicio-btn");
      preference.classList.add("aceptacion-btn");
      preference.dataset.value = "Paciente acepta insulinoterapia";
      preference.textContent = "Paciente acepta insulinoterapia";
      preference.title = "Registra aceptación/preferencia, pero no constituye por sí sola una indicación clínica de insulina.";
    }

    const factor = byId("factor-dosis");
    if (factor) {
      factor.innerHTML = '<option value="0.1">0,1 UI/kg · mayor riesgo / inicio conservador</option><option value="0.2">0,2 UI/kg · riesgo habitual</option><option value="0.3">0,3 UI/kg · doble dosis con insulinorresistencia</option>';
      factor.disabled = false;
      factor.removeAttribute("aria-disabled");
      factor.setAttribute("aria-describedby", "factor-dosis-ayuda-r2");
      const grid = factor.closest(".dosing-grid");
      if (grid && !byId("factor-dosis-ayuda-r2")) grid.insertAdjacentHTML("afterend", '<p id="factor-dosis-ayuda-r2" class="helper-text">Insulog sugiere esquema y factor según los datos clínicos. El profesional puede elegir monodosis o doble dosis y cualquiera de los factores definidos en la guía: 0,1, 0,2 o 0,3 UI/kg antes de calcular.</p>');
    }

    const guidance = document.querySelector("#p3 .guidance-content");
    if (guidance) guidance.innerHTML = '<ul class="compact-list"><li><strong>0,1 UI/kg:</strong> mayor riesgo de hipoglicemia o mayor sensibilidad a insulina.</li><li><strong>0,2 UI/kg:</strong> inicio estándar.</li><li><strong>0,3 UI/kg:</strong> doble dosis en pacientes con insulinorresistencia (IMC &gt;30, VFG &gt;60 y menor de 70 años); otro uso queda a criterio del profesional.</li></ul>';

    const p4 = byId("p4");
    const tracking = p4?.querySelector(".table-guide");
    if (tracking && !byId("meta-hba1c-seguimiento")) {
      tracking.insertAdjacentHTML("beforebegin", `
        <div class="card card-blue text-left compact-card" id="metas-seguridad-r2">
          <p class="card-title text-center">Meta individual y seguridad</p>
          <div class="form-grid">
            <div class="field"><label for="meta-hba1c-seguimiento">Meta individual de HbA1c</label><select id="meta-hba1c-seguimiento"><option value="7">&lt;7% · preprandial 80–130</option><option value="8">&lt;8% · preprandial 100–150</option><option value="8.5">&lt;8,5% · preprandial 100–160</option></select></div>
          </div>
        </div>`);
    }

    const preHeader = document.querySelector("#p4 thead th:nth-child(3)");
    if (preHeader) preHeader.innerHTML = 'Pre-almuerzo <span class="th-unit">mg/dL</span>';

    const p41 = byId("p41");
    const heading = p41?.querySelector("h2");
    if (heading) heading.textContent = "Revise dosis alta / posible sobreinsulinización";
    const strong = p41?.querySelector(".alert-danger strong");
    if (strong) strong.textContent = "⚠️ dosis alta de insulina basal: no escalar automáticamente si alcanza ≥0,5 UI/kg/día";
    const lead = p41?.querySelector(".lead");
    if (lead) lead.textContent = "La Vía Clínica DM2 2026 establece 0,5 UI/kg/día como dosis máxima de insulina basal. Revise técnica, adherencia, patrón glicémico y necesidad de intensificación o derivación.";
  }

  function injectBestOfStyles() {
    if (byId("best-of-insulog-styles")) return;
    const style = document.createElement("style");
    style.id = "best-of-insulog-styles";
    style.textContent = `
      .best-card { max-width: 760px; }
      .best-card summary { color: var(--text-strong); cursor: pointer; font-weight: 850; }
      .best-review-actions { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 10px; margin-top: 14px; }
      .best-review-status { min-height: 1.35rem; margin-top: 10px; text-align: center; font-size: .86rem; font-weight: 750; }
      @media (max-width: 620px) {
        .best-review-actions { grid-template-columns: 1fr; }
        .best-card { padding: 17px; }
      }
    `;
    document.head.appendChild(style);
  }

  function noteSignature() {
    return byId("nota-clinica")?.dataset.rawText || byId("nota-clinica")?.innerText || "";
  }

  function refreshReviewForNote() {
    const signature = noteSignature();
    if (signature !== bestReviewSignature) {
      bestReviewSignature = signature;
      bestReviewStatus = "";
      updateBestReviewUI();
    }
  }

  function setBestStatus(id, message, ok = true) {
    const node = byId(id);
    if (!node) return;
    node.textContent = message;
    node.style.color = ok ? "var(--success)" : "var(--danger)";
  }

  function updateBestReviewUI() {
    const accept = byId("best-review-accept");
    const reassess = byId("best-review-reassess");
    if (accept) accept.setAttribute("aria-pressed", String(bestReviewStatus === "aceptada"));
    if (reassess) reassess.setAttribute("aria-pressed", String(bestReviewStatus === "reevaluar"));
    if (!bestReviewStatus) setBestStatus("best-review-status", "", true);
    if (bestReviewStatus === "aceptada") setBestStatus("best-review-status", "✓ Recomendación revisada y aceptada por el profesional.", true);
    if (bestReviewStatus === "reevaluar") setBestStatus("best-review-status", "Recomendación marcada para reevaluación clínica.", false);
  }

  function injectBestOfUI() {
    injectBestOfStyles();

    const decisionCard = document.querySelector("#p5 .decision-card");
    if (decisionCard && !byId("best-professional-review")) {
      decisionCard.insertAdjacentHTML("beforebegin", `
<div id="best-professional-review" class="card compact-card best-card text-left" aria-label="Decisión profesional">
          <p class="card-title text-center sr-only">Revisión profesional</p>
          <div class="best-review-actions">
            <button id="best-review-accept" type="button" class="btn btn-success" data-action="best-review-accept" aria-pressed="false">ACEPTAR RECOMENDACIÓN</button>
            <button id="best-review-reassess" type="button" class="btn" data-action="best-review-reassess" aria-pressed="false">MARCAR PARA REEVALUAR</button>
          </div>
          <div id="best-review-status" class="best-review-status" role="status" aria-live="polite"></div>
        </div>`);
    }

    updateBestReviewUI();
  }

  function registerBestOfActions() {
    actions.register("best-review-accept", () => {
      refreshReviewForNote();
      if (!noteSignature().trim()) return undefined;
      bestReviewStatus = "aceptada";
      updateBestReviewUI();
      return bestReviewStatus;
    });

    actions.register("best-review-reassess", () => {
      refreshReviewForNote();
      if (!noteSignature().trim()) return undefined;
      bestReviewStatus = "reevaluar";
      updateBestReviewUI();
      return bestReviewStatus;
    });
  }

  function reloadPendingPwaUpdateIfSafe() {
    if (!pwaUpdatePendingRelease || runtime.navigation.activePageId() !== "p0") return false;
    pwaUpdatePendingRelease = "";
    window.location.reload();
    return true;
  }

  function observeReturnHomeForPwaUpdate() {
    const home = byId("p0");
    if (!home || home.dataset.pwaUpdateObserver === "1") return;
    home.dataset.pwaUpdateObserver = "1";
    const observer = new MutationObserver(() => {
      if (reloadPendingPwaUpdateIfSafe()) observer.disconnect();
    });
    observer.observe(home, { attributes: true, attributeFilter: ["class", "aria-hidden"] });
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;

    observeReturnHomeForPwaUpdate();

    navigator.serviceWorker.addEventListener("message", (event) => {
      if (event.data?.type !== "INSULOG_UPDATE_READY") return;
      pwaUpdatePendingRelease = String(event.data.release || "ready");
      reloadPendingPwaUpdateIfSafe();
    });

    window.addEventListener("load", async () => {
      try {
        const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" });
        await registration.update();
        reloadPendingPwaUpdateIfSafe();
      } catch (error) {
        console.warn("No se pudo registrar o actualizar el service worker de Insulog:", error);
      }
    });
  }

  function init() {
    const fecha = byId("fecha-hoy");
    if (fecha) fecha.textContent = new Date().toLocaleDateString("es-CL");
    injectClinicalR2Controls();
    injectBestOfUI();
    registerBestOfActions();
    document.addEventListener("input", app.inputs.handle);
    setupActionDelegation();
    setupButtonFeedback();
    setupAriaPressed();
    registerServiceWorker();
    runtime.navigation.go(0);
  }

  window.InsulogShell = Object.freeze({ init });
  document.addEventListener("DOMContentLoaded", init, { once: true });
})();
