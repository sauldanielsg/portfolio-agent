# Portfolio web app

Run from this directory:

```bash
npm install
npm run dev
```

Start FastAPI separately using the commands in the [root README](../../README.md).
Vite proxies `/api` requests to `http://localhost:8000` during development.

## Source layout

- `src/main.tsx`: React entry point.
- `src/app/App.tsx`: navigation, focus, and page composition.
- `src/views/`: chat, resume, and recharging screens.
- `src/hooks/`: chat requests, cooldowns, and profile loading.
- `src/components/`: contact menu and source citations.
- `public/`: files served directly, including the downloadable résumé.
- `src/types/`: shared chat and profile TypeScript contracts.
- `src/styles/`: application and global CSS.
- `src/assets/`: static assets.

## Checks

```bash
npm run build
npm run lint
```

API keys belong in the backend's `.env`, never frontend code or `VITE_` variables.

The public CV is available at `/cv`. Production static hosting should serve
`index.html` for `/cv` and route `/api/*` to FastAPI. Opening or refreshing
the CV fetches the public profile without a chat request.

### Cypress browser checks

From `apps/web`, start Vite on the dedicated test port:

```sh
npm run dev -- --host 127.0.0.1 --port 4173 --strictPort
```

In a second terminal in the same directory run `npm run test:e2e`. Cypress
serves the published profile as a fixture and intercepts chat requests. These
checks need neither FastAPI nor an API key. The PDF download uses the real
frontend asset. The suite covers desktop and phone-width CV visits, contact
links, citations, navigation, visitor cooldown recovery, and daily exhaustion.
