// Build a narrow Docker context so local credentials, .env files, and Git data
// cannot enter the CDK assembly or the container build.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const assets = resolve(here, '.assets');
rmSync(assets, { recursive: true, force: true });
const api = resolve(assets, 'api');
mkdirSync(resolve(api, 'apps/api'), { recursive: true });
for (const file of ['pyproject.toml', 'uv.lock', 'README.md']) {
  cpSync(resolve(repo, 'apps/api', file), resolve(api, 'apps/api', file));
}
cpSync(resolve(repo, 'apps/api/src'), resolve(api, 'apps/api/src'), {
  recursive: true, filter: path => !path.includes('__pycache__') && !path.endsWith('.pyc'),
});
cpSync(resolve(here, 'Dockerfile'), resolve(api, 'Dockerfile'));
const profile = resolve(repo, 'profiles/default/profile.json');
cpSync(profile, resolve(api, 'profiles/default/profile.json'));
cpSync(resolve(repo, 'apps/web/dist'), resolve(assets, 'site'), { recursive: true });
// Publish the same explicit fields as FastAPI's public profile contract.
const { profileId, name, headline, summary, experience, skills, education, languages } =
  JSON.parse(readFileSync(profile, 'utf8'));
writeFileSync(resolve(assets, 'site/profile.json'), JSON.stringify({
  profileId, name, headline, summary, experience, skills, education, languages,
}));
