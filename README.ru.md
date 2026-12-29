# NaWebUI

[English](README.md) · **Русский**

Компактная промышленная библиотека UI-компонентов для **`.NET 11` Blazor Interactive Server** и автономных веб-интерфейсов на чистом **HTML/CSS/ESM** без сборщика — одна дизайн-система, одно zero-dependency JS-ядро и ноль коммерческих UI-зависимостей.

![Обзор NaWebUI Gallery — лента команд, плотная таблица, граф, таймлайн, 14 живых тем, 5-токенная палитра статусов и сворачиваемая шпаргалка](docs/images/overview.png)

## Зачем NaWebUI

- **Два рантайма — один движок.** Все Blazor Razor Class Library оборачивают те же самые модули `core/css/*` и `core/js/*.mjs`, поэтому диспетчерский стенд на ASP.NET Core 11 и встроенная веб-панель контроллера по обычному `http://` выглядят и ведут себя одинаково.
- **Для операторов, а не для лендингов.** Однострочные плотные таблицы (`tabular-nums`, `HH:mm:ss`, фиксированные сетки кнопок), раскладка `100dvh` без прокрутки документа, нулевой сдвиг вёрстки без toast/alert (подтверждения только в `<dialog>`), декларативные `data-tooltip` с отступом `>= 32px` от курсора.
- **4 независимые оси оформления.** **14 тем** (Light / Dark / Seasonal), **3 плотности отступов** (`nano | mini | norm`), **6 масштабов шрифта** (`xs`–`xxl`) и **3 схемы границ панелей** (`compact | rounded | square`) переключаются на лету без потери геометрии.
- **Многоязычность из коробки.** Нейтральные ключи и плоские JSON-словари (`ru`, `en`, `de`, `fr`, `zh` уже в комплекте) синхронизированы между Blazor (`NaUiText` + опциональный `IStringLocalizer`) и автономным ESM (`t()`, `onLocaleChange`).
- **Готово для ИИ-агентов.** Пакет `NaWebUI.Core` упаковывает `docs/llms.txt`, `ARCHITECTURE.md`, `I18N.md` и `ui-principles.md` прямо внутрь `.nupkg` вместе с XML-документацией и попакетными `README.md`. Отдельный MCP-сервер и доступ к GitHub не нужны.
- **Лицензия MIT и полная автономность.** Набор Tabler Icons лежит локально, нет внешних CDN и обязательного npm/webpack.

---

## Компоненты

### Ядро, темы, Shell и Tooltip (`NaWebUI.Core`, `NaWebUI.Tooltip`, `NaWebUI.Shell`)

`NaWebUI.Core` владеет 4-слойной системой CSS-токенов `--na-*` (`примитивы → семантика → темы/плотность → компоненты`), `14` темами (каждая тёмная тема ставит `color-scheme: dark` и визуально разделяет `--na-info-solid` и `--na-accent-solid`), `5`-токенными статусами (`fg`, `bg-subtle`, `border-subtle`, `solid`, `on-solid`), HTTP-safe модулем `na-core.mjs` (без требования `crypto.randomUUID()`), централизованным реестром команд (`NaCommandRegistry` / `na-commands.mjs`), общим контекстным меню (`na-context-menu.mjs`), многоязычным JSON i18n, модальными `<dialog>`-подтверждениями (`NaConfirmService`), слотом уведомлений без сдвига (`NaNotificationSlot`) и встроенной шпаргалкой (`NaHelpDock` / `NaHelpButton`).

`NaWebUI.Tooltip` реализует декларативные подсказки `data-tooltip` в top-layer (`popover="manual"`) с отступом от курсора `>= 32px` и сбросом фокуса. `NaWebUI.Shell` даёт Направление A: фиксированный `100dvh`-каркас со сворачиваемым левым деревом (`210px ↔ 48px`), строкой состояния и разделом `Settings` за разделителем.

> Общие статические ассеты (`na-core.mjs`, `na-dialog.mjs`, `na-commands.mjs`, `na-context-menu.mjs`, `na-diagram-palette.css`) принадлежат **только** `NaWebUI.Core`, чтобы исключить конфликты `MapStaticAssets()` в ASP.NET Core 11.

---

### Лента команд (`NaWebUI.Ribbon`)

Направление B: расширяемая и JSON-сериализуемая лента (`RibbonDocument`) с фиксированной высотой развёрнутой панели (`--na-rk-panel-size`, скачок `0px` даже на пустых вкладках), выравниванием вкладок `Start` / `End`, изолированным слотом `HeaderContent`, явными разрывами столбцов (`StartNewColumn`), делегированием контекстных меню (`Shift+F10` / ПКМ) и автопрокруткой активной вкладки. Контекстные вкладки проецируются прямо из `NaCommandRegistry` (пример ниже на скриншоте графа).

![NaWebUI.Ribbon вкладка Appearance — группировка светлых, тёмных и сезонных тем с вертикальными разделителями, а также отдельные группы плотности, шрифта, схем панелей, подсказок и языка](docs/images/ribbon.png)

