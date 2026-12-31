const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");

const ROOT = path.join(__dirname, "..", "..");
const TEST_ENDPOINT = "https://script.google.com/macros/s/TEST-ENDPOINT-123456/exec";
const LOCAL_URL = `/?driveEndpoint=${encodeURIComponent(TEST_ENDPOINT)}`;

async function openInitiation(page) {
  await page.locator('#p0 [data-action="navigate"]').click();
  await page.locator('#p1 [data-action="navigate"][data-page="2"]').click();
  await page.locator('[data-action="show-initial-criteria"]').click();
}

async function completeInitiation(page, { weight = "70" } = {}) {
  await page.locator("#hba1c-inicio").fill("10.5");
  await page.locator('[data-action="define-initial-scheme"]').click();
  await page.locator("#continuar-dosificacion-inicio").click();
  await page.locator("#peso-paciente").fill(weight);
  await page.locator('[data-action="calculate-initial"]').click();
  await expect(page.locator("#p5")).toHaveClass(/active/);
}

async function openDocumentStep(page) {
  await page.locator("#best-review-accept").click();
  await page.locator('#p5 [data-action="open-document"]').first().click();
  await expect(page.locator("#p6")).toHaveClass(/active/);
}

for (const [id, value, text] of [
  ["hba1c-inicio", "85", "HbA1c"],
  ["edad-inicio", "6", "edad"],
  ["imc-inicio", "314", "IMC"],
  ["vfg-inicio", "720", "VFG"]
]) {
  test(`un dato de inicio fuera de rango no llega al motor: ${id}`, async ({ page }) => {
    await page.goto("/");
    await openInitiation(page);
    await page.locator("#hba1c-inicio").fill("10.5");
    await page.locator(`#${id}`).fill(value);
    let message = "";
    page.once("dialog", (dialog) => { message = dialog.message(); return dialog.accept(); });
    await page.locator('[data-action="define-initial-scheme"]').click();
    expect(message).toContain(text);
    await expect(page.locator("#p2")).toHaveClass(/active/);
  });
}

test("un inicio posterior a un seguimiento abandonado usa su propio peso y no arrastra dosis", async ({ page }) => {
  const records = [];
  await page.route("https://script.google.com/**", (route) => {
    records.push(route.request().postDataJSON());
    return route.fulfill({ status: 200, body: "{}" });
  });
  await page.goto(LOCAL_URL);
  await page.locator('#p0 [data-action="navigate"]').click();
  await page.locator('#p1 [data-action="navigate"][data-page="2"]').click();
  await page.locator('#p2 [data-page="35"]').click();
  await page.locator('[data-action="prepare-followup"]').click();
  await page.locator("#peso-seguimiento").fill("120");
  await page.locator(".ay").first().fill("60");
  await page.locator('#p4 [data-page="35"]').click();
  await page.locator('#p35 [data-page="2"]').click();
  await page.locator('[data-action="show-initial-criteria"]').click();
  await completeInitiation(page, { weight: "70" });
  await openDocumentStep(page);
  await page.locator("#nombre-paciente").fill("Paciente Sintético");
  await page.locator("#fecha-nacimiento-paciente").fill("1960-01-01");
  await page.locator('#p6 [data-document-type="inicio"]').click();
  await expect.poll(() => records.length).toBe(1);
  expect(records[0].weightKg).toBe(70);
  expect(records[0].fastingValues).toEqual([]);
  expect(records[0].hypoglycemia70).toBe(false);
  expect(records[0].finalDosePerKg).toBeCloseTo(0.1, 5);
});

test("una emergencia de inicio no muestra dosis de un cálculo anterior", async ({ page }) => {
  await page.goto("/");
  await openInitiation(page);
  await page.evaluate(() => window.InsulogRuntime.state.patch({ am: 20, pm: 18, amActual: 20, pmActual: 18 }));
  await page.locator('[data-value^="Sospecha de cetosis"]').click();
  await page.locator('[data-action="define-initial-scheme"]').click();
  await page.locator("#best-review-modify").click();
  await expect(page.locator("#best-final-am")).toHaveValue("0");
  await expect(page.locator("#best-final-pm")).toHaveValue("0");
});

