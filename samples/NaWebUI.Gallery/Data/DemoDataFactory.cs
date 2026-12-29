using NaWebUI.Graph;
using NaWebUI.ImageViewer;
using NaWebUI.Timeline;

namespace NaWebUI.Gallery.Data;

/// <summary>
/// Produces rich deterministic synthetic datasets for all NaWebUI Gallery demo pages.
/// </summary>
public static class DemoDataFactory
{
    /// <summary>Base UTC timestamp for the timeline showcase.</summary>
    public static readonly DateTimeOffset TimelineEpoch = new(2026, 12, 28, 10, 0, 0, TimeSpan.Zero);

    /// <summary>Creates 32 camera/stream records with short and very long names, missing values, and varied action permissions.</summary>
    public static List<CameraStreamRecord> CreateStreams()
    {
        var baseDate = new DateTime(2026, 12, 28);
        string[] zones = ["Север", "Цех A", "Цех B", "Склад", "Периметр", "Лаборатория"];
        string[] codecs = ["H.264", "H.265", "AV1"];
        string[] statuses = ["Активен", "Активен", "Предупреждение", "Активен", "Ожидание", "Ошибка"];
        (int? W, int? H)[] resolutions = [(3840, 2160), (2560, 1440), (1920, 1080), (1280, 720), (800, 500), (null, null)];

        var list = new List<CameraStreamRecord>(32);
        string[] names =
        [
            "CAM-01",
            "Главный въезд — панорамная камера высокого разрешения для контроля крупногабаритного транспорта",
            "Линия-2 Верх",
            "Склад-4",
            "Резерв-A",
            "Контроль сварного шва (сектор 3, модуль оптической инспекции с телецентрическим объективом)",
            "Пост-7",
            "Кран-12",
            "Периметр Юг",
            "Термодатчик-B2",
            "CAM-11",
            "Сортировочный узел — синхронная стереопара, канал левый, ночной инфракрасный режим",
            "Шлюз-1",
            "Шлюз-2",
            "Бункер-C",
            "Упаковка",
            "CAM-17",
            "Стенд испытаний оптических фильтров и подавления цифрового шума сенсора Sony IMX",
            "Конвейер-5",
            "Двор-Восток",
            "CAM-21",
            "Ангар-9 (купольный поворотный модуль)",
            "Рампа-3",
            "Рампа-4",
            "Калибровка",
            "Лаб-Спектр",
            "CAM-27",
            "Распределительный щит #4 — тепловой и визуальный поток резервного контура",
            "Лифт-1",
            "Крыша-Север",
            "Архив-01",
            "Пост охраны"
        ];

        for (var i = 0; i < names.Length; i++)
        {
            var id = i + 1;
            var res = resolutions[i % resolutions.Length];
            double? fps = i % 7 == 5 ? null : (i % 4 == 0 ? 60.0 : i % 3 == 0 ? 30.0 : 25.0 + (i % 5) * 2.5);
            double? bitrate = i % 9 == 4 ? null : Math.Round(2.4 + (i % 8) * 3.15 + (i % 3) * 0.4, 1);
            TimeSpan? duration = i % 11 == 6 ? null : TimeSpan.FromSeconds(180 + i * 743);
            DateTime? lastActive = i % 13 == 7 ? null : baseDate.AddDays(-(i % 18)).AddHours(8 + (i % 14)).AddMinutes((i * 11) % 60);

            // Deliberately omit Edit/Delete on select rows so empty reserved slots prove CSS Grid alignment.
            var canEdit = i % 4 != 1;
            var canDelete = i % 5 != 2 && i % 3 != 1;
            var canInspect = true;

            list.Add(new CameraStreamRecord(
                Id: id,
                Name: names[i],
                Zone: zones[i % zones.Length],
                Codec: codecs[i % codecs.Length],
                Width: res.W,
                Height: res.H,
                Fps: fps,
                BitrateMbps: bitrate,
                Duration: duration,
                LastActive: lastActive,
                Status: statuses[i % statuses.Length],
                Recording: i % 3 != 2,
                CanEdit: canEdit,
                CanDelete: canDelete,
                CanInspect: canInspect));
        }

        return list;
    }