---

### Таблица данных (`NaWebUI.Table`)

Плотная однострочная таблица (`<NaDataTable<TItem> />`) для инженерных и диспетчерских панелей: числовые фильтры и диапазоны (`>30`, `10..50`, интервалы длительности), `tabular-nums`, формат `HH:mm:ss` и `yyyy.MM.dd`, ячейка разрешения с центрированным `×` (`NaResolutionCell`), фиксированная CSS Grid-колонка действий (`NaActionGrid` без `flex-wrap`), двухрежимное изменение ширины (`граница` меняет пару, `Shift + граница` — только левую колонку), однокадровый `fitColumns()`, перестановка колонок, общее контекстное меню выбора колонок и сохранение раскладки в `localStorage`. Работает и в Blazor, и в чистом HTML/JS.

![NaWebUI.Table — 32 однострочные записи с фиксированной CSS Grid-колонкой действий, фильтрами в заголовках, выравниванием чисел и ультракомпактной плотностью nano](docs/images/table.png)

---

### Просмотрщик и A/B-сравнение (`NaWebUI.ImageViewer`)

Единый просмотрщик кадров, всегда-сгруппированная лента миниатюр (плоский список = одна группа без заголовка; перегруппировка на лету по `Model`, `Category`, `Status` и т.д.) и синхронное A/B-сравнение в 5 режимах: `Single`, `SideBySide`, `SplitWipe`, `Overlay+Blink`, `Diff`. Поддерживаются `ExactLock` (попиксельно совпадающие варианты обработки) и `CoupledWithTrim` (общий зум/панорама с сохранением относительного смещения и масштаба плюс `Shift`-подгонка второго кадра), кэш с `decode()` и SVG-слой ROI.

![NaWebUI.ImageViewer в тёмной теме — сгруппированная лента миниатюр слева и синхронное сравнение Split Wipe со слоями ROI](docs/images/image-viewer.png)

---

### Интерактивный граф (`NaWebUI.Graph`)

SVG-граф без внешних бандлов: 5 раскладок (`Layered`, `Radial`, `Grouped`, `Circular`, `Elastic`), органические области Чайкина с перетаскиваемыми Crown Pills, расширяемый реестр фигур (`rect`, `ellipse`, `diamond`, `trapezoid`, `pill`) с упорядоченным причаливанием по осям, маршрутизация связей (кривые Безье / прямые / ортогональные) с обходом препятствий, подписи (`Glass` / `Solid` / `Text`), масштабирование толщины линий (`Soft` / `Fixed` / `Zoom`), 1-hop фокус, явное сохранение/сброс раскладки и экспорт `SVG` / `PNG`. Редактор (свободные точки подключения, магнитный снап, `Ctrl+перетаскивание` между областями, рамка выделения `Shift+drag`, групповое перетаскивание) подгружается лениво из `na-graph-editor.mjs` только при `Editable = true`.

![NaWebUI.Graph в теме Emerald — контекстная вкладка ленты, разные формы узлов (pill, rect, trapezoid, diamond, ellipse), области Чайкина и стеклянные подписи связей](docs/images/graph.png)

---

### Таймлайн событий (`NaWebUI.Timeline`)

Многодорожечный DPR-aware Canvas-таймлайн на дереве отрезков `EventIndex`: автоматическая упаковка перекрывающихся интервалов в поддорожки (`sub-lanes`), привязка к ближайшему событию, двухуровневая линейка UTC, навигатор диапазона с 256-биновой гистограммой, точечные маркеры, связи, аннотации и синхронный просмотр связанного кадра в `NaImageViewer`.

![NaWebUI.Timeline в паре с NaImageViewer — дорожки с поддорожками, вертикальный курсор, гистограммный навигатор диапазона и синхронный предпросмотр кадра](docs/images/timeline.png)

---

### Интерактивные справки (`NaWebUI.Guide`)

Структурированные схемы-руководства в два слоя: HTML/CSS Grid карточки + SVG-оверлей на `ResizeObserver`, сохраняющий точную геометрию при смене тем, плотности и масштабирования. Поддерживаются раскладки `Swimlanes` и `Orbit`, расширенная категориальная палитра `16×3` на `color-mix()` (`na-diagram-palette.css`), умный выбор граней и разведение портов без перекрещиваний, проигрывание сценариев («ползучая зебра» с учётом `prefers-reduced-motion`) и фиксированный правый инспектор с кнопками переходов.

![NaWebUI.Guide — 4-шаговая схема Swimlanes из HTML-карточек и SVG-стрелок, активная рамка «ползучая зебра», кнопка проигрывания потока и правый инспектор](docs/images/guide.png)

---

### Автономный режим контроллера (`samples/NaWebUI.ControllerDemo`)

Полноценный стенд на чистом **HTML + CSS + ESM** поверх HTTP, WebSocket и SSE — без Blazor, Vue и сборщика. Напрямую монтирует `core/` по пути `/na/` и показывает работу тех же модулей Shell, Ribbon (экономный и полный варианты), Table, Graph, Timeline и ImageViewer на обычном `http://`.