test("rechaza identidades que el bridge descartaría en silencio", async ({ page }) => {
  await page.goto("/");
  await openInitiation(page);
  await completeInitiation(page);
  await openDocumentStep(page);
  const messages = [];
  page.on("dialog", (dialog) => { messages.push(dialog.message()); return dialog.accept(); });
  await page.locator("#nombre-paciente").fill("AB");
  await page.locator("#fecha-nacimiento-paciente").fill("1960-01-01");
  await page.locator('#p6 [data-document-type="inicio"]').click();
  await page.locator("#nombre-paciente").fill("Paciente Sintético");
  await page.locator("#fecha-nacimiento-paciente").fill("2999-01-01");
  await page.locator('#p6 [data-document-type="inicio"]').click();
  expect(messages[0]).toContain("nombre completo");
  expect(messages[1]).toContain("fecha de nacimiento válida");
  await expect(page.locator("#p6")).toHaveClass(/active/);
});

test("un reintento fallido conserva todos los registros pendientes", async ({ page }) => {
  let online = false;
  const sent = [];
  await page.route("https://script.google.com/**", (route) => {
    if (!online) return route.abort();
    sent.push(route.request().postDataJSON().patientName);
    return route.fulfill({ status: 200, body: "{}" });
  });
  await page.goto(LOCAL_URL);
  await openInitiation(page);
  await completeInitiation(page);
  await openDocumentStep(page);
  const names = ["Paciente Uno", "Paciente Dos", "Paciente Tres"];
  const pending = () => page.evaluate(() => window.InsulogPhase6BDocumentSync.driveStatus().transientPending);
  for (const [index, name] of names.entries()) {
    await page.locator("#nombre-paciente").fill(name);
    await page.locator("#fecha-nacimiento-paciente").fill("1960-01-01");
    await page.locator('#p6 [data-document-type="inicio"]').click();
    await expect.poll(pending).toBe(index + 1);
    await page.locator('[data-action="back-document"]').click();
  }
  await page.evaluate(() => window.InsulogPhase6BDocumentSync.flushDrive());
  expect(await pending()).toBe(3);
  online = true;
  await page.evaluate(() => window.InsulogPhase6BDocumentSync.flushDrive());
  expect(await pending()).toBe(0);
  expect(sent).toEqual(names);
});

test("en producción un enlace no puede desviar los registros a otro script", async ({ page }) => {
  const origin = "https://solrac031ch-prog.github.io";
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json" };
  await page.route(`${origin}/**`, (route) => {
    const name = new URL(route.request().url()).pathname.replace("/insulog-aps/", "") || "index.html";
    return route.fulfill({ body: fs.readFileSync(path.join(ROOT, name)), contentType: types[path.extname(name)] });
  });
  await page.addInitScript((endpoint) => localStorage.setItem("insulog.drive.bridge.endpoint.v1", endpoint), TEST_ENDPOINT);
  await page.goto(`${origin}/insulog-aps/?driveEndpoint=${encodeURIComponent(TEST_ENDPOINT)}`);
  const result = await page.evaluate(() => ({
    production: window.InsulogPhase6BDocumentSync.driveStatus().automaticProductionEndpoint,
    stored: localStorage.getItem("insulog.drive.bridge.endpoint.v1")
  }));
  expect(result).toEqual({ production: true, stored: null });
});

test("los nombres de Farmacia Popular se muestran como texto", async ({ page }) => {
  await page.route("**/data/farmacia-cerro-navia.json*", (route) => route.fulfill({
    json: { status: "ok", updated_at: new Date().toISOString(), medications: { metformina500: { matches: [{ product: "<img src=x onerror=window.__xss=1>", price: 1000, stock: 2, botica: "<b>B</b>" }] } } }
  }));
  await page.goto("/");
  await page.locator('#p0 [data-action="navigate"]').click();
  await page.locator('#p1 [data-action="navigate"][data-page="2"]').click();
  await page.locator('#p2 [data-page="35"]').click();
  await page.locator('#p35 [data-med-key="metformina500"]').check();
  const panel = page.locator("#p35 .farmacia-popular-ok");
  await expect(panel).toContainText("<img src=x");
  await expect(panel.locator("img")).toHaveCount(0);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
});

