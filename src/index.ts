// Public library API for @zookanalytics/sprintshow.
//
// The CLI (`sprintshow run|screenshot|assemble|evidence|showcase|lint|surface|provision`)
// is one consumer of this API; the same functions are importable for the seed-test bootstrap (hand
// `captureProof` or `captureScreenshot` a ready page) and for embedding the engine in
// another tool.

// The demo-script grammar: parser, types, and slug helpers.
export * from './demo-script.ts';

// Assembly (frames → mp4) and its manifest types — the agent/MCP `assemble` entrypoint.
export { assembleVideo, baseDuration, type Frame, type Manifest, type AssembleOptions, type AssembleResult } from './assemble.ts';

// The drivers and their result types.
export { captureProof, type CaptureProofOptions, type CaptureResult } from './capture.ts';
export { captureWalkthrough, type CaptureWalkthroughOptions } from './walkthrough.ts';
export { captureScreenshot, captureScreenshots, stepFileName, type CaptureScreenshotOptions, type CaptureScreenshotsOptions, type ScreenshotResult, type ScreenshotsResult } from './screenshot.ts';

// The one-command orchestrators behind `sprintshow run` and `sprintshow screenshot`.
export { runDemo, runScreenshot, type RunDemoOptions, type RunResult, type RunScreenshotOptions, type CaptureMode } from './run.ts';

// The record a capture of a terminal script writes beside each output: where it is, and
// what it holds, the text each picture or video shows and the command its shell ran under.
export { textRecordPath, type TextRecord } from './capture-text.ts';

// The record a run writes beside its screenshots: where it is, and what it holds, each
// step's outcome and checks, what made the PNGs, and how the run reached its app.
export { stepRecordPath, type StepRecord, type StepEntry, type StepOutcome, type Maker } from './step-record.ts';
export { type Checkout, type NoCheckout } from './checkout.ts';

// The linter core + CLI.
export { lintDemo, lintCli, looksLikeDirective, looksLikeAssertion, outputPathFor, type Finding, type Severity, type LintEnv } from './lint.ts';

// Evidence a showcase draws on: what a location holds (readEvidence), which `sprintshow
// evidence` prints, and the one run or capture a location holds (readRunEvidence,
// readCaptureEvidence), which request lint and the showcase read.
export {
  readEvidence,
  readRunEvidence,
  readCaptureEvidence,
  EVIDENCE_KINDS_READ,
  type Evidence,
  type ItemEvidence,
  type ValidationRunEvidence,
  type CaptureEvidence,
  type CaptureStep,
  type StepCounts,
  type EvidenceScenario,
  type EvidenceStep,
  type EvidenceOperation,
  type EvidenceCheck,
  type EvidencePicture,
  type EvidenceNotRun,
  type OutcomeCounts,
  type RunListing,
  type RunListingEntry,
} from './evidence.ts';

// The showcase request, request lint over its evidence, and the showcase made from it.
export { parseRequest, REQUEST_VERSION, type ShowcaseRequest, type Scene, type Side, type RunSide, type CaptureSide, type EvidenceEntry, type ValidationRunEntry, type CaptureEntry, type Absence, type Role } from './showcase-request.ts';
export { lintRequest, lintRequestCli, resolveRequest, type Resolution } from './request-lint.ts';
export { makeShowcase, type ShowcaseOptions, type ShowcaseResult } from './showcase.ts';

// The server seam, and the app an iOS app script drives.
export { ensureServer, ensureIosApp, DEFAULT_PORT, type ServeOptions, type ServerHandle, type Reach, type StartedBy, type FoundWhy } from './server.ts';
export { parseSimulatorUrl, simulatorUrl, SIMULATOR_URL_FORM, type SimulatorApp } from './simulator.ts';

// What `sprintshow provision` installs. `appium`, for an iOS app script: Appium and its
// XCUITest driver (provisionAppium), and then the runner app the driver installs on the
// device, built from the driver's WebDriverAgent (provisionRunnerApp). `ffmpeg`, for a
// video: ffmpeg-static's binary, which npm 12 and later leave out of an install
// (provisionFfmpeg).
export { provisionAppium } from './appium.ts';
export { provisionRunnerApp } from './webdriveragent.ts';
export { provisionFfmpeg } from './ffmpeg.ts';

export { copySamples } from './samples.ts';

// Where this copy of the package keeps the skill an agent follows to make a showcase, which
// `sprintshow skill` prints.
export { skillDir } from './skill.ts';

// Browser primitives for the seed-test bootstrap and custom drivers. A custom driver that
// runs its steps through `runStep` checks each proof as the built-in captures do, and one
// that brings its script up with `openSurface` drives a terminal or iOS app script as they
// do. A page made with `contextOptions` is the device the script names, as theirs is.
export { installPointer, glideAndClick, glideAndType, glideTo, runAction, runStep, checkAssertion, awaitAssertion, chromiumLaunchArgs, connectSurface, openSurface, contextOptions, videoFrame, VIEWPORT, type StepProof, type CheckResult, type CheckOutcome, type Surface, type SurfaceConnection, type OpenSurfaceOptions } from './browser.ts';

// ffmpeg plumbing, for callers assembling audio themselves.
export { ffmpegBin, probeDuration, buildNarration, mixMusicBed, type NarrationSegment, type NarrationTrack } from './ffmpeg.ts';
