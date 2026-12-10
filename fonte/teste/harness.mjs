// Uso: node teste/harness.mjs  -> carrega os módulos demo em Node (localStorage falso) e expõe api(metodo, caminho, corpo, token)
import { webcrypto } from 'node:crypto';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.window = globalThis; globalThis.window.location = { origin: 'http://demo.local', href: 'http://demo.local/', pathname: '/' };
globalThis.window.fetch = async () => { throw new Error('fetch real'); };
if (!globalThis.btoa) { globalThis.btoa = (s) => Buffer.from(s, 'binary').toString('base64'); globalThis.atob = (s) => Buffer.from(s, 'base64').toString('binary'); }
export const nucleo = await import('../src/demo/nucleo.js');
const idx = await import('../src/demo/index.js'); idx.instalar();
export async function api(metodo, caminho, corpo, token) {
  const r = await window.fetch(caminho, { method: metodo, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  let dados = null; try { dados = await r.clone().json(); } catch { /* sem corpo */ }
  return { status: r.status, dados, resposta: r };
}
export async function login(email) { const r = await api('POST', '/api/auth/login', { email, senha: 'Demo@1234' }); if (r.status !== 200) throw new Error('login falhou ' + JSON.stringify(r)); return r.dados; }
