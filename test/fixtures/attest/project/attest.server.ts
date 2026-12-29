import { createAttestApp, webExecutor, webSurface } from "@sageox/attest";
import { shuruProvider } from "@sageox/attest/backends/shuru";

// The Attest project that recorded the runs beside it, of sprintshow's sample app. It
// sits in a checkout of sprintshow, so the sample app it stages into each session is
// that checkout's revision of examples/sample-app/index.html, and the run records the
// checkout's commit. The app is one static file, staged read-only, so a run needs no
// server and no network. Every action is deterministic, so no model or key is used.
const app = createAttestApp({
  project: {
    name: "sample-app-clear-done",
    acceptanceRoot: new URL("./acceptance/", import.meta.url),
    features: "features/**/*.feature",
    businessActions: "business-actions/**/*.md",
    verifications: "verifications/**/*.md",
    compiledRoot: "compiled",
  },
  compiler: {
    excludedTags: [],
    phaseBuckets: { Given: "fast", When: "primary", Then: "verification" },
    ambiguity: "fail",
    requireFreshBeforeExpand: true,
    runSpecVersion: 2,
  },
  personas: "personas.md",
  evidence: { runsRoot: ".attest/runs", cacheRoot: ".attest/cache" },
  session: {
    baseUrl: "file:///fixtures/sample-app/index.html",
    fixtures: [
      { source: new URL("../examples/sample-app/index.html", import.meta.url), location: "/fixtures/sample-app/index.html" },
    ],
  },
});

const web = app.registerSurface(webSurface);
app.registerDrivers({ surface: web, root: new URL("./acceptance/drivers/web/", import.meta.url) });
// The phone profile keeps each picture small enough for the runs to sit in the repository.
app.registerExecutor(webExecutor, { browser: { device: "phone" } });
app.useSessionProvider(shuruProvider({}));

export default app;
