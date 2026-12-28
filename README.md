# Cavatale

Tu cava de vinos con historias que abren conversación — Next.js.

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

## Tests y CI

```bash
npm run typecheck    # tsc --noEmit
npm run lint         # eslint (0 errores y 0 warnings)
npm run test         # Vitest: pruebas unitarias en src/**/__tests__
npm run test:watch   # Vitest en modo watch
npm run ci           # typecheck + lint + test + build
```

E2E con Playwright (levanta `npm run start`, así que primero hace falta un build):

```bash
npx playwright install chromium   # una vez
npm run build
npm run test:e2e
```

Los e2e (`e2e/`) cubren la landing, las páginas públicas, `/offline` y accesibilidad con axe, en móvil (390×844) y escritorio (1440×900). No usan Supabase ni claves de IA.

GitHub Actions (`.github/workflows/ci.yml`) corre en cada push y pull request: el job `verify` hace `typecheck`, `lint`, `test` y `build`; el job `e2e` instala Chromium y corre Playwright, y sube `playwright-report` si falla.

## Analítica

Eventos del embudo y consultas SQL: [`docs/analytics.md`](docs/analytics.md).

## Compartir cava (link público)

1. En Supabase → **SQL Editor**, ejecuta las migraciones de cava pública / handle (`011_public_cava.sql`, `013_public_handle.sql`, etc.).
2. En la app: **Más → Compartir cava** → activa “Cava pública”, elige un `@handle` y copia el link `/u/tu-handle`.
