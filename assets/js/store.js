// Everything this app saves lives in this browser's localStorage under these keys.
export const KEYS = { apiKey: 'grok-career-coach:xai-key', state: 'grok-career-coach:v1' };
const ls = () => { try { return globalThis.localStorage; } catch { return null; } };
export const getKey = () => (ls() && ls().getItem(KEYS.apiKey)) || '';
export const setKey = k => ls() && ls().setItem(KEYS.apiKey, k.trim());
export const forgetKey = () => ls() && ls().removeItem(KEYS.apiKey);
export const looksLikeKey = k => /^xai-[A-Za-z0-9_-]{20,}$/.test(String(k).trim());
export function loadState() { try { return JSON.parse(ls().getItem(KEYS.state)) || {}; } catch { return {}; } }
export function saveState(st) { try { ls().setItem(KEYS.state, JSON.stringify(st)); } catch {} }
// Read-only: Resume Builder's saved resume, if it lives on this same site (bigo47025.github.io).
export function readBuilderResume(key = 'resume-builder:v1') { try { const v = ls().getItem(key); return v ? JSON.parse(v) : null; } catch { return null; } }
