"use strict";

const assert = require("node:assert/strict");
const engine = require("../clinical-engine.js");

assert.equal(engine.roundUnits(14.4), 14);
assert.equal(engine.roundUnits(14.5), 15);
assert.equal(engine.roundEven(14.5), 15, "alias de compatibilidad");

assert.equal(engine.assessInsulinSensitivity({ age: 72, bmi: 31, egfr: 80 }).factor, 0.1);
assert.equal(engine.assessInsulinSensitivity({ age: 60, bmi: 32, egfr: 80 }).category, "resistant");
assert.equal(engine.assessInsulinSensitivity({ age: 60, bmi: 25, egfr: 80 }).category, "usual");
assert.equal(engine.assessInsulinSensitivity({ age: 60, bmi: 32, egfr: 45 }).category, "sensitive", "VFG baja prima sobre IMC");

let decision = engine.suggestInitialScheme({ hba1c: 9.9, fasting: 150, casual: 250 });
assert.equal(decision.criteria.length, 0, "HbA1c <10% aislada no es criterio");

decision = engine.suggestInitialScheme({ hba1c: 10, fasting: 150, age: 60, bmi: 25, egfr: 90 });
assert.equal(decision.criteria.length, 1);
assert.equal(decision.scheme, "doble_dosis", "MINSAL: HbA1c ≥10% orienta a doble dosis");
assert.equal(decision.factor, 0.2);

decision = engine.suggestInitialScheme({ hba1c: 11, fasting: 110, age: 60, bmi: 25, egfr: 90 });
assert.equal(decision.scheme, "monodosis_am", "ayuno en rango favorece NPH diurna");
assert.equal(decision.factor, 0.2, "MINSAL: la sugerencia automática en monodosis no usa 0,3 UI/kg");

decision = engine.suggestInitialScheme({ hba1c: 11, fasting: 260, age: 60, bmi: 25, egfr: 90 });
assert.equal(decision.scheme, "doble_dosis");
assert.equal(decision.factor, 0.2, "MINSAL: doble dosis con sensibilidad usual usa 0,2 UI/kg");

// Tablas 4 y 5 MINSAL, con los límites exactos.
const marked = { hba1c: 11.5, fasting: 280 };
const factorCases = [
  [{}, 0.1, "uncertain"],
  [{ age: 80 }, 0.1, "sensitive"],
  [{ egfr: 25 }, 0.1, "sensitive"],
  [{ bmi: 18 }, 0.1, "sensitive"],
  [{ bmi: 35 }, 0.1, "uncertain"],
  [{ age: 60, bmi: 35 }, 0.1, "uncertain"],
  [{ age: 60, bmi: 28, egfr: 90 }, 0.2, "usual"],
  [{ age: 60, bmi: 30, egfr: 90 }, 0.2, "usual"],
  [{ age: 60, bmi: 30.1, egfr: 60 }, 0.2, "usual"],
  [{ age: 70, bmi: 35, egfr: 90 }, 0.2, "usual"],
  [{ age: 60, bmi: 30.1, egfr: 90 }, 0.3, "resistant"]
];
for (const [patient, factor, category] of factorCases) {
  const result = engine.suggestInitialScheme({ ...marked, ...patient });
  assert.equal(result.factor, factor, JSON.stringify(patient));
  assert.equal(result.sensitivity.category, category, JSON.stringify(patient));
  assert.equal(/Falta edad, IMC o VFG/.test(result.reason), category === "uncertain");
}
decision = engine.suggestInitialScheme({ hba1c: 9.9, fasting: 180, age: 60, bmi: 35, egfr: 90 });
assert.deepEqual([decision.scheme, decision.factor], ["monodosis_pm", 0.2], "monodosis no usa 0,3 aunque haya resistencia");

decision = engine.suggestInitialScheme({ initiationCriteria: ["Deseo del paciente"] });
assert.equal(decision.criteria.length, 0);
assert.equal(decision.patientPreference, true, "la preferencia no es una indicación independiente");

decision = engine.suggestInitialScheme({ catabolic: ["Sospecha de cetosis o cetonuria / crisis hiperglicémica reciente"] });
assert.equal(decision.emergency, true);
assert.equal(decision.scheme, "stop");
assert.match(decision.emergencyReason, /Emergencia Hospitalaria/);

