"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");

const bridge = fs.readFileSync("google-apps-script/Code.gs", "utf8");
const sync = fs.readFileSync("phase6b-document-sync.js", "utf8");

[
  '"2026.09.24-schema-v11"',
  '"Recomendación NPH AM (UI)"',
  '"Recomendación NPH PM (UI)"',
  '"Decisión final NPH AM (UI)"',
  '"Decisión final NPH PM (UI)"',
  '"Meta HbA1c (%)"',
  '"HGT ayunas utilizados"',
  '"HGT pre-almuerzo utilizados"',
  '"Inicio esquema sugerido Insulog"',
  '"Inicio factor sugerido (UI/kg)"',
  '"Inicio dosis sugerida AM (UI)"',
  '"Inicio dosis sugerida PM (UI)"',
  '"Inicio esquema aplicado"',
  '"Inicio factor aplicado (UI/kg)"',
  '"Inicio esquema modificado por médico"',
  '"Inicio factor modificado por médico"',
  "recommendedAm",
  "recommendedPm",
  "finalAm",
  "finalPm",
  "serializeGlucoseValues_(payload.fastingValues)",
  "serializeGlucoseValues_(payload.preLunchValues)",
  "documentSyncVersion",
  "appendAutomaticHyperglycemicEmergencyEvent_",
  "hyperglycemicEmergency",
  "initiationFasting",
  "initiationCasual",
  '"CasosRaw"',
  "appendRawCase_",
  "pseudonymizedPayload_",
  "payload_sha256",
  "chain_hash",
  '"HGT mínimo ayunas utilizado"',
  '"Dosis actual (UI/kg/día)"',
  '"Bloqueo escalamiento automático"',
  '"ID estudio paciente"',
  '"ID estudio profesional"',
  "findControl_",
  "rawCaseAlreadyExists_",
  "automaticEventAlreadyExists_",
  "professionalReasonProvided",
  "initiationClinicalReasonProvided",
  "level3ReversibleCauseProvided",
  "emergencyReasonProvided",
  "blockReasons",
  "concomitantMedicationKeys",
  '"Fase de datos"',
  '"Elegible para investigación"',
  '"fase_datos"',
  '"elegible_investigación"',
  '"PREPILOTO_LEGACY"',
  "dataPhase",
  "researchEligible"
].forEach((token) => assert.ok(bridge.includes(token), `Falta contrato Drive: ${token}`));

[
  "delete clean.patientName",
  "delete clean.patientBirthDate",
  "delete clean.professionalRut",
  "delete clean.sourceOrigin"
].forEach((token) => assert.ok(!bridge.includes(token), `CasosRaw no debe depender de borrado parcial: ${token}`));

assert.ok(
  bridge.includes('const scalarKeys = ['),
  "CasosRaw debe construirse desde una allowlist estructurada"
);

[
  "fastingValues,",
  "preLunchValues,",
  'document.getElementById("meta-hba1c-seguimiento")?.value',
  "targetA1c,",
  "recommendedAm,",
  "recommendedPm,",
  "finalAm,",
  "finalPm,",
  "initiationSuggestedScheme,",
  "initiationSuggestedFactor,",
  "initiationSuggestedAm,",
  "initiationSuggestedPm,",
  "initiationAppliedScheme,",
  "initiationAppliedFactor,",
  "initiationSchemeModified,",
  "initiationFactorModified,",
  "documentSyncVersion:",
  "hyperglycemicEmergency,",
  "emergencyReason:",
  "initiationFasting,",
  "initiationCasual,",
  "initiationAge,",
  "initiationBmi,",
  "initiationCriteria,",
  "initiationCatabolic,",
  "initiationHypoRisk,",
  "fastingMinimumUsed:",
  "preLunchMinimumUsed:",
  "currentDosePerKg:",
  "automaticEscalationBlocked:",
  "doseSafetyWarning:",
  'dataPhase: "PREPILOTO_OPERATIVO"',
  "researchEligible: false"
].forEach((token) => assert.ok(sync.includes(token), `Falta payload de validación: ${token}`));

// Ningún texto recibido por el bridge puede quedar como fórmula en la planilla.
const sandbox = {};
require("node:vm").runInNewContext(`${bridge}\nthis.safeCell = safeCell_; this.appendSafeRow = appendSafeRow_;`, sandbox);
['=IMPORTXML("https://x")', "+1", "-1", "@SUM(A1)", " =1"].forEach((value) => assert.equal(sandbox.safeCell(value), `'${value}`));
["Paciente", "AM 10 UI", 12, "", null].forEach((value) => assert.equal(sandbox.safeCell(value), value));
let appended;
sandbox.appendSafeRow({ appendRow: (row) => { appended = row; } }, ["=A1", 5]);
assert.deepEqual([...appended], ["'=A1", 5]);
assert.equal((bridge.match(/\.appendRow\(/g) || []).length, 1, "Toda fila debe pasar por appendSafeRow_");

console.log("Drive validation schema contract checks passed");
