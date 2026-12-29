using NaWebUI.Core;

namespace NaWebUI.ImageViewer;

/// <summary>
/// Built-in cheat sheet descriptor shipped with <c>NaImageViewer</c>.
/// </summary>
public static class NaImageViewerHelp
{
    /// <summary>Default localized keyboard shortcuts and mouse gestures for <c>NaImageViewer</c>.</summary>
    public static NaComponentHelp Default { get; } = new(
        "na-image-viewer",
        "Просмотрщик NaImageViewer",
        "NaImageViewer Compare",
        [
            new(
                "Жесты мыши",
                "Mouse gestures",
                [
                    new("Ctrl + wheel", "Масштаб к курсору", "Zoom toward cursor"),
                    new("Wheel / Drag", "Панорамирование сцены", "Pan active canvas"),
                    new("Shift + wheel", "Подстройка масштаба B (Trim)", "Trim B relative scale"),
                    new("Shift + drag", "Сдвиг B относительно A (Trim)", "Trim B relative pan offset"),
                ]),
            new(
                "Клавиатура",
                "Keyboard",
                [
                    new("Space", "Мгновенное переключение A/B (Blink)", "Instant A/B blink toggle"),
                    new("Left / Right", "Предыдущий / следующий кадр", "Previous / next frame"),
                    new("Escape", "Закрыть полноэкранный диалог", "Close fullscreen dialog"),
                ]),
        ]);
}