const monodose = engine.calculateInitialDose({ weightKg: 70, factor: 0.3, scheme: "monodosis_pm" });
assert.equal(monodose.factorApplied, 0.3, "0,3 UI/kg puede ser seleccionado por el profesional en monodosis");
assert.deepEqual({ total: monodose.total, am: monodose.am, pm: monodose.pm }, { total: 21, am: 0, pm: 21 });

const doubleDose = engine.calculateInitialDose({ weightKg: 70, factor: 0.3, scheme: "doble_dosis" });
assert.deepEqual({ total: doubleDose.total, am: doubleDose.am, pm: doubleDose.pm }, { total: 21, am: 14, pm: 7 });

const morningDose = engine.calculateInitialDose({ weightKg: 70, factor: 0.2, scheme: "monodosis_am" });
assert.deepEqual({ am: morningDose.am, pm: morningDose.pm }, { am: 14, pm: 0 });

const analysis = engine.analyzeGlucose([100, 100, 300], "Ayunas");
assert.equal(analysis.min, 100);
assert.equal(Math.round(analysis.promedio), 167);
assert.equal(engine.calculateAdjustment(analysis, "PM", 20, 7).newDose, 20, "titula con el menor de los controles, no con el promedio");

const adjustmentCases = [
  { values: [60, 90, 100], dose: 20, target: 7, percent: -20, next: 16 },
  { values: [75, 90, 100], dose: 20, target: 7, percent: -10, next: 18 },
  { values: [80, 100, 130], dose: 20, target: 7, percent: 0, next: 20 },
  { values: [131, 160, 180], dose: 20, target: 7, percent: 10, next: 22 },
  { values: [181, 200, 250], dose: 20, target: 7, percent: 20, next: 24 },
  { values: [151, 180, 200], dose: 20, target: 8, percent: 10, next: 22 },
  { values: [201, 210, 220], dose: 20, target: 8, percent: 20, next: 24 },
  { values: [161, 180, 220], dose: 20, target: 8.5, percent: 10, next: 22 },
  { values: [221, 230, 240], dose: 20, target: 8.5, percent: 20, next: 24 }
];
for (const testCase of adjustmentCases) {
  const a = engine.analyzeGlucose(testCase.values, "Ayunas");
  const result = engine.calculateAdjustment(a, "PM", testCase.dose, testCase.target);
  assert.equal(result.percent, testCase.percent);
  assert.equal(result.newDose, testCase.next);
}

// El redondeo no anula un ajuste indicado en dosis pequeñas.
const smallDoseCases = [
  { values: [160, 160, 160], dose: 4, next: 5 },
  { values: [181, 181, 181], dose: 2, next: 3 },
  { values: [75, 90, 100], dose: 4, next: 3 },
  { values: [75, 90, 100], dose: 5, next: 4 },
  { values: [60, 90, 100], dose: 2, next: 1 },
  { values: [60, 90, 100], dose: 1, next: 1 },
  { values: [100, 100, 100], dose: 4, next: 4 }
];
for (const { values, dose, next } of smallDoseCases) {
  const result = engine.calculateAdjustment(engine.analyzeGlucose(values, "Ayunas"), "PM", dose, 7);
  assert.equal(result.newDose, next, `${dose} UI con ${values[0]} mg/dL`);
  assert.equal(/evaluar suspensión/.test(result.texto), dose === 1);
}
let smallFollowup = engine.calculateFollowup({
  weightKg: 40, regimenType: "2", amDose: 4, pmDose: 4, fastingValues: [65, 90, 100], preLunchValues: [160, 160, 160], targetA1c: 7
});
assert.deepEqual([smallFollowup.am, smallFollowup.pm], [4, 3], "la hipoglicemia sigue bloqueando el aumento mínimo");
smallFollowup = engine.calculateFollowup({ weightKg: 10, regimenType: "pm", amDose: 0, pmDose: 4, fastingValues: [160, 160, 160], targetA1c: 7 });
assert.equal(smallFollowup.pm, 4, "el techo de 0,5 UI/kg sigue bloqueando el aumento mínimo");

