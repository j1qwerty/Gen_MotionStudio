import { chromium } from "playwright-core";

const base = process.env.MOTIONSTUDIO_SMOKE_URL || "http://127.0.0.1:5196";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [],
  consoleErrors = [],
  failures = [],
  apiErrors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
page.on("requestfailed", (r) =>
  failures.push({ url: r.url(), error: r.failure()?.errorText }),
);
page.on("response", (r) => {
  if (r.url().includes("/api/") && r.status() >= 400)
    apiErrors.push({ url: new URL(r.url()).pathname, status: r.status() });
});
const get = async (p) => {
  const r = await page.request.get(`http://127.0.0.1:8896/api/${p}`);
  if (!r.ok()) throw Error(`${p}: ${r.status()}`);
  return r.json();
};
const snap = async (name) => {
  await page.screenshot({ path: `data/qa/${name}`, fullPage: true });
};
try {
  const [health, schema, projects, elements, config] = await Promise.all(
    ["health", "schema", "projects", "elements", "ai/config"].map(get),
  );
  if (
    !Array.isArray(projects) ||
    !Array.isArray(elements) ||
    !Array.isArray(config.stages)
  )
    throw Error("API list/config shape mismatch");
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page
    .locator(".stage canvas")
    .first()
    .waitFor({ state: "visible", timeout: 60000 });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".stage canvas")].some(
        (c) => c.width > 0 && c.height > 0,
      ),
    null,
    { timeout: 60000 },
  );
  await page.waitForTimeout(1200);
  const canvasCount = await page.locator("canvas").count();
  if (!canvasCount) throw Error("No rendered canvas found");
  await snap("studio-1440x900.png");
  await page.setViewportSize({ width: 1280, height: 720 });
  await snap("studio-1280x720.png");
  const time = page.locator(".timecode").first(),
    before = await time.innerText();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForTimeout(800);
  const after = await time.innerText();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Motion Code", exact: true }).click();
  await page.waitForTimeout(500);
  const codeVisible = (await page.locator("textarea, .cm-content").count()) > 0;
  for (const name of [
    "Scenes and templates",
    "Characters",
    "Animations",
    "Effects",
    "Backgrounds",
    "Art styles",
    "Palettes",
    "Sounds",
    "Dialogue",
    "Snippets",
    "Media",
  ]) {
    const b = page.getByTitle(name).first();
    if (await b.count()) await b.click();
    const dialog = page.locator("dialog[open]");
    if (await dialog.count()) {
      const close = dialog.getByRole("button", { name: /Close/ });
      if (await close.count()) await close.first().click();
      else await page.keyboard.press("Escape");
    }
    await page.waitForTimeout(250);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByTitle("Characters").click();
  await page
    .locator(".lib-preview-canvas")
    .waitFor({ state: "visible", timeout: 60000 });
  await page
    .locator(".lib-thumb canvas")
    .first()
    .waitFor({ state: "visible", timeout: 60000 });
  await page.waitForTimeout(1000);
  await snap("characters-1440x900.png");
  const thumbnailCount = await page.locator(".lib-thumb canvas").count();
  await page.getByRole("button", { name: "Automate", exact: true }).click();
  await page.waitForTimeout(600);
  await snap("automate-1440x900.png");
  // Keep edits inside this browser session. All validation/preview calls still hit v1.
  let saved;
  await page.route("**/api/projects**", async (route) => {
    const req = route.request();
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method()))
      return route.continue();
    saved = req.postDataJSON();
    await route.fulfill({ json: saved });
  });
  await page.locator('.rail [title="Characters"]').click();
  await page.locator(".lib-card.selected").waitFor();
  const name = await page.locator(".lib-card.selected strong").innerText();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  await page.locator('.rail [title="Characters"]').click();
  await page.locator(".lib-card.selected").waitFor();
  await page.getByRole("button", { name: "Insert in studio" }).click();
  await page.locator(".stage canvas").first().waitFor();
  for (let n = 0; n < 100 && !saved; n++) await page.waitForTimeout(100);
  const inserted = saved?.scenes[0].layers.at(-1);
  if (inserted?.name !== name || !inserted?.origin)
    throw Error(
      "Failed to insert " + name + " and autosave its library origin",
    );
  await page.getByRole("button", { name: "Motion Code", exact: true }).click();
  const editor = page.locator(".workbench");
  const validate = editor.getByRole("button", { name: "Validate & preview" });
  await editor.getByRole("button", { name: "JSON", exact: true }).click();
  await editor.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("{");
  await validate.click();
  await editor.locator(".error").waitFor();
  await editor.getByRole("button", { name: "Python", exact: true }).click();
  await validate.click();
  await editor.locator(".review").waitFor({ timeout: 60000 });
  console.log(
    "Character insertion, intercepted autosave, invalid JSON rejection and Python frame preview passed.",
  );
  await page.getByRole("button", { name: "Automate", exact: true }).click();
  const masterCode =
    "def draw(canvas, t, progress, scene, api):\n    api.clear('#332152')\n    api.circle(100 + 500 * progress, 200, 90, '#f9c576')";
  await page
    .getByPlaceholder("Paste the returned program here…")
    .fill(masterCode);
  await page.getByRole("button", { name: "Validate & preview" }).click();
  await page.locator(".auto-mid .review").waitFor({ timeout: 60000 });
  if ((await page.locator(".auto-mid .review details").count()) !== 4)
    throw Error("Whole-video review is missing scenes");
  await page.locator(".auto-mid .review details input").first().uncheck();
  const old = saved;
  await page.getByRole("button", { name: "Apply selected" }).click();
  for (let n = 0; n < 100 && saved === old; n++) await page.waitForTimeout(100);
  if (
    saved === old ||
    old.scenes[0].code !== saved.scenes[0].code ||
    saved.scenes.slice(1).some((scene) => scene.code !== masterCode)
  )
    throw Error("Selective automation changed the wrong scenes");
  await page.locator('.rail [title="Palettes"]').click();
  await page.locator(".lib-head-actions .lib-primary").click();
  await page.locator(".lib-palette .lib-swatches i").first().waitFor();
  await page.locator(".lib-preview-canvas canvas").waitFor();
  await page.getByRole("button", { name: "Prompt & AI" }).click();
  await page.waitForFunction(
    () =>
      document
        .querySelector(".lib-prompt textarea")
        ?.value.includes("Professor Alden") ||
      document
        .querySelector(".lib-prompt textarea")
        ?.value.includes("Mountain range"),
  );
  console.log(
    "Whole-video validation, selective apply, new palette preview and prompt context passed.",
  );
  const wavResponse = await page.request.post(
    "http://127.0.0.1:8896/api/score",
    {
      data: {
        id: "smoke",
        name: "Smoke score",
        kind: "music",
        src: "",
        scene: "",
        start: 0,
        trim: 0,
        duration: 1,
        volume: 0.1,
        fade: 0,
        loop: false,
        muted: false,
        prompt: {},
        code: "def score(cue, api):\n    api.note(0, .1, 440, .1)",
      },
    },
  );
  const wavBytes = (await wavResponse.body()).byteLength;
  if (
    !wavResponse.ok() ||
    !wavBytes ||
    !codeVisible ||
    before === after ||
    !thumbnailCount
  )
    throw Error(
      `Smoke assertions failed: score=${wavResponse.status()} bytes=${wavBytes} codeVisible=${codeVisible} playbackChanged=${before !== after} thumbs=${thumbnailCount}`,
    );
  console.log(
    JSON.stringify(
      {
        ok: true,
        health: { ffmpeg: health.ffmpeg, voices: health.voices?.length ?? 0 },
        schema: schema.title,
        counts: { projects: projects.length, elements: elements.length },
        ai: {
          providers: config.providers.length,
          tools: config.tools?.length ?? 0,
          stages: config.stages.length,
        },
        canvasCount,
        thumbnailCount,
        playback: { before, after, changed: before !== after },
        codeVisible,
        score: { status: wavResponse.status(), bytes: wavBytes },
        errors,
        consoleErrors,
        failures,
        apiErrors,
      },
      null,
      2,
    ),
  );
  if (errors.length || apiErrors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
