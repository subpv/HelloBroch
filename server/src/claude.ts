// Claude über das eigene Claude-Abo (wie in Sport): der Server startet das Claude-Code-Programm ("claude -p"),
// angemeldet mit CLAUDE_CODE_OAUTH_TOKEN (einmal am PC mit `claude setup-token` erzeugen). Kein API-Schlüssel nötig.
// Aufrufe laufen nacheinander, damit die Familie nicht gleichzeitig das Limit leerfragt.
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './db.ts';

const env = process.env;
/** claude = echtes Claude, mock = feste Testantworten, off = aus */
export const MODE: 'claude' | 'mock' | 'off' =
  env.HB_CLAUDE === 'mock' ? 'mock' : env.HB_CLAUDE === 'off' ? 'off' : env.HB_CLAUDE === 'claude' || env.CLAUDE_CODE_OAUTH_TOKEN ? 'claude' : 'off';
// Das Claude-Programm ist zu groß fürs Image (eine Datei mit ~300 MB, Cloudflare lässt höchstens 100 MB durch).
// Darum lädt der Server es beim Start selbst nach /data/claude-cli (bleibt über Neustarts erhalten, wird dabei aktualisiert).
const CLI_DIR = path.join(DATA_DIR, 'claude-cli');
const LOCAL_BIN = path.join(CLI_DIR, 'bin', 'claude');
const binPath = () => env.CLAUDE_BIN || (fs.existsSync(LOCAL_BIN) ? LOCAL_BIN : 'claude');
let installing = false;
const MODEL = env.CLAUDE_MODEL ?? 'sonnet'; // "sonnet" ist schnell und schont das Limit; "opus" ist gründlicher
const TIMEOUT = Number(env.CLAUDE_TIMEOUT_MS || 4 * 60_000);

const workDir = path.join(DATA_DIR, 'claude-work'); // leerer Ordner: keine fremden Dateien als Kontext
fs.mkdirSync(workDir, { recursive: true });
// Claude speichert seine Einstellungen unter HOME (im Container /data/home, damit sie Neustarts überleben)
if (MODE === 'claude' && env.HOME) try { fs.mkdirSync(env.HOME, { recursive: true }); } catch { /* egal */ }

/** Claude-Programm nach /data/claude-cli holen bzw. aktualisieren (im Hintergrund). */
export function ensureClaudeCli() {
  if (MODE !== 'claude' || env.CLAUDE_BIN || env.HB_CLAUDE_INSTALL === 'off') return;
  installing = true;
  const fresh = !fs.existsSync(LOCAL_BIN);
  if (fresh) console.log('Claude-Programm wird geladen (einmalig, ca. 300 MB) …');
  const tmpCache = path.join(DATA_DIR, 'tmp-npm-cache');
  execFile('npm', ['install', '-g', '--prefix', CLI_DIR, '--cache', tmpCache, '--no-audit', '--no-fund', '@anthropic-ai/claude-code'],
    { timeout: 15 * 60_000, env: { ...env, DISABLE_AUTOUPDATER: '1' } }, (e, _out, err) => {
      installing = false;
      fs.rm(tmpCache, { recursive: true, force: true }, () => {});
      if (e) {
        console.error('Claude-Programm konnte nicht geladen werden:', (err || e.message).trim().split('\n').pop());
        if (!fs.existsSync(LOCAL_BIN)) state.lastError = 'Das Claude-Programm konnte nicht geladen werden (Internet?). Es wird beim nächsten Neustart erneut versucht.';
      } else {
        if (fresh) console.log('Claude-Programm ist bereit.');
        if (/Claude-Programm/.test(state.lastError)) state.lastError = '';
      }
    });
}

const state = { lastError: '' as string, lastOk: 0, limitedUntil: null as string | null, model: '' as string };

export function claudeStatus() {
  const limited = state.limitedUntil && Date.parse(state.limitedUntil) > Date.now() ? state.limitedUntil : null;
  return {
    mode: MODE, ready: MODE !== 'off' && !limited && !(MODE === 'claude' && installing && binPath() === 'claude'), installing, model: state.model || MODEL || 'Standard',
    lastError: state.lastError || null, lastOk: state.lastOk || null, limitedUntil: limited,
  };
}

export class ClaudeError extends Error {}

let chain: Promise<unknown> = Promise.resolve();
let mockFn: ((system: string, prompt: string) => string) | null = null;
/** Für Tests und HB_CLAUDE=mock: Antworten selbst erzeugen */
export function setMock(fn: (system: string, prompt: string) => string) { mockFn = fn; }

/** Claude fragen (in der Warteschlange). Liefert den Antworttext. */
export function askClaude(system: string, prompt: string): Promise<string> {
  const run = chain.then(() => callOnce(system, prompt));
  chain = run.catch(() => {});
  return run;
}