    /// <summary>Creates 12 crisp synthetic SVG image items across Class 1 (exact lock) and Class 2 (trim alignment).</summary>
    public static IReadOnlyList<NaImageItem> CreateGalleryImages()
    {
        var t0 = TimelineEpoch;
        var roiA = new NaImageOverlayShape[]
        {
            new("roi-1", "rect", 110, 95, 220, 140, Label: "ROI-A1 Мишень", StrokeColor: "var(--na-accent)", FillColor: "rgba(225,143,47,0.12)", StrokeWidth: 2),
            new("roi-2", "rect", 470, 140, 180, 130, Label: "ROI-A2 Контраст", StrokeColor: "var(--na-info-solid)", FillColor: "rgba(37,99,235,0.10)", StrokeWidth: 2),
            new("roi-3", "line", Points: [[90, 390], [710, 390]], Label: "Базовая линия 390px", StrokeColor: "var(--na-success-solid)", StrokeWidth: 2)
        };
        var roiB = new NaImageOverlayShape[]
        {
            new("roi-b1", "rect", 160, 120, 210, 145, Label: "ROI-B1 Зона сдвига", StrokeColor: "var(--na-warning-solid)", FillColor: "rgba(200,132,31,0.12)", StrokeWidth: 2),
            new("roi-b2", "polygon", Points: [[500, 130], [650, 165], [625, 290], [485, 260]], Label: "Контур сектора", StrokeColor: "var(--na-danger-solid)", FillColor: "rgba(192,57,43,0.10)", StrokeWidth: 2)
        };

        return
        [
            new("cam-a-raw", "/api/demo-images/cam-a-raw.svg", "CAM-A Эталон RAW", "Класс 1 · точная геометрия 800x500", 800, 500, t0, "RAW-Ref", "class1", "CAM-A", "Эталон", roiA, false, ["class-1", "exact"]),
            new("cam-a-denoise", "/api/demo-images/cam-a-denoise.svg", "CAM-A Шумоподавление", "Класс 1 · тот же кадр, фильтр Denoise", 800, 500, t0.AddSeconds(12), "Denoise-v3", "class1", "CAM-A", "Проверен", roiA, false, ["class-1", "denoise"]),
            new("cam-a-quant", "/api/demo-images/cam-a-quant.svg", "CAM-A Сжатие Q32", "Класс 1 · квантование и блоки 16x16", 800, 500, t0.AddSeconds(24), "Codec-Q32", "class1", "CAM-A", "Внимание", roiA, false, ["class-1", "quant"]),
            new("cam-a-edge", "/api/demo-images/cam-a-edge.svg", "CAM-A Карта границ", "Класс 1 · выделение контуров", 800, 500, t0.AddSeconds(36), "Edge-Sobel", "class1", "CAM-A", "Проверен", roiA, false, ["class-1", "edge"]),

            new("cam-b-wide", "/api/demo-images/cam-b-wide.svg", "CAM-B Базовый кадр", "Класс 2 · эталон перед сдвигом", 800, 500, t0.AddSeconds(50), "RAW-Ref", "class2", "CAM-B", "Эталон", roiB, false, ["class-2", "trim"]),
            new("cam-b-shifted", "/api/demo-images/cam-b-shifted.svg", "CAM-B Сдвиг +4% / 18px", "Класс 2 · требуется Trim B (Shift+drag/wheel)", 800, 500, t0.AddSeconds(62), "Align-v2", "class2", "CAM-B", "Внимание", roiB, false, ["class-2", "shifted"]),
            new("cam-b-lowlight", "/api/demo-images/cam-b-lowlight.svg", "CAM-B Ночной усиленный", "Класс 2 · низкая освещённость", 800, 500, t0.AddSeconds(74), "Denoise-v3", "class2", "CAM-B", "В очереди", roiB, false, ["class-2", "night"]),

            new("cam-c-calib", "/api/demo-images/cam-c-calib.svg", "CAM-C Калибровочная сетка", "Оптическая проверка дисторсии", 800, 500, t0.AddSeconds(90), "Calib-FX", "calib", "CAM-C", "Эталон", roiA, false, ["calib"]),
            new("cam-c-chroma", "/api/demo-images/cam-c-chroma.svg", "CAM-C Цветовой баланс", "Эталонные полосы SMPTE", 800, 500, t0.AddSeconds(105), "Calib-FX", "calib", "CAM-C", "Проверен", null, false, ["color"]),
            new("cam-c-thermal", "/api/demo-images/cam-c-thermal.svg", "CAM-C Тепловая карта", "Псевдоцветной профиль сцены", 800, 500, t0.AddSeconds(120), "Thermal-IR", "calib", "CAM-C", "Ошибка", roiB, false, ["thermal"]),
            new("cam-d-burst1", "/api/demo-images/cam-d-burst1.svg", "CAM-D Серия #1", "Контроль стабильности автофокуса", 800, 500, t0.AddSeconds(135), "Codec-Q32", "burst", "CAM-D", "Проверен", null, false, ["burst"]),
            new("cam-d-burst2", "/api/demo-images/cam-d-burst2.svg", "CAM-D Серия #2", "Контроль микросмещения", 800, 500, t0.AddSeconds(150), "Align-v2", "burst", "CAM-D", "В очереди", null, false, ["burst"])
        ];
    }

