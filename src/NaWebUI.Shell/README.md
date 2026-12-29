# NaWebUI.Shell

Direction A classic fixed `100dvh` industrial application shell for Blazor Interactive Server (`net11.0`) and standalone HTML+JS controllers.

## Features

- Fixed `100dvh` CSS Grid (`topbar / sidebar + main / footer`) with independent scrolling inside `.na-shell-main` (`overscroll-behavior: contain`).
- Compact top bar with sidebar toggle (`ti-layout-sidebar-left-collapse` / `ti-layout-sidebar-left-expand`), optional `BrandIconUrl`, `TopBarStats` section outlet, unified `<NaAppearanceMenu />`, `RU/EN` toggle, and `TopBarProfile` section outlet.
- Collapsible left sidebar (`210px` ↔ `48px`) with recursive `<NaNavBranch>` links and `Settings == true` items automatically pinned at the bottom after a divider.
- Fixed footer bar with optional `FooterContent`, `<NaNotificationSlot />`, plus `<NaConfirmDialog />` and `<NaTooltipHost />`.
- Standalone HTTP-safe `na-shell.mjs` helper (`initShell(root, options)`) for persistence and `.na-appearance` Escape/outside-click handling without Blazor.

## Registration

```csharp
builder.Services.AddNaWebUICore();
builder.Services.AddNaWebUIShell(options =>
{
    options.AppName = "My App";
    options.Version = "1.0";
    options.BrandIconUrl = "/brand.svg";
    options.Navigation =
    [
        new NaNavItem("Overview", "/", "home", Exact: true),
        new NaNavItem("Settings", "/settings", "settings", Settings: true),
    ];
});
```

Include the stylesheet after `NaWebUI.Core` CSS files:

```html
<link rel="stylesheet" href="_content/NaWebUI.Shell/css/na-shell.css" />
```
