namespace NaWebUI.ImageViewer;

/// <summary>
/// Bilingual (RU/EN) localized text set passed to the <c>na-image-viewer.mjs</c> frontend module.
/// </summary>
public sealed record NaImageViewerText
{
    /// <summary>Label for the "All" flat group when ungrouped.</summary>
    public string AllLabel { get; init; } = "Все";

    /// <summary>Tooltip for toggling the gallery sidebar.</summary>
    public string ToggleStrip { get; init; } = "Показать или скрыть галерею";

    /// <summary>Tooltip for previous image navigation.</summary>
    public string Prev { get; init; } = "Предыдущее изображение (←)";

    /// <summary>Tooltip for next image navigation.</summary>
    public string Next { get; init; } = "Следующее изображение (→)";

    /// <summary>Tooltip for zoom out.</summary>
    public string ZoomOut { get; init; } = "Уменьшить (−)";

    /// <summary>Tooltip for zoom in.</summary>
    public string ZoomIn { get; init; } = "Увеличить (+)";

    /// <summary>Label for the Fit button.</summary>
    public string Fit { get; init; } = "Вписать";

    /// <summary>Tooltip for the Fit button.</summary>
    public string FitTip { get; init; } = "Показать целиком (0)";

    /// <summary>Label for the 1:1 native scale button.</summary>
    public string Native { get; init; } = "1:1";

    /// <summary>Tooltip for the 1:1 native scale button.</summary>
    public string NativeTip { get; init; } = "Один пиксель изображения на пиксель экрана (1)";

    /// <summary>Tooltip for rotating 90 degrees.</summary>
    public string Rotate { get; init; } = "Повернуть на 90°";

    /// <summary>Tooltip for pixelated crisp rendering toggle.</summary>
    public string Pixelated { get; init; } = "Пиксели без сглаживания";

    /// <summary>Tooltip for alpha checkerboard preview toggle.</summary>
    public string Alpha { get; init; } = "Шахматный фон для прозрачности";

    /// <summary>Label for Single mode.</summary>
    public string ModeSingle { get; init; } = "1";

    /// <summary>Tooltip for Single mode.</summary>
    public string ModeSingleTip { get; init; } = "Одно изображение (A)";

    /// <summary>Label for SideBySide mode.</summary>
    public string ModeSideBySide { get; init; } = "A|B";

    /// <summary>Tooltip for SideBySide mode.</summary>
    public string ModeSideBySideTip { get; init; } = "Два изображения рядом";

    /// <summary>Label for SplitWipe mode.</summary>
    public string ModeWipe { get; init; } = "Шторка";

    /// <summary>Tooltip for SplitWipe mode.</summary>
    public string ModeWipeTip { get; init; } = "Разделительная шторка A/B";

    /// <summary>Label for Overlay mode.</summary>
    public string ModeOverlay { get; init; } = "Слой";

    /// <summary>Tooltip for Overlay mode.</summary>
    public string ModeOverlayTip { get; init; } = "Наложение B поверх A с прозрачностью";

    /// <summary>Label for Diff mode.</summary>
    public string ModeDiff { get; init; } = "Разн.";

    /// <summary>Tooltip for Diff mode.</summary>
    public string ModeDiffTip { get; init; } = "Разность пикселей (mix-blend-mode: difference)";

    /// <summary>Label for ExactLock sync mode.</summary>
    public string SyncExact { get; init; } = "1:1";

    /// <summary>Tooltip for ExactLock sync mode.</summary>
    public string SyncExactTip { get; init; } = "Жёсткая синхронизация 1:1 без сдвига";

    /// <summary>Label for CoupledWithTrim sync mode.</summary>
    public string SyncTrim { get; init; } = "Сдвиг";

    /// <summary>Tooltip for CoupledWithTrim sync mode.</summary>
    public string SyncTrimTip { get; init; } = "Связанный масштаб + независимая подгонка (Shift + перетаскивание / колесо / стрелки)";

    /// <summary>Label for the Trim B toggle button.</summary>
    public string TrimB { get; init; } = "Правка B";