    /// <summary>Creates the timeline frame index matching the demo timeline range.</summary>
    public static IReadOnlyList<TimelineFrameSample> CreateTimelineFrames()
    {
        var items = CreateGalleryImages();
        var t0 = TimelineEpoch.ToUnixTimeMilliseconds();
        double[] offsetsSec = [0, 12, 24, 36, 50, 62, 74, 90, 105, 120, 135, 150];
        var samples = new List<TimelineFrameSample>(items.Count);
        for (var i = 0; i < items.Count; i++)
        {
            samples.Add(new TimelineFrameSample(
                items[i].Id,
                t0 + offsetsSec[i] * 1000.0,
                items[i].Title ?? items[i].Id,
                $"{items[i].Category} - {items[i].Model}",
                items[i]));
        }

        return samples;
    }

    /// <summary>Creates lanes, overlapping intervals, point markers, links, and annotations for <c>NaTimeline</c>.</summary>
    public static (IReadOnlyList<NaTimelineLane> Lanes, IReadOnlyList<NaTimelineEvent> Events, IReadOnlyList<NaTimelineLink> Links, IReadOnlyList<NaTimelineAnnotation> Annotations) CreateTimelineData(bool mini = false)
    {
        var t0 = TimelineEpoch.ToUnixTimeMilliseconds();
        double At(double sec) => t0 + sec * 1000.0;

        var lanes = mini
            ? new NaTimelineLane[]
            {
                new("capture", "Захват", 30, "info"),
                new("detect", "Анализ", 30, "accent"),
                new("alerts", "События", 28, "warning")
            }
            :
            [
                new("capture", "Поток захвата", 40, "info"),
                new("detect", "Детектор ROI", 46, "accent"),
                new("denoise", "Фильтрация", 38, "success"),
                new("alerts", "Тревоги и сбои", 38, "danger")
            ];

        var events = mini
            ? new NaTimelineEvent[]
            {
                new("m1", "capture", At(0), At(48), "Сегмент A", "interval", "info"),
                new("m2", "capture", At(52), At(115), "Сегмент B", "interval", "info"),
                new("m3", "capture", At(118), At(160), "Сегмент C", "interval", "success"),
                new("m4", "detect", At(10), At(44), "ROI #1", "interval", "accent"),
                new("m5", "detect", At(28), At(72), "ROI #2 (перекрытие)", "interval", "warning"),
                new("m6", "detect", At(90), At(140), "ROI #3", "interval", "accent"),
                new("m7", "alerts", At(36), At(36), "Пик", "point", "warning", "diamond"),
                new("m8", "alerts", At(120), At(120), "Порог", "point", "danger", "triangle")
            }
            :
            [
                new("c1", "capture", At(0), At(45), "CAM-A запись RAW", "interval", "info", Detail: "Стабильный поток 60 FPS"),
                new("c2", "capture", At(48), At(102), "CAM-B стерео", "interval", "info", Detail: "Двойной буфер"),
                new("c3", "capture", At(96), At(155), "CAM-C/D серия", "interval", "success", Detail: "Перекрывающаяся калибровка"),

                new("d1", "detect", At(6), At(38), "Поиск мишеней #1", "interval", "accent"),
                new("d2", "detect", At(18), At(60), "Оценка сдвига B", "interval", "warning", Detail: "Выявлен сдвиг 18px"),
                new("d3", "detect", At(28), At(52), "Контроль шума", "interval", "info", Detail: "Тройное перекрытие суб-дорожек"),
                new("d4", "detect", At(68), At(112), "Классификация", "interval", "accent"),
                new("d5", "detect", At(88), At(132), "Проверка контура", "interval", "success"),

                new("f1", "denoise", At(12), At(12), "Ключевой кадр", "point", "success", "circle"),
                new("f2", "denoise", At(24), At(44), "Denoise v3", "interval", "success"),
                new("f3", "denoise", At(55), At(85), "Выравнивание Trim", "interval", "warning"),
                new("f4", "denoise", At(105), At(105), "Баланс SMPTE", "point", "info", "square"),
                new("f5", "denoise", At(115), At(148), "Архивация AV1", "interval", "success"),

                new("a1", "alerts", At(36), At(36), "Квантование", "point", "warning", "diamond", Detail: "Q32 превысил порог"),
                new("a2", "alerts", At(62), At(62), "Сдвиг +4%", "point", "warning", "triangle", Detail: "Переключение в CoupledWithTrim"),
                new("a3", "alerts", At(120), At(120), "Перегрев IR", "point", "danger", "diamond", Detail: "Высокий контраст теплокарты"),
                new("a4", "alerts", At(142), At(142), "Норма", "point", "success", "circle")
            ];

        var links = mini
            ? Array.Empty<NaTimelineLink>()
            :
            [
                new("l1", "d1", "f2", "Фильтр", "bezier"),
                new("l2", "d2", "a2", "Сдвиг", "orthogonal"),
                new("l3", "f3", "d4", "Выровнено", "bezier"),
                new("l4", "d5", "a3", "Сигнал", "orthogonal")
            ];

        var annotations = mini
            ? new NaTimelineAnnotation[]
            {
                new("ann-m", At(60), At(90), "Окно проверки", "under-events", "accent")
            }
            :
            [
                new("ann-1", At(50), At(78), "Секция сдвига (Класс 2)", "under-events", "warning"),
                new("ann-2", At(120), At(120), "Точка сверки", "over-events", "danger")
            ];

        return (lanes, events, links, annotations);
    }

