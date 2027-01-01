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

Los e2e (`e2e/`) cubren la landing, `/try`, el registro abierto, las páginas públicas, `/offline` y accesibilidad con axe, en móvil (390×844) y escritorio (1440×900). No usan Supabase ni claves de IA.

GitHub Actions (`.github/workflows/ci.yml`) corre en cada push y pull request: el job `verify` hace `typecheck`, `lint`, `test` y `build`; el job `e2e` instala Chromium y corre Playwright, y sube `playwright-report` si falla.

## Sprint 1 — crecimiento

Cualquiera puede crear su cava. Se puede probar una botella en `/try` antes de registrarse, y la historia se puede compartir como imagen.

### Migraciones

En Supabase → **SQL Editor**, pega cada archivo una vez. Los números del plan original (026–028) quedaron como:

| Archivo | Para qué |
| --- | --- |
| [`supabase/migrations/023_open_club.sql`](supabase/migrations/023_open_club.sql) | Registro sin código obligatorio. El código de invitación es opcional. |
| [`supabase/migrations/024_product_events.sql`](supabase/migrations/024_product_events.sql) | Tabla `product_events` del embudo. |
| [`supabase/migrations/025_try_quota.sql`](supabase/migrations/025_try_quota.sql) | Cupo anónimo de `/try`. |

No ejecutes `015_import_from_old_csv.sql`.

### Variables de entorno

Están en [`.env.example`](.env.example). En Vercel conviene definirlas; si faltan, el código usa un valor fijo.

| Variable | Uso |
| --- | --- |
| `TELEMETRY_SALT` | Hash de IP en `product_events`. |
| `TRY_HASH_SALT` | Hash de IP del cupo de `/try`. |
| `TRY_DAILY_CAP` | Tope global diario de llamadas anónimas. Por defecto 300. |

### Probar `/try`

1. `npm run build && npm run start`
2. Abre [http://localhost:3000/try](http://localhost:3000/try) sin sesión.
3. Debe verse la cava de ejemplo y el botón para fotografiar la etiqueta.
4. Una botella usa el escaneo y la historia. El cupo es de 3 llamadas anónimas por IP y día; la siguiente botella del mismo día responde 429.

El checklist de teléfono está en [`docs/qa-checklist.md`](docs/qa-checklist.md). Las metas y el SQL del embudo están en [`docs/sprint-1-metrics.md`](docs/sprint-1-metrics.md) y [`docs/analytics.md`](docs/analytics.md).

## Avisos push

Sin correo semanal: el aviso llega al teléfono cuando una botella entra en pico o está en su punto.

1. En Supabase → **SQL Editor**, pega `supabase/migrations/028_push_alerts.sql`.
2. Genera las claves: `npx web-push generate-vapid-keys`.
3. En `.env.local` y en Vercel: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:...`), `CRON_SECRET`, `PUSH_TEST_SECRET` y `SUPABASE_SERVICE_ROLE_KEY`.
4. El cron de Vercel llama cada día a `/api/cron/drink-alerts`. En local: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/drink-alerts`.
5. Prueba un aviso: `POST /api/push/test` con el header `x-push-secret` y `{ "userId": "..." }` de una cuenta que ya activó los avisos en Resumen.

Sin la clave pública, Resumen sigue con los avisos locales de siempre.

## Analítica

Eventos del embudo y consultas SQL: [`docs/analytics.md`](docs/analytics.md).

## Compartir cava (link público)

1. En Supabase → **SQL Editor**, ejecuta las migraciones de cava pública / handle (`011_public_cava.sql`, `013_public_handle.sql`, etc.).
2. En la app: **Más → Compartir cava** → activa “Cava pública”, elige un `@handle` y copia el link `/u/tu-handle`.
