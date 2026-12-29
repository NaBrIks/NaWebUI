using NaWebUI.Core;

namespace NaWebUI.Guide;

/// <summary>
/// Built-in cheat sheet descriptor shipped with <c>NaGuide</c>.
/// </summary>
public static class NaGuideHelp
{
    /// <summary>Default localized keyboard shortcuts and mouse gestures for <c>NaGuide</c>.</summary>
    public static NaComponentHelp Default { get; } = new(
        "na-guide",
        "Схема-справка NaGuide",
        "NaGuide Interactive Stand",
        [
            new(
                "Жесты холста",
                "Canvas gestures",
                [
                    new("Click card", "Выбор узла и запуск подсветки пути", "Select node and play flow highlight"),
                    new("Drag canvas", "Панорамирование схемы", "Pan guide stage"),
                    new("Wheel", "Масштабирование к курсору", "Zoom toward cursor"),
                    new("DblClick canvas", "Вписать схему в окно (Fit)", "Fit guide to viewport"),
                ]),
            new(
                "Панель управления",
                "Toolbar controls",
                [
                    new("Показать путь", "Повтор анимации «ползучей зебры» и кометы", "Replay marching-ants ring and comet"),
                    new("Режимы / Срезы", "Переключение представлений и слоёв", "Switch views and subset slices"),
                    new("100% / Fit", "Сброс масштаба или подгонка в окно", "Reset zoom or fit to viewport"),
                    new("Инспектор", "Свернуть или развернуть правую панель описания", "Collapse or expand right description panel"),
                ]),
        ]);
}
