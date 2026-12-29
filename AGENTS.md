# AGENTS.md — Instructions for AI Agents in NaWebUI

This repository follows the shared engineering constitution published at **[NaDevLaw](https://github.com/NaBrIks/NaDevLaw)** (`00_CORE_INVARIANTS.md` and domain rules). Rules are not duplicated here — read them directly from `NaDevLaw`.

## Project Documentation (read before editing)

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — 4-layer `--na-*` CSS architecture, headless mechanics, and component contracts
- [docs/I18N.md](docs/I18N.md) — neutral key + flat JSON dictionary localization (Blazor Server & standalone ESM)
- [docs/ui-principles.md](docs/ui-principles.md) — UI density, icons, `data-tooltip`, zero-shift dialogs, and tables
- [docs/llms.txt](docs/llms.txt) — compact API index for all 9 NuGet packages and `core/js/*.mjs` modules

## Repository-Specific Notes

- Machine-local paths, consumer registries, and corporate NuGet publish scripts live in a separate sibling contour outside this repository — never commit them here.
- Keep shared static assets owned solely by `src/NaWebUI.Core/wwwroot/` via `tools/Sync-CoreAssets.ps1` (required for ASP.NET Core 11 `MapStaticAssets()` compatibility).
- Run `dotnet test tests/NaWebUI.Tests/NaWebUI.Tests.csproj` (includes `node --test`, i18n parity, and core asset sync checks) and `tests/NaWebUI.BrowserTests` when changing UI.
