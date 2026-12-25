# Repository Working Agreement

## Mandatory frontend design standard

All changes under `frontend/src/**` (new pages, components, restyles, theme tweaks,
icons, layout or responsive work) **MUST** follow the project's frontend design
standard: [`frontend/DESIGN_SYSTEM.md`](frontend/DESIGN_SYSTEM.md).

Before touching frontend UI:

1. Read `frontend/DESIGN_SYSTEM.md` and the relevant feature spec under `specs/`.
2. Reuse the documented sky–violet theme, slate surfaces, Hero, card, button,
   form, navigation and workspace patterns — do not introduce one-off colors,
   fonts, gradients or shadow styles.
3. If a new token/pattern is genuinely required, update
   `frontend/DESIGN_SYSTEM.md` and `specs/028-frontend-design-system/spec.md`
   in the same change (bump the guide version and record the reason).
4. Brand assets under `brand/` and `frontend/public/` follow
   [`brand/README.md`](brand/README.md); never recolor or redraw the logo mark
   without updating the brand specification.
5. Before handing off frontend work, run:
   - `cd frontend && pnpm exec tsc --noEmit`
   - `cd frontend && pnpm exec eslint <changed files>`
   - `cd frontend && pnpm exec vitest run`
   - `cd frontend && pnpm build`
   and review the UI in both light and dark mode plus desktop and narrow viewports.
   If an API/backend is changed, also run backend pytest, ruff and mypy.

## Project conventions

- Local-first: all user data stays in local `data/` / `vault/`; no telemetry.
- Spec-driven: behavior changes need an updated/created spec in `specs/NNN-*/`
  with acceptance criteria; PR descriptions link the spec and AC IDs.
- Commit messages use English; user-facing copy is Chinese-first.
- Use `components/Icon.tsx` for UI icons; do not add emoji icons or icon fonts.
