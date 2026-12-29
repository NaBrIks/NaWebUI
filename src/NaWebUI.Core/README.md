# NaWebUI.Core

Core design system CSS layers (`--na-*`), 14 built-in themes (Light, Dark, Seasonal), spacing densities (`nano | mini | norm`), font scales (`xs`–`xxl`), panel boundary schemes (`compact | rounded | square`), bundled Tabler Icons subset, HTTP-safe zero-dependency `na-core.mjs`, centralized command registry & context menu, multi-language JSON i18n (`NaUiText` / `NaLocaleCatalog`), modal `<dialog>` confirmation service (`NaConfirmService` / `NaConfirmDialog`), and zero-shift `NaNotificationLog` / `NaNotificationSlot`.

## Registration

```csharp
builder.Services.AddNaWebUICore(options =>
{
    options.StoragePrefix = "myapp.ui";
    options.DefaultTheme = "cream";
    options.DefaultDensity = NaDensity.Nano;
});
```

Include stylesheets in `App.razor` (or load directly from `core/` in standalone HTML/JS apps):

```html
<link rel="stylesheet" href="_content/NaWebUI.Core/icons/tabler-icons.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-primitives.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-semantic.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-themes.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-density.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-base.css" />
```

## Documentation for Developers & AI Agents

This package bundles the full repository documentation inside `docs/` alongside `README.md` and XML documentation comments (`GenerateDocumentationFile=true`):

- `docs/llms.txt` — compact API index of all 9 packages, CSS tokens, and ESM modules
- `docs/ARCHITECTURE.md` — 4-layer CSS design system, headless architecture, and contracts
- `docs/I18N.md` — neutral key + flat JSON dictionary localization guide (Blazor & standalone JS)
- `docs/ui-principles.md` — visual, layout, tooltip, dialog, and table density rules