![NaWebUI.ControllerDemo — автономный дашборд HTML/CSS/ESM поверх HTTP/WS/SSE с живым графом телеметрии, таблицей задач RTOS и эхо-тестерами](docs/images/controller-demo.png)

---

## Состав пакетов

| Пакет | Назначение |
|---|---|
| `NaWebUI.Core` | 4 слоя CSS-токенов, 14 тем, плотности и шрифты, Tabler Icons, `na-core.mjs`, `na-commands.mjs`, `na-context-menu.mjs`, i18n, `<dialog>` confirm, слот уведомлений, шпаргалки и **встроенная папка `docs/*`** |
| `NaWebUI.Tooltip` | Декларативный `<NaTooltipHost />` (`data-tooltip`, отступ `>= 32px`) |
| `NaWebUI.Shell` | Направление A: фиксированный `100dvh` каркас (`<NaAppShell />`, `<NaNavBranch />`) |
| `NaWebUI.Ribbon` | Направление B: лента команд (`<NaRibbon />`, `RibbonDocument`, `StartNewColumn`, ПКМ) |
| `NaWebUI.Table` | Однострочная `<NaDataTable<TItem> />`, `<NaActionGrid />`, `<NaResolutionCell />`, `Shift`-ресайз |
| `NaWebUI.ImageViewer` | Группированная галерея и 5-режимное A/B-сравнение `<NaImageViewer />` / `<NaImageViewerDialog />` |
| `NaWebUI.Timeline` | Canvas-таймлайн `<NaTimeline />` с `EventIndex` и навигатором по гистограмме |
| `NaWebUI.Graph` | SVG-граф `<NaGraph />` с реестром фигур, областями Чайкина и ленивым редактором |
| `NaWebUI.Guide` | Двухслойные интерактивные справки (`<NaGuide />`, валидатор, палитра `16×3`) |

## Быстрый старт

### 1. Blazor Interactive Server (`.NET 11`)

```csharp
builder.Services.AddNaWebUICore(options =>
{
    options.StoragePrefix = "myapp.ui";
    options.DefaultTheme = "cream";
    options.DefaultDensity = NaDensity.Nano;
});
```

```html
<link rel="stylesheet" href="_content/NaWebUI.Core/icons/tabler-icons.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-primitives.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-semantic.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-themes.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-density.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-base.css" />
```

### 2. Автономный HTML / ESM (без сборщика)

Раздайте `core/` как статику (например, по `/na/`) и импортируйте модули напрямую:

```js
import { createAppearanceController, loadI18nJson, t } from "/na/js/na-core.mjs";
import { initTooltips } from "/na/js/na-tooltip.mjs";
import { attachTable } from "/na/js/na-table.mjs";
```

### 3. Сборка, тесты и запуск демо

```powershell
# Синхронизация core/ в wwwroot RCL-пакетов (общие файлы принадлежат только NaWebUI.Core)
pwsh -NoProfile -ExecutionPolicy Bypass -File tools/Sync-CoreAssets.ps1

# Сборка и модульные тесты (xUnit + node --test + паритет i18n + синхронизация ассетов)
dotnet build NaWebUI.slnx
dotnet test tests/NaWebUI.Tests/NaWebUI.Tests.csproj

# Браузерные smoke-тесты Playwright
dotnet test tests/NaWebUI.BrowserTests/NaWebUI.BrowserTests.csproj

# Витрина Blazor Interactive Server (http://127.0.0.1:5180)
dotnet run --project samples/NaWebUI.Gallery/NaWebUI.Gallery.csproj --urls http://127.0.0.1:5180

# Автономное контроллерное демо HTML/CSS/ESM (http://127.0.0.1:5190)
dotnet run --project samples/NaWebUI.ControllerDemo/NaWebUI.ControllerDemo.csproj --urls http://127.0.0.1:5190
```

## Для ИИ-агентов

При установке пакета `NaWebUI.Core` из NuGet вся документация уже лежит локально в глобальном кэше пакетов — **доступ к GitHub или отдельный MCP-сервер не требуются**:

- `docs/llms.txt` — компактный индекс всех 9 пакетов, CSS-токенов, экспортов JS и контрактов
- `docs/ARCHITECTURE.md` — 4-слойная CSS-система и headless-архитектура
- `docs/I18N.md` — руководство по локализации (нейтральные ключи, плоские JSON-словари, Blazor и чистый JS)
- `docs/ui-principles.md` — правила плотности, иконок, `data-tooltip`, диалогов и таблиц
- Попакетные `README.md` и полная XML-документация (`GenerateDocumentationFile=true`)

Правила для работы внутри самого репозитория — в [AGENTS.md](AGENTS.md).

## Инженерные стандарты и лицензия

- Единая конституция разработки: **[NaDevLaw](https://github.com/NaBrIks/NaDevLaw)**
- Сторонние лицензии: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) (подмножество Tabler Icons, MIT)
- Лицензия: **[MIT](LICENSE)**
