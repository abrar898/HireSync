/**
 * Runs interview code in the browser, off the main thread.
 *
 * - JavaScript / TypeScript: a throwaway Web Worker per run, killed on timeout.
 *   TypeScript is stripped to JavaScript with sucrase first (no type checking).
 * - Python: Pyodide (CPython compiled to WebAssembly), loaded from the CDN on
 *   first use and kept warm in its own worker. A timeout kills and reloads it.
 *
 * Nothing runs on the server, so there's no code-execution attack surface to
 * host. The worker has no access to the page, its DOM or localStorage.
 */
import type { RunResult } from '@/types';

const JS_TIMEOUT_MS = 8000;
const PY_TIMEOUT_MS = 15000;
const PY_LOAD_TIMEOUT_MS = 90000;
const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
const MAX_OUTPUT = 20000;

export const BROWSER_LANGUAGES = ['javascript', 'typescript', 'python'];

const JS_WORKER = `
const fmt = (v) => {
  if (typeof v === 'string') return v;
  if (v === undefined) return 'undefined';
  if (typeof v === 'function') return '[Function ' + (v.name || 'anonymous') + ']';
  if (typeof v === 'bigint') return v + 'n';
  if (v instanceof Error) return v.stack || String(v);
  if (v instanceof Map) return 'Map(' + v.size + ') ' + JSON.stringify([...v]);
  if (v instanceof Set) return 'Set(' + v.size + ') ' + JSON.stringify([...v]);
  try { return JSON.stringify(v); } catch { return String(v); }
};
self.onmessage = async (e) => {
  const out = [], err = [];
  const line = (arr) => (...a) => arr.push(a.map(fmt).join(' '));
  self.console = { log: line(out), info: line(out), debug: line(out), table: line(out), dir: line(out), warn: line(err), error: line(err) };
  const t0 = performance.now();
  let exitCode = 0;
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    await new AsyncFunction('"use strict";\\n' + e.data.code)();
    await new Promise((r) => setTimeout(r, 25));
  } catch (error) {
    err.push(error && error.stack ? String(error.stack).split('\\n').slice(0, 4).join('\\n') : String(error));
    exitCode = 1;
  }
  self.postMessage({ stdout: out.join('\\n'), stderr: err.join('\\n'), exitCode, executionTimeMs: Math.round(performance.now() - t0) });
};`;

const PY_WORKER = `
importScripts('${PYODIDE_URL}pyodide.js');
let ready = loadPyodide({ indexURL: '${PYODIDE_URL}' }).then((py) => { self.postMessage({ type: 'ready' }); return py; });
self.onmessage = async (e) => {
  const py = await ready;
  const out = [], err = [];
  py.setStdout({ batched: (s) => out.push(s) });
  py.setStderr({ batched: (s) => err.push(s) });
  const ns = py.globals.get('dict')();
  const t0 = performance.now();
  let exitCode = 0;
  try {
    await py.loadPackagesFromImports(e.data.code);
    await py.runPythonAsync(e.data.code, { globals: ns });
  } catch (error) {
    const msg = String(error && error.message || error);
    const lines = msg.split('\\n').filter((l) => !l.includes('/lib/python') && !l.includes('_pyodide'));
    err.push(lines.join('\\n').trim());
    exitCode = 1;
  } finally {
    ns.destroy();
  }
  self.postMessage({ type: 'result', stdout: out.join('\\n'), stderr: err.join('\\n'), exitCode, executionTimeMs: Math.round(performance.now() - t0) });
};`;

const workerUrl = (source: string) => URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
let jsUrl: string | null = null;
let pyUrl: string | null = null;
let pyWorker: Worker | null = null;
let pyReady: Promise<void> | null = null;

const clip = (s: string) => (s.length > MAX_OUTPUT ? s.slice(0, MAX_OUTPUT) + '\n… output truncated' : s);

function finish(r: Omit<RunResult, 'status'> & { status?: RunResult['status'] }): RunResult {
  return { status: r.exitCode === 0 ? 'completed' : 'error', ...r, stdout: clip(r.stdout), stderr: clip(r.stderr) };
}

async function runJs(code: string): Promise<RunResult> {
  jsUrl ??= workerUrl(JS_WORKER);
  const worker = new Worker(jsUrl);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      worker.terminate();
      resolve({ stdout: '', stderr: `Stopped after ${JS_TIMEOUT_MS / 1000}s. Is there an infinite loop?`, exitCode: 124, executionTimeMs: JS_TIMEOUT_MS, status: 'timeout' });
    }, JS_TIMEOUT_MS);
    worker.onmessage = (e) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(finish(e.data));
    };
    worker.onerror = (e) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(finish({ stdout: '', stderr: e.message || 'Worker error', exitCode: 1, executionTimeMs: 0 }));
    };
    worker.postMessage({ code });
  });
}

function startPython(): Promise<void> {
  pyUrl ??= workerUrl(PY_WORKER);
  pyWorker = new Worker(pyUrl);
  const worker = pyWorker;
  pyReady = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Python took too long to load. Check your connection and try again.')), PY_LOAD_TIMEOUT_MS);
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'ready') {
        clearTimeout(timer);
        worker.removeEventListener('message', onMessage);
        resolve();
      }
    };
    worker.addEventListener('message', onMessage);
    worker.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Could not load the Python runtime.'));
    };
  }).catch((error) => {
    pyWorker?.terminate();
    pyWorker = null;
    pyReady = null;
    throw error;
  });
  return pyReady;
}

async function runPython(code: string, onStatus?: (s: string) => void): Promise<RunResult> {
  if (!pyReady) {
    onStatus?.('Loading Python (first run only)…');
    try {
      await startPython();
    } catch (error) {
      return { stdout: '', stderr: (error as Error).message, exitCode: 1, executionTimeMs: 0, status: 'error' };
    }
  } else {
    await pyReady;
  }
  onStatus?.('Running…');
  const worker = pyWorker!;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      worker.terminate();
      pyWorker = null;
      pyReady = null;
      resolve({ stdout: '', stderr: `Stopped after ${PY_TIMEOUT_MS / 1000}s. Is there an infinite loop?`, exitCode: 124, executionTimeMs: PY_TIMEOUT_MS, status: 'timeout' });
    }, PY_TIMEOUT_MS);
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== 'result') return;
      clearTimeout(timer);
      worker.removeEventListener('message', onMessage);
      resolve(finish(e.data));
    };
    worker.addEventListener('message', onMessage);
    worker.postMessage({ code });
  });
}

export async function runCode(language: string, code: string, onStatus?: (s: string) => void): Promise<RunResult> {
  if (language === 'javascript') return runJs(code);
  if (language === 'typescript') {
    try {
      const { transform } = await import('sucrase');
      const js = transform(code, { transforms: ['typescript'], disableESTransforms: true }).code;
      return runJs(js);
    } catch (error) {
      return { stdout: '', stderr: `TypeScript syntax error: ${(error as Error).message}`, exitCode: 1, executionTimeMs: 0, status: 'error' };
    }
  }
  if (language === 'python') return runPython(code, onStatus);
  return {
    stdout: '',
    stderr: `${language} needs the Docker sandbox service, which isn't enabled on this deployment. JavaScript, TypeScript and Python run in your browser.`,
    exitCode: 1,
    executionTimeMs: 0,
    status: 'error',
  };
}
