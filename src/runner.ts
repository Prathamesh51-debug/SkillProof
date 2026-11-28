import { z } from "zod";
import type { CheckCase } from "./curriculum";
import type { RunInput } from "./domain";

const outputsSchema = z
  .array(
    z.union([
      z.strictObject({ value: z.string().max(5000) }),
      z.strictObject({ error: z.string().max(300) }),
    ]),
  )
  .max(30);
function canonical(value: unknown, depth = 0): string {
  if (depth > 20) throw new Error("Output is too deeply nested.");
  if (Array.isArray(value))
    return `[${value.map((v) => canonical(v, depth + 1)).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v, depth + 1)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}
export function checkOutputs(
  raw: unknown,
  cases: CheckCase[],
): RunInput["results"] {
  const outputs = outputsSchema.parse(raw);
  if (outputs.length !== cases.length)
    throw new Error("Incomplete runner output.");
  return outputs.map((out, i) => {
    const c = cases[i]!;
    if ("error" in out)
      return { name: c.name, passed: false, detail: out.error };
    try {
      const value: unknown = JSON.parse(out.value);
      const passed = canonical(value) === canonical(c.expected);
      return {
        name: c.name,
        passed,
        detail: passed
          ? "Matches expected behavior."
          : `Expected ${JSON.stringify(c.expected)}; received ${out.value.slice(0, 200)}.`,
      };
    } catch {
      return {
        name: c.name,
        passed: false,
        detail: "Return a JSON-compatible value with the required shape.",
      };
    }
  });
}

// The learner runs in a separate opaque-origin iframe's disposable worker.
// An authenticated closure-held key distinguishes harness messages from arbitrary postMessage calls.
const bootstrap = `
"use strict";
window.addEventListener('message', function start(e) {
  if(e.source !== parent || !e.ports[0]) return;
  window.removeEventListener('message', start);
  const port = e.ports[0];
  const key = e.data.key;
  const source = '(' + function() {
    "use strict";
    const KEY = __KEY__;
    const send = self.postMessage.bind(self);
    const stringify = JSON.stringify.bind(JSON);
    const MakeFunction = Function;
    const finite = Number.isFinite;
    const array = Array.isArray;
    const create = Object.create;
    const keys = Object.keys;
    const descriptor = Object.getOwnPropertyDescriptor;
    const setPrototype = Object.setPrototypeOf;
    const proto = Object.getPrototypeOf;
    const plain = Object.prototype;
    function clean(value, depth) {
      if(depth > 20) throw new Error('Output too deep.');
      if(value === null || typeof value === 'string' || typeof value === 'boolean') return value;
      if(typeof value === 'number' && finite(value)) return value;
      if(!value || typeof value !== 'object') throw new Error('Return a finite JSON value.');
      if(array(value)) {
        if(value.length > 1000) throw new Error('Output too large.');
        const out = []; setPrototype(out, null);
        for(let i=0;i<value.length;i++) { const d=descriptor(value, String(i)); if(!d || !('value' in d)) throw new Error('Sparse arrays and getters are unsupported.'); out[i]=clean(d.value,depth+1); }
        return out;
      }
      if(proto(value) !== plain && proto(value) !== null) throw new Error('Return a plain object.');
      const names=keys(value); if(names.length>1000) throw new Error('Output too large.');
      const out=create(null);
      for(let i=0;i<names.length;i++) { const d=descriptor(value,names[i]); if(!d || !('value' in d)) throw new Error('Getters are unsupported.'); out[names[i]]=clean(d.value,depth+1); }
      return out;
    }
    let consumed = false;
    self.onmessage = async function(e) {
      if(consumed) return;
      consumed = true;
      self.onmessage = null;
      const data = e.data;
      const outputs = [];
      setPrototype(outputs, null);
      try {
        const solve = new MakeFunction('"use strict";\\n' + data.code + '\\n;return solve;')();
        if(typeof solve !== 'function') throw new Error('Define a function named solve.');
        for(let i=0; i<data.inputs.length; i++) {
          try {
            const result = await solve(data.inputs[i]);
            const value = stringify(clean(result, 0));
            if(typeof value !== 'string' || value.length > 5000) throw new Error('Output must be JSON-compatible and at most 5000 characters.');
            outputs[outputs.length] = { value };
          } catch { outputs[outputs.length] = { error: 'The function threw an error or returned an unsupported value.' }; }
        }
        send({ key: KEY, outputs });
      } catch { send({ key: KEY, error: 'Could not execute this code. Define a valid function named solve.' }); }
    };
  }.toString().replace('__KEY__', JSON.stringify(key)) + ')();';
  const url = URL.createObjectURL(new Blob([source], {type:'text/javascript'}));
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  worker.onmessage = function(e) { if(e.data && e.data.key === key) port.postMessage(e.data); };
  worker.onerror = function() { port.postMessage({key, error:'The isolated runner could not start.'}); };
  worker.postMessage({code:e.data.code, inputs:e.data.inputs});
}, {once:false});
`;

export async function runCode(
  code: string,
  cases: CheckCase[],
  options: { timeout?: number; signal?: AbortSignal } = {},
): Promise<{ results: RunInput["results"]; elapsedMs: number }> {
  if (code.length > 12_000 || cases.length > 30 || !cases.length)
    throw new Error("Challenge exceeds runner limits.");
  options.signal?.throwIfAborted();
  const started = performance.now();
  return new Promise((resolve, reject) => {
    const key = crypto.randomUUID();
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("aria-hidden", "true");
    frame.hidden = true;
    frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none';"><script>${bootstrap}</script>`;
    const channel = new MessageChannel();
    let done = false;
    const cleanup = () => {
      done = true;
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", abort);
      channel.port1.close();
      channel.port2.close();
      frame.remove();
    };
    const fail = (message: string) => {
      if (done) return;
      cleanup();
      resolve({
        results: cases.map((c) => ({
          name: c.name,
          passed: false,
          detail: message,
        })),
        elapsedMs: performance.now() - started,
      });
    };
    const abort = () => {
      if (done) return;
      cleanup();
      reject(new DOMException("Run cancelled.", "AbortError"));
    };
    const timer = setTimeout(
      () =>
        fail(
          "Execution exceeded the time limit. Check for an infinite loop or unresolved promise.",
        ),
      options.timeout ?? 2500,
    );
    options.signal?.addEventListener("abort", abort, { once: true });
    channel.port1.onmessage = (event: MessageEvent<unknown>) => {
      if (done || !event.data || typeof event.data !== "object") return;
      const data = event.data as {
        key?: unknown;
        outputs?: unknown;
        error?: unknown;
      };
      if (data.key !== key) return;
      if (typeof data.error === "string") {
        fail(data.error.slice(0, 300));
        return;
      }
      try {
        const results = checkOutputs(data.outputs, cases);
        cleanup();
        resolve({ results, elapsedMs: performance.now() - started });
      } catch {
        fail("Runner returned invalid results. Try a smaller, plain function.");
      }
    };
    frame.onload = () => {
      if (!done)
        frame.contentWindow!.postMessage(
          { key, code, inputs: cases.map((c) => c.input) },
          "*",
          [channel.port2],
        );
    };
    document.body.append(frame);
  });
}
