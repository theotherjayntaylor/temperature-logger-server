# Sprout Watch — Frontend

React + TypeScript + Vite + MUI frontend for the greenhouse temperature logger. See the [repo root README](../README.md) for the full setup, including running this alongside the FastAPI backend and adding a language.

## Commands

```powershell
npm install       # once
npm run dev        # dev server at http://localhost:5173, proxies /api to the backend
npm run build      # production build -> ../frontend (served by the backend)
npm run lint       # oxlint
npx tsc --noEmit   # type-check only
```

## Layout

```
src/
  pages/            One component per route (Temperatures, Yearly Trend, Sensor Names, Reset History)
  components/       Shared components (e.g. the header's GreenhouseIcon)
  hooks/            Shared hooks (e.g. useUrlParams, for filters kept in the URL)
  locales/          i18next translation resources (en.json today)
  api.ts            Typed fetch wrappers for the backend's /api/* routes
  theme.ts           MUI theme (dark, blue/grey palette) + shared chart/status colors
  muiLocale.ts       Per-language MUI locale bundles (core components + date pickers + date-fns)
  i18n.ts            react-i18next setup
```
