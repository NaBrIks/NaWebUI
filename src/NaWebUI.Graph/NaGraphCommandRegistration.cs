using NaWebUI.Core;
using NaWebUI.Graph.Components;

namespace NaWebUI.Graph;

/// <summary>
/// Registers <c>NaGraph</c> groups, commands (with neutral i18n keys, <see cref="NaIcon"/> defaults,
/// abstract <see cref="NaCommandSize"/> hints, and shortcuts), and the <c>"graph"</c> context scope
/// inside an optional <see cref="NaCommandRegistry"/>.
/// </summary>
internal sealed class NaGraphCommandRegistration : IDisposable
{
    public const string ScopeId = "graph";
    private readonly List<IDisposable> _handles = [];

    public NaGraphCommandRegistration(NaGraph graph, NaCommandRegistry registry)
    {
        _handles.Add(registry.RegisterMountedScope(ScopeId));

        _handles.Add(registry.RegisterGroup(new NaCommandGroupDescriptor(
            "graph.layout", ScopeId, "na.graph.grp.layout", "Раскладка", NaIcon.FromCss("ti-columns"), Order: 10, DefaultTabKey: "tab-graph")));
        _handles.Add(registry.RegisterGroup(new NaCommandGroupDescriptor(
            "graph.routing", ScopeId, "na.graph.grp.routing", "Линии", NaIcon.FromCss("ti-route"), Order: 20, DefaultTabKey: "tab-graph")));
        _handles.Add(registry.RegisterGroup(new NaCommandGroupDescriptor(
            "graph.actions", ScopeId, "na.graph.grp.actions", "Действия", NaIcon.FromCss("ti-device-floppy"), Order: 30, DefaultTabKey: "tab-graph")));

        (NaGraphLayoutKind Kind, string Key, string Label, string Icon, string Desc, NaCommandSize Size, int Order)[] layouts =
        [
            (NaGraphLayoutKind.Layered, "layered", "Слои", "ti-columns", "Иерархия слева направо по направлению связей", NaCommandSize.Medium, 10),
            (NaGraphLayoutKind.Radial, "radial", "Радиальный", "ti-target", "Концентрические кольца от корневого узла", NaCommandSize.Medium, 20),
            (NaGraphLayoutKind.Grouped, "grouped", "Группы", "ti-apps", "Кластеры по группам и регионам", NaCommandSize.Small, 30),
            (NaGraphLayoutKind.Circular, "circular", "Круг", "ti-world", "Равномерное расположение узлов по окружности", NaCommandSize.Small, 40),
            (NaGraphLayoutKind.Elastic, "elastic", "Упругий", "ti-wand", "Силовая раскладка с автоматическим разведением карточек", NaCommandSize.Small, 50),
        ];

        foreach (var l in layouts)
        {
            var captured = l.Kind;
            _handles.Add(registry.RegisterCommand(new NaCommandDescriptor
            {
                Id = $"graph.layout.{l.Key}",
                GroupId = "graph.layout",
                ContextScope = ScopeId,
                TextKey = $"na.graph.layout.{l.Key}",
                Label = l.Label,
                Description = l.Desc,
                Icon = NaIcon.FromCss(l.Icon),
                Size = l.Size,
                Kind = NaCommandKind.Radio,
                Order = l.Order,
                IsCheckedProvider = () => graph.ActiveLayout == captured,
                ExecuteAsync = () => graph.SetLayoutAsync(captured, notify: true),
            }));
        }

        (NaGraphEdgeRouting Mode, string Key, string Label, string Icon, string Desc, int Order)[] routes =
        [
            (NaGraphEdgeRouting.Curved, "curved", "Кривые", "ti-wave-sine", "Плавные кривые Безье", 10),
            (NaGraphEdgeRouting.Straight, "straight", "Прямые", "ti-minus", "Прямые отрезки", 20),
            (NaGraphEdgeRouting.Orthogonal, "orthogonal", "Орто", "ti-corner-down-right", "Ортогональные ломаные", 30),
        ];

        foreach (var r in routes)
        {
            var captured = r.Mode;
            _handles.Add(registry.RegisterCommand(new NaCommandDescriptor
            {
                Id = $"graph.routing.{r.Key}",
                GroupId = "graph.routing",
                ContextScope = ScopeId,
                TextKey = $"na.graph.routing.{r.Key}",
                Label = r.Label,
                Description = r.Desc,
                Icon = NaIcon.FromCss(r.Icon),
                Size = NaCommandSize.Small,
                Kind = NaCommandKind.Radio,
                Order = r.Order,
                IsCheckedProvider = () => graph.ActiveEdgeRouting == captured,
                ExecuteAsync = () => graph.SetEdgeRoutingAsync(captured),
            }));
        }

        _handles.Add(registry.RegisterCommand(new NaCommandDescriptor
        {
            Id = "graph.save",
            GroupId = "graph.actions",
            ContextScope = ScopeId,
            TextKey = "na.graph.save",
            Label = "Сохранить",
            Description = "Зафиксировать координаты узлов и режимы в хранилище",
            Icon = NaIcon.FromCss("ti-device-floppy"),
            Shortcut = "Ctrl+S",
            Size = NaCommandSize.Large,
            Order = 10,
            ExecuteAsync = async () => { _ = await graph.SaveLayoutAsync(); },
        }));

        _handles.Add(registry.RegisterCommand(new NaCommandDescriptor
        {
            Id = "graph.fit",
            GroupId = "graph.actions",
            ContextScope = ScopeId,
            TextKey = "na.graph.fit",
            Label = "Вписать",
            Description = "Подогнать масштаб под весь граф",
            Icon = NaIcon.FromCss("ti-maximize"),
            Shortcut = "F",
            Size = NaCommandSize.Medium,
            Order = 20,
            ExecuteAsync = graph.FitToViewAsync,
        }));

        _handles.Add(registry.RegisterCommand(new NaCommandDescriptor
        {
            Id = "graph.reset",
            GroupId = "graph.actions",
            ContextScope = ScopeId,
            TextKey = "na.graph.reset",
            Label = "Сброс",
            Description = "Очистить сохранённую раскладку и перестроить граф",
            Icon = NaIcon.FromCss("ti-restore"),
            Size = NaCommandSize.Small,
            Order = 30,
            ExecuteAsync = graph.ResetSavedLayoutAsync,
        }));
    }

    public void Dispose()
    {
        for (var i = _handles.Count - 1; i >= 0; i--)
        {
            _handles[i].Dispose();
        }

        _handles.Clear();
    }
}
