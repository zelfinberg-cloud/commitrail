import { config } from "./config";
import { openDatabase } from "./database/db";
import { SqliteRepository, type Repository } from "./repository";
import { seedDemo, DEMO_ORG_ID } from "./services/seed";

const g = globalThis as unknown as { __crpRepo?: { path: string; ready: Promise<Repository> } };

/** Process-wide repository. First use migrates the database and seeds the agency demo when empty. */
export function getRepository(): Promise<Repository> {
  const path = config.databasePath;
  if (g.__crpRepo && g.__crpRepo.path === path) return g.__crpRepo.ready;
  const ready = (async () => {
    const repo = new SqliteRepository(openDatabase(path));
    if (config.autoSeed && !repo.getOrganization(DEMO_ORG_ID)) seedDemo(repo);
    return repo as Repository;
  })();
  ready.catch(() => {
    if (g.__crpRepo?.ready === ready) delete g.__crpRepo;
  });
  g.__crpRepo = { path, ready };
  return ready;
}

export { DEMO_ORG_ID };
