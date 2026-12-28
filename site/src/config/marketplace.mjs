import { readFile } from 'node:fs/promises';

const MARKETPLACE_URL = 'https://raw.githubusercontent.com/novotnyllc/marketplace/main/.claude-plugin/marketplace.json';
let versionsPromise;

function versionsFromCatalog(catalog) {
  const entries = Array.isArray(catalog?.plugins) ? catalog.plugins : [];
  const versions = {};
  for (const entry of entries) {
    if (entry?.name === 'railyard' || entry?.name === 'roundhouse') {
      const version = entry.version || entry.source?.version;
      if (typeof version === 'string' && version.length > 0) versions[entry.name] = version;
    }
  }
  return versions;
}

async function loadCatalog() {
  const catalogPath = process.env.RAILYARD_MARKETPLACE_JSON_PATH;
  try {
    if (catalogPath) return JSON.parse(await readFile(catalogPath, 'utf8'));
    const response = await fetch(MARKETPLACE_URL, { signal: AbortSignal.timeout(1500) });
    if (response.ok) return await response.json();
  } catch {
    // Keep the marketplace link available when the catalog cannot be read.
  }
  return null;
}

export function getMarketplaceVersions() {
  versionsPromise ??= loadCatalog().then(versionsFromCatalog);
  return versionsPromise;
}