test("en local sin destino de prueba nunca se usa la planilla de producción", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("insulog.drive.bridge.endpoint.v1"));
  await page.goto("/");
  const status = await page.evaluate(() => window.InsulogPhase6BDocumentSync.driveStatus());
  expect(status.configured).toBe(false);
  expect(status.automaticProductionEndpoint).toBe(false);
});

async function openFollowup(page, { weight = "70", url = "/" } = {}) {
  await page.goto(url);
  await page.locator('#p0 [data-action="navigate"]').click();
  await page.locator('#p1 [data-action="navigate"][data-page="2"]').click();
  await page.locator('#p2 [data-page="35"]').click();
  await page.locator('[data-action="prepare-followup"]').click();
  await page.locator("#peso-seguimiento").fill(weight);
  await page.locator("#tipo-esquema").selectOption("pm");
  await page.locator("#pm-actual").fill("20");
}

async function fillFasting(page, value) {
  for (let index = 0; index < 3; index += 1) await page.locator("#tabla-seguimiento .ay").nth(index).fill(value);
}

for (const weight of ["7", "700"]) {
  test(`un peso de ${weight} kg se rechaza sin recortarlo ni calcular`, async ({ page }) => {
    await openFollowup(page, { weight });
    await fillFasting(page, "160");
    await expect(page.locator("#peso-seguimiento")).toHaveValue(weight);
    let message = "";
    page.once("dialog", (dialog) => { message = dialog.message(); return dialog.accept(); });
    await page.locator("#ajustar-seguimiento-btn").click();
    expect(message).toContain("entre 30 y 300 kg");
    await expect(page.locator("#p4")).toHaveClass(/active/);
  });
}

test("un peso poco habitual exige confirmación y permite continuar", async ({ page }) => {
  await openFollowup(page, { weight: "36" });
  await fillFasting(page, "160");
  page.once("dialog", (dialog) => { expect(dialog.type()).toBe("confirm"); return dialog.dismiss(); });
  await page.locator("#ajustar-seguimiento-btn").click();
  await expect(page.locator("#p4")).toHaveClass(/active/);
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#ajustar-seguimiento-btn").click();
  await expect(page.locator("#p4")).not.toHaveClass(/active/);
});

for (const fasting of ["", "160"]) {
  test(`hipoglicemia nivel 3 sin glicemia medida se registra (HGT: ${fasting || "ninguno"})`, async ({ page }) => {
    const records = [];
    await page.route("https://script.google.com/**", (route) => {
      records.push(route.request().postDataJSON());
      return route.fulfill({ status: 200, body: "{}" });
    });
    await openFollowup(page, { url: LOCAL_URL });
    if (fasting) await fillFasting(page, fasting);
    await page.locator("#hipo3-sin-medicion").click();
    // Con la revisión abierta, el ajuste automático habitual no puede ejecutarse.
    await page.locator("#ajustar-seguimiento-btn").click();
    await expect(page.locator("#p4")).toHaveClass(/active/);
    await page.locator("#hipo3-momento").selectOption("fasting");
    await page.locator("#hipo3-causa").selectOption("none");
    await page.locator("#hipo3-neuro").selectOption("no");
    await page.locator("#hipo3-continuar").click();
    await expect(page.locator("#p5")).toHaveClass(/active/);
    await expect(page.locator("#nota-clinica")).toContainText("sin valor <70 mg/dL registrado");
    await expect(page.locator("#nota-clinica")).toContainText("PM 16 UI");
    await openDocumentStep(page);
    await page.locator("#nombre-paciente").fill("Paciente ficticio");
    await page.locator("#fecha-nacimiento-paciente").fill("1960-05-12");
    await page.locator('#p6 [data-action="show-document"][data-document-type="seguimiento"]').click();
    await expect.poll(() => records.length).toBe(1);
    expect(records[0]).toMatchObject({ hypoglycemiaLevel3: true, hypoglycemia70: false, lowestGlucose: fasting ? 160 : null, finalPm: 16 });
  });
}

test("descartar el nivel 3 sin medición vuelve al ajuste habitual", async ({ page }) => {
  await openFollowup(page);
  await fillFasting(page, "160");
  await page.locator("#hipo3-sin-medicion").click();
  await page.locator("#hipo-sin-ayuda").click();
  await expect(page.locator("#p5")).toHaveClass(/active/);
  await expect(page.locator("#nota-clinica")).not.toContainText("NIVEL 3");
});