    /// <summary>Creates pipeline topology nodes, edges, and organic Chaikin regions for <c>NaGraph</c>.</summary>
    public static (IReadOnlyList<NaGraphNode> Nodes, IReadOnlyList<NaGraphEdge> Edges, IReadOnlyList<NaGraphRegion> Regions) CreateGraphData(bool mini = false)
    {
        if (mini)
        {
            return (
                [
                    new("src", "Камеры", "32 потока", "in", "info", 120, 42),
                    new("flt", "Фильтр", "Denoise v3", "proc", "accent", 120, 42),
                    new("det", "Анализ", "ROI", "proc", "warning", 120, 42),
                    new("out", "Архив", "AV1", "out", "success", 120, 42)
                ],
                [
                    new("e1", "src", "flt", "RAW", 1.8, "info"),
                    new("e2", "flt", "det", null, 1.4, "accent"),
                    new("e3", "det", "out", "OK", 1.6, "success")
                ],
                [
                    new("r-mini", "Конвейер", ["flt", "det"], "accent")
                ]);
        }

        NaGraphNode[] nodes =
        [
            new("ingest", "Шлюз захвата", "RTSP / 32 потока", "ingest", "info", 152, 62, Shape: "circle"),
            new("sync", "Буфер кадров", "ExactLock / 160с", "ingest", "info"),
            new("denoise", "Шумоподавление", "Denoise-v3 · 4.2ms", "core", "success", 174, 52, Shape: "trapezoid"),
            new("align", "Выравнивание", "Trim +4% / 18px", "core", "warning"),
            new("roi", "Детектор ROI", "6 классов", "core", "accent", 176, 84, Docking: "by-type", Shape: "diamond"),
            new("codec", "Кодирование AV1", "Q32 / VBR", "output", "neutral"),
            new("archive", "Архив кадров", "Индекс времени", "output", "success", 162, 50, Shape: "pill"),
            new("alerts", "Журнал событий", "Zero-shift slot", "output", "danger")
        ];

        NaGraphEdge[] edges =
        [
            new("e1", "ingest", "sync", "60 FPS", 2.2, "info", Routing: "straight", Tooltip: "Входной поток кадров 60 FPS → буфер синхронизации"),
            new("e2", "sync", "denoise", "RAW", 1.9, "info", Tooltip: "Необработанные кадры RAW на этап шумоподавления"),
            new("e3", "sync", "align", "Class 2", 1.4, "warning", Tooltip: "Кадры со сдвигом Class 2 для выравнивания B"),
            // Parallel edges between denoise and roi
            new("e4a", "denoise", "roi", "Y-канал", 1.6, "success", Tooltip: "Канал яркости Y для первичного поиска целей"),
            new("e4b", "denoise", "roi", "Карта краёв", 1.1, "accent", Tooltip: "Выделенные границы контуров после фильтрации"),
            // Bidirectional link between align and roi
            new("e5", "align", "roi", "Trim sync", 1.5, "warning", Bidirectional: true, Tooltip: "Двусторонняя сверка смещения ROI и кадра B"),
            // Self-loop on align for iterative calibration
            new("e6", "align", "align", "Автоподстройка", 1.1, "warning", Tooltip: "Итеративная калибровка матрицы выравнивания"),
            new("e7", "roi", "codec", "H.265/AV1", 1.7, "neutral", Tooltip: "Метаданные и поток кадров для сжатия AV1"),
            new("e8", "roi", "alerts", "Аномалия", 1.4, "danger", Tooltip: "События превышения порога в журнал тревог"),
            new("e9", "codec", "archive", "Сегмент", 2.0, "success", Tooltip: "Запись сжатого сегмента в архив"),
            new("e10", "alerts", "archive", "Метка", 1.0, "info", Tooltip: "Временная метка события в индекс архива")
        ];

        NaGraphRegion[] regions =
        [
            new("reg-outer", "Оптический кластер обработки", ["denoise", "align", "roi"], "accent"),
            new("reg-inner", "Секция точного анализа", ["denoise", "roi"], "info")
        ];

        return (nodes, edges, regions);
    }
}
