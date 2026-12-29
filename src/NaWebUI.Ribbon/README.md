# NaWebUI.Ribbon

Direction B composable command ribbon for Blazor Interactive Server (`net11.0`) and standalone HTML+JS controller UIs.

## Features

- JSON-serializable `RibbonDocument` using `JavaScriptEncoder.Create(UnicodeRanges.All)` so Cyrillic and international captions round-trip cleanly without `\uXXXX` escaping.
- Fixed expanded top ribbon panel height (`--na-rk-panel-size: 92px`), keeping workspace layout shift at `0px` even on an empty tab.
- Start/End tab alignment (horizontal and vertical orientations), `HeaderContent` slot isolated from keyboard tab navigation (`data-na-rk-header`), and `ShowLabel` toggle per action or placement.
- Control kinds: `Button`, `Toggle`, `TextInput`, `NumberInput`, `Select`, `Choice`, `Separator`, and `Status`.
- Pure functional layout editor (`RibbonEditor`, `RibbonEditPolicy`, `RibbonEditorSession`) and serialized command dispatcher (`RibbonCommandDispatcher`).
- Delegated host context menus (`HandlesContextMenu` / `ContextMenuRequested`), drag-and-drop editing, and active-tab auto-reveal with panel scroll reset via `na-ribbon.mjs`.
- Standalone renderer `mountStandaloneRibbon(container, config)` for zero-dependency HTML+JS pages.

## Usage

Include the stylesheet after `NaWebUI.Core` CSS files:

```html
<link rel="stylesheet" href="_content/NaWebUI.Ribbon/css/na-ribbon.css" />
```

```razor
<NaRibbon View="@_view"
          ActiveTabId="@_activeTabId"
          ActiveTabChanged="@(id => _activeTabId = id)"
          CommandInvoked="@HandleCommandAsync">
    <HeaderContent>
        <NaAppearanceMenu />
    </HeaderContent>
</NaRibbon>
```
