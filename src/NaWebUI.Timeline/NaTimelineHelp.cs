using NaWebUI.Core;

namespace NaWebUI.Timeline;

/// <summary>
/// Built-in cheat sheet descriptor shipped with <c>NaTimeline</c>.
/// </summary>
public static class NaTimelineHelp
{
    /// <summary>Default localized keyboard shortcuts and mouse gestures for <c>NaTimeline</c>.</summary>
    public static NaComponentHelp Default { get; } = new(
        "na-timeline",
        "Таймлайн NaTimeline",
        "NaTimeline Events",
        [
            new(
                "Жесты мыши",
                "Mouse gestures",
                [
                    new("Drag ruler", "Скраббинг и синхронизация кадра", "Scrub time and sync frame"),
                    new("Ctrl + wheel", "Масштабирование оси времени", "Zoom time axis"),
                    new("Drag plot", "Сдвиг окна просмотра", "Pan visible window"),
                    new("Drag handles", "Срез диапазона в гистограмме", "Adjust histogram range window"),
                    new("Click event", "Выбор события и привязка кадра", "Select event and jump frame"),
                ]),
        ]);
}