    /// <summary>Tooltip for the Trim B toggle button.</summary>
    public string TrimBTip { get; init; } = "Подгонять только B без удержания Shift";

    /// <summary>Tooltip for reset trim button.</summary>
    public string ResetTrim { get; init; } = "Сбросить подгонку (Δ)";

    /// <summary>Tooltip for toggling split-wipe orientation.</summary>
    public string WipeOrient { get; init; } = "Сменить ориентацию шторки";

    /// <summary>Label for Overlay blink button.</summary>
    public string Blink { get; init; } = "Мигнуть";

    /// <summary>Tooltip for Overlay blink button.</summary>
    public string BlinkTip { get; init; } = "Удерживайте для переключения A/B (пробел)";

    /// <summary>Tooltip for list/strip thumbnail mode.</summary>
    public string ViewStrip { get; init; } = "Лента";

    /// <summary>Tooltip for grid thumbnail mode.</summary>
    public string ViewGrid { get; init; } = "Сетка";

    /// <summary>Tooltip for thumbnail height slider.</summary>
    public string ThumbSize { get; init; } = "Размер миниатюр (Ctrl + колесо)";

    /// <summary>Message shown when the gallery has no items.</summary>
    public string Empty { get; init; } = "Нет изображений для отображения";

    /// <summary>Accessible label for close button.</summary>
    public string Close { get; init; } = "Закрыть";

    /// <summary>Tooltip for close button.</summary>
    public string CloseTip { get; init; } = "Закрыть (Esc)";

    /// <summary>Accessible label for strip splitter.</summary>
    public string Splitter { get; init; } = "Ширина панели миниатюр";

    /// <summary>Tooltip describing click / Alt+click slot assignment.</summary>
    public string SlotTip { get; init; } = "Клик — в активный слот, Alt+клик — в слот B";

    /// <summary>Accessible label for split-wipe handle.</summary>
    public string WipeHandle { get; init; } = "Положение шторки";

    /// <summary>Default Russian text pack.</summary>
    public static NaImageViewerText Russian { get; } = new();

    /// <summary>Default English text pack.</summary>
    public static NaImageViewerText English { get; } = new()
    {
        AllLabel = "All",
        ToggleStrip = "Toggle gallery strip",
        Prev = "Previous image (←)",
        Next = "Next image (→)",
        ZoomOut = "Zoom out (−)",
        ZoomIn = "Zoom in (+)",
        Fit = "Fit",
        FitTip = "Fit to viewport (0)",
        Native = "1:1",
        NativeTip = "Native 1:1 pixels (1)",
        Rotate = "Rotate 90°",
        Pixelated = "Pixelated crisp rendering",
        Alpha = "Alpha checkerboard background",
        ModeSingle = "1",
        ModeSingleTip = "Single image (A)",
        ModeSideBySide = "A|B",
        ModeSideBySideTip = "Side-by-side comparison",
        ModeWipe = "Wipe",
        ModeWipeTip = "Split-wipe curtain A/B",
        ModeOverlay = "Mix",
        ModeOverlayTip = "Overlay B over A with opacity slider",
        ModeDiff = "Diff",
        ModeDiffTip = "Difference blend mode",
        SyncExact = "1:1",
        SyncExactTip = "Exact 1:1 lock with zero drift",
        SyncTrim = "Trim",
        SyncTrimTip = "Coupled camera + per-pane trim (Shift + drag / wheel / arrows)",
        TrimB = "Trim B",
        TrimBTip = "Adjust only pane B without holding Shift",
        ResetTrim = "Reset trim delta",
        WipeOrient = "Toggle wipe orientation",
        Blink = "Blink",
        BlinkTip = "Hold to blink between A and B (Space)",
        ViewStrip = "Strip",
        ViewGrid = "Grid",
        ThumbSize = "Thumbnail size (Ctrl + wheel)",
        Empty = "No images to display",
        Close = "Close",
        CloseTip = "Close (Esc)",
        Splitter = "Thumbnail panel width",
        SlotTip = "Click to assign active slot, Alt+click to assign slot B",
        WipeHandle = "Wipe curtain position"
    };
}