let followup = engine.calculateFollowup({
  weightKg: 70, regimenType: "pm", amDose: 0, pmDose: 20,
  fastingValues: [160, 170, 180], targetA1c: 7
});
assert.deepEqual({ am: followup.am, pm: followup.pm, scheme: followup.schemeFinal }, { am: 0, pm: 22, scheme: "pm" });

followup = engine.calculateFollowup({
  weightKg: 70, regimenType: "pm", amDose: 0, pmDose: 20,
  fastingValues: [100, 100, 300], targetA1c: 7
});
assert.equal(followup.pm, 20, "un valor alto discordante no fuerza aumento si el menor está en meta");

followup = engine.calculateFollowup({
  weightKg: 100, regimenType: "2", amDose: 16, pmDose: 16,
  fastingValues: [160, 160, 160], preLunchValues: [181, 181, 181], targetA1c: 7
});
assert.deepEqual({ am: followup.am, pm: followup.pm }, { am: 19, pm: 18 });

followup = engine.calculateFollowup({
  weightKg: 70, regimenType: "pm", amDose: 0, pmDose: 34,
  fastingValues: [181, 181, 181], targetA1c: 7
});
assert.equal(followup.pm, 34, "bloquea aumento que llevaría a ≥0,5 UI/kg/día");
assert.equal(followup.blocksAutomaticEscalation, true);
assert.match(followup.explicacion, /bloqueó el aumento automático/);

assert.equal(engine.classifyHypoglycemia([69], false).nivel, 1);
assert.equal(engine.classifyHypoglycemia([53], false).nivel, 2);
assert.equal(engine.classifyHypoglycemia([], true).nivel, 3, "nivel 3 no depende de una cifra registrada");
assert.equal(engine.classifyHypoglycemia([], true).urgent, true);

let level3 = engine.recommendLevel3HypoglycemiaAdjustment({
  regimenType: "2", amDose: 12, pmDose: 12, timing: "fasting", reversibleCause: "none"
});
assert.equal(level3.automaticRecommendation, true);
assert.equal(level3.implicatedDose, "pm");
assert.deepEqual({ am: level3.am, pm: level3.pm }, { am: 12, pm: 10 });
assert.equal(level3.reductionPercent, 20);

level3 = engine.recommendLevel3HypoglycemiaAdjustment({
  regimenType: "2", amDose: 20, pmDose: 18, timing: "daytime", reversibleCause: "none"
});
assert.equal(level3.automaticRecommendation, true);
assert.equal(level3.implicatedDose, "am");
assert.deepEqual({ am: level3.am, pm: level3.pm }, { am: 16, pm: 18 });

level3 = engine.recommendLevel3HypoglycemiaAdjustment({
  regimenType: "2", amDose: 12, pmDose: 12, timing: "fasting", reversibleCause: "reduced_intake"
});
assert.equal(level3.automaticRecommendation, false);
assert.equal(level3.requiresMedicalAdjustment, true);

level3 = engine.recommendLevel3HypoglycemiaAdjustment({
  regimenType: "2", amDose: 12, pmDose: 12, timing: "unclear", reversibleCause: "none"
});
assert.equal(level3.automaticRecommendation, false);

level3 = engine.recommendLevel3HypoglycemiaAdjustment({
  regimenType: "pm", amDose: 0, pmDose: 24, timing: "fasting", reversibleCause: "none", severeNeurologic: true
});
assert.equal(level3.automaticRecommendation, false);
assert.match(level3.reason, /pérdida de conciencia|convulsión/i);

level3 = engine.recommendLevel3HypoglycemiaAdjustment({ regimenType: "pm", amDose: 0, pmDose: 2, timing: "fasting", reversibleCause: "none" });
assert.deepEqual([level3.automaticRecommendation, level3.pm], [true, 1]);
level3 = engine.recommendLevel3HypoglycemiaAdjustment({ regimenType: "pm", amDose: 0, pmDose: 1, timing: "fasting", reversibleCause: "none" });
assert.deepEqual([level3.automaticRecommendation, level3.requiresMedicalAdjustment, level3.pm], [false, true, 1]);

console.log("Clinical engine r3 checks passed");
