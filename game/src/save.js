// Skyforge Bastion — persistence: the in-progress campaign, best score,
// wins and mute preference live in localStorage. Everything degrades
// gracefully when storage is unavailable (private mode, file://, …).

const RUN_KEY = "skyforge-bastion-run-v1";
const META_KEY = "skyforge-bastion-meta-v1";

function storage() {
  try {
    const probe = "__skyforge_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveRun(run) {
  const store = storage();
  if (!store || !run) return false;
  try {
    store.setItem(RUN_KEY, JSON.stringify(run));
    return true;
  } catch {
    return false;
  }
}

export function loadRun() {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(RUN_KEY);
    if (!raw) return null;
    const run = JSON.parse(raw);
    if (!run || !Array.isArray(run.deck) || !Array.isArray(run.map)) return null;
    return run;
  } catch {
    return null;
  }
}

export function clearRun() {
  const store = storage();
  if (store) store.removeItem(RUN_KEY);
}

export function loadMeta() {
  const fallback = { bestScore: 0, wins: 0, runs: 0, muted: false };
  const store = storage();
  if (!store) return fallback;
  try {
    return { ...fallback, ...JSON.parse(store.getItem(META_KEY) || "{}") };
  } catch {
    return fallback;
  }
}

export function saveMeta(meta) {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(META_KEY, JSON.stringify(meta));
    return true;
  } catch {
    return false;
  }
}

export function recordFinishedRun(meta, score, won) {
  meta.runs += 1;
  if (won) meta.wins += 1;
  if (score > meta.bestScore) meta.bestScore = score;
  saveMeta(meta);
  return meta;
}
