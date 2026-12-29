import type { VerbContext, WebAction, WebClickAction, WebFillAction, WebGotoRaw, WebInspectAction } from "@sageox/attest";

// The driver for (surface "web", module "tasks"): the sample app's task list. Every action
// is a deterministic native one, so no model is used. A click on a control the page lacks
// times out, and its verb then reports what it could not do, which the step's checks read.

const CLICK_TIMEOUT_MS = 3_000;

async function click(ctx: VerbContext, selector: string, label: string): Promise<boolean> {
  const action: WebClickAction = { executor: "web", kind: "click", payload: { selector, timeoutMs: CLICK_TIMEOUT_MS, label } };
  const out = await ctx.dispatch(action);
  return out.status === "completed" && (out.raw as { clicked?: boolean }).clicked === true;
}

async function fill(ctx: VerbContext, selector: string, value: string, label: string): Promise<boolean> {
  const action: WebFillAction = { executor: "web", kind: "fill", payload: { selector, value, timeoutMs: null, label } };
  const out = await ctx.dispatch(action);
  return out.status === "completed" && (out.raw as { filled?: boolean }).filled === true;
}

async function add(ctx: VerbContext, title: string): Promise<boolean> {
  return (await fill(ctx, "#new-task", title, `Type "${title}"`)) && (await click(ctx, "#add", `Add "${title}"`));
}

async function open(ctx: VerbContext): Promise<boolean> {
  const baseUrl = ctx.session.baseUrl;
  if (baseUrl === undefined) throw new Error("session.baseUrl names the staged sample app");
  const goto: WebAction = { executor: "web", kind: "goto", payload: { path: baseUrl, timeoutMs: null, label: "Open the sample app" } };
  const opened = await ctx.dispatch(goto);
  return opened.status === "completed" && (opened.raw as WebGotoRaw).settled;
}

async function inspect<T>(ctx: VerbContext, selector: string, project: string, schema: object, label: string): Promise<T | undefined> {
  const action = {
    executor: "web",
    kind: "inspect",
    payload: { selector, project, schema, highlight: selector, label, timeoutMs: CLICK_TIMEOUT_MS },
  } as WebInspectAction;
  const out = await ctx.dispatch(action);
  return out.status === "completed" ? (out.raw as { data?: T }).data : undefined;
}

export const verbs = {
  async openBoard(ctx: VerbContext): Promise<{ opened: boolean }> {
    return { opened: await open(ctx) };
  },

  async clearDoneOffered(ctx: VerbContext): Promise<{ offered: boolean }> {
    const schema = { type: "object", properties: { text: { type: "string" } }, required: ["text"], additionalProperties: false };
    const seen = await inspect<{ text: string }>(ctx, "#clear-done", "el => ({ text: el.textContent })", schema, "Look for Clear done on the board");
    return { offered: seen?.text === "Clear done" };
  },

  async listWithOneDone(ctx: VerbContext): Promise<{ added: number; markedDone: boolean }> {
    if (!(await open(ctx))) return { added: 0, markedDone: false };
    let added = 0;
    for (const title of ["Write the release notes", "Fix the login bug"]) if (await add(ctx, title)) added++;
    const markedDone = await click(ctx, "#tasks > li:nth-child(1) .done-btn", 'Mark "Write the release notes" done');
    return { added, markedDone };
  },

  async clearDone(ctx: VerbContext): Promise<{ asked: boolean; confirmed: boolean }> {
    const asked = await click(ctx, "#clear-done", "Choose Clear done");
    const confirmed = asked && (await click(ctx, "#confirm-remove", "Answer the confirmation with Remove"));
    return { asked, confirmed };
  },

  async listedTasks(ctx: VerbContext): Promise<{ count: number; done: number; first: string | null }> {
    const schema = {
      type: "object",
      properties: { titles: { type: "array", items: { type: "string" } }, done: { type: "integer" } },
      required: ["titles", "done"],
      additionalProperties: false,
    };
    const project = "el => ({ titles: [...el.querySelectorAll('.task .title')].map((t) => t.textContent), done: el.querySelectorAll('.task.done').length })";
    const seen = await inspect<{ titles: string[]; done: number }>(ctx, "#tasks", project, schema, "Read the tasks the list shows");
    return { count: seen?.titles.length ?? -1, done: seen?.done ?? -1, first: seen?.titles[0] ?? null };
  },
};

export const verbsMeta = {
  openBoard: { title: "Open the board" },
  clearDoneOffered: { title: "Look for Clear done on the board" },
  listWithOneDone: { title: "Start a list with one open task and one done task" },
  clearDone: { title: "Clear the done tasks" },
  listedTasks: { title: "Read the tasks the list shows" },
};
