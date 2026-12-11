# StudyOS React Migration Guide

Checklist for migrating one legacy HTML page into `frontend/react/`:

1. **Add React routes & legacy alias:** In `src/App.jsx`, add `<Route path="/<page>" ... />` and `<Route path="/<page>.html" ... />`, wrapped in `<ProtectedRoute>` or `<PublicOnlyRoute>`.
2. **Flip strangler route flag:** Set `migrated: true` for that page in `src/config/routes.js` so `<AppLink>` and `getRouteHref()` route via React Router automatically.
3. **Switch Express route:** In `backend/server.js`, serve `sendReactApp(res)` for `/<page>` and `/<page>.html` (with `requireAuth` or `redirectIfAuthenticated`) and remove it from `publicHtmlPages` / `protectedHtmlPages`.
4. **Update Vite dev proxy:** Remove `/<page>.html` from `LEGACY_PROXY_PATHS` in `frontend/react/vite.config.js` so Vite serves the live React page instead of proxying to Express.
5. **Reuse shared layout shells:** Wrap top-level pages in `<AppShell activePage="...">` and folder sub-views (`folder`, `folderNotes`, `folderResources`) in `<FolderWorkspaceShell folderId={...} activeTab="...">`.
6. **Use shared UI primitives:** Use `useToast()` (`success`, `error`, `info`), `<PromptDialog>`, `<ModalDialog>`, and `<ConfirmDialog>` instead of ad-hoc DOM modals or `window.alert`/`confirm`/`prompt`.
7. **Standardize API access:** Call `apiRequest` from `src/services/api.js` inside `src/services/*` modules; use raw `fetch` (`credentials: 'same-origin'`) **only** for SSE streams and `FormData`/blob file transfers.
8. **Verify build & links:** Run `npm --prefix frontend/react run build` and test both `:5173` (Vite dev) and `:3000` (built bundle served by Express).