function callOnce(system: string, prompt: string): Promise<string> {
  if (MODE === 'off') return Promise.reject(new ClaudeError('Claude ist nicht eingerichtet (CLAUDE_CODE_OAUTH_TOKEN fehlt).'));
  const st = claudeStatus();
  if (st.limitedUntil) return Promise.reject(new ClaudeError(`Claude-Limit erreicht. Wieder frei ab ${fmtTime(st.limitedUntil)}.`));
  if (MODE === 'claude' && installing && binPath() === 'claude') return Promise.reject(new ClaudeError('Claude wird gerade eingerichtet (einmalig nach dem Update). Bitte in ein paar Minuten nochmal versuchen.'));
  if (MODE === 'mock') {
    return new Promise((res, rej) => setTimeout(() => {
      try { const out = (mockFn ?? (() => '{}'))(system, prompt); state.lastOk = Date.now(); state.lastError = ''; res(out); } catch (e) { rej(e); }
    }, 300));
  }
  return new Promise((resolve, reject) => {
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--tools', '', '--strict-mcp-config', '--no-session-persistence', '--system-prompt', system];
    if (MODEL) args.push('--model', MODEL);
    const BIN = binPath();
    const child = spawn(BIN, args, { cwd: workDir, env: { ...env, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' }, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill('SIGTERM'); fail('Claude hat zu lange gebraucht. Bitte nochmal versuchen.'); }, TIMEOUT);
    const fail = (msg: string) => { state.lastError = msg; reject(new ClaudeError(msg)); };
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e: any) => { clearTimeout(timer); fail(e.code === 'ENOENT' ? `Das Claude-Programm fehlt im Container („${BIN}“).` : e.message); });
    child.on('close', (code) => {
      clearTimeout(timer);
      const r = readEvents(out);
      if (r && !r.is_error && typeof r.result === 'string') { state.lastOk = Date.now(); state.lastError = ''; return resolve(r.result); }
      const msg = String(r?.result || r?.error || err.trim() || out.trim().split('\n').pop() || `claude endete mit Code ${code}`);
      if (/limit|usage/i.test(msg) && /reach|exceed|hit/i.test(msg)) {
        state.limitedUntil ??= new Date(Date.now() + 60 * 60_000).toISOString();
        return fail(`Claude-Limit erreicht. Wieder frei ab ${fmtTime(state.limitedUntil)}.`);
      }
      if (/log ?in|auth|token|credential|401/i.test(msg)) return fail('Claude ist nicht angemeldet: CLAUDE_CODE_OAUTH_TOKEN prüfen (am PC „claude setup-token“ ausführen).');
      fail(msg.slice(0, 300));
    });
    child.stdin.end(prompt);
  });
}

/** stream-json lesen: Limit-Hinweise merken, das Ergebnis liefern */
export function readEvents(out: string): any {
  let result: any = null;
  for (const line of String(out).split('\n')) {
    const t = line.trim();
    if (!t.startsWith('{')) continue;
    let ev: any;
    try { ev = JSON.parse(t); } catch { continue; }
    if (ev.type === 'system' && ev.model) state.model = String(ev.model);
    const info = ev.rate_limit_info ?? (ev.type === 'rate_limit_event' ? ev : null);
    if (info) {
      const status = info.status ?? info.rate_limit_info?.status;
      const resets = info.resetsAt ?? info.resets_at ?? info.rate_limit_info?.resetsAt;
      if (status === 'rejected' && resets) state.limitedUntil = new Date(typeof resets === 'number' ? resets * 1000 : resets).toISOString();
      else if (status === 'allowed') state.limitedUntil = null;
    }
    if (ev.type === 'result' || (ev.result !== undefined && ev.is_error !== undefined)) result = ev;
  }
  return result;
}

/** Das erste JSON-Objekt aus einer Antwort holen (verträgt ```json und Begleittext) */
export function extractJson(text: string): any {
  const cleaned = text.replace(/```(?:json)?/gi, '');
  const s = cleaned.indexOf('{'), e = cleaned.lastIndexOf('}');
  if (s < 0 || e <= s) throw new ClaudeError('Claude hat keine verwertbare Antwort geschickt. Bitte nochmal versuchen.');
  try { return JSON.parse(cleaned.slice(s, e + 1)); } catch { throw new ClaudeError('Claude hat keine verwertbare Antwort geschickt. Bitte nochmal versuchen.'); }
}

const fmtTime = (iso: string) => new Date(iso).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' });

// ---------- Aufgaben im Hintergrund (Wochenvorschlag dauert 20–90 s; Cloudflare bricht lange Anfragen ab) ----------
type Job = { id: string; kind: string; status: 'running' | 'done' | 'error'; result?: unknown; error?: string; started: number };
const jobs = new Map<string, Job>();
let jobNo = 0;
export function startJob(kind: string, fn: () => Promise<unknown>): Job {
  // Gleiche Aufgabe läuft schon? Dann auf die warten statt doppelt zu fragen
  for (const j of jobs.values()) if (j.kind === kind && j.status === 'running') return j;
  const job: Job = { id: `${Date.now().toString(36)}${(++jobNo).toString(36)}`, kind, status: 'running', started: Date.now() };
  jobs.set(job.id, job);
  fn().then((r) => { job.status = 'done'; job.result = r; }).catch((e) => { job.status = 'error'; job.error = e instanceof Error ? e.message : String(e); if (!(e instanceof ClaudeError)) console.error(e); });
  for (const [id, j] of jobs) if (Date.now() - j.started > 3600_000) jobs.delete(id);
  return job;
}
export const getJob = (id: string) => jobs.get(id);
export const runningJobs = () => [...jobs.values()].filter((j) => j.status === 'running').map((j) => ({ id: j.id, kind: j.kind }));
