using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;
using NaWebUI.Core;

namespace NaWebUI.Ribbon;

/// <summary>
/// Composable Blazor command ribbon supporting tabs with Start/End alignment, fixed-height top panel,
/// <see cref="HeaderContent"/> slot, keyboard navigation, drag-and-drop editing, and delegated context menus.
/// </summary>
public partial class NaRibbon : IAsyncDisposable
{
    /// <summary>Projected visible layout and action state map.</summary>
    [Parameter, EditorRequired] public RibbonView View { get; set; } = default!;

    /// <summary>Permission and baseline policy applied when <see cref="Editing"/> is enabled.</summary>
    [Parameter] public RibbonEditPolicy Policy { get; set; } = new();

    /// <summary>Currently selected tab identifier.</summary>
    [Parameter] public string? ActiveTabId { get; set; }

    /// <summary>Enables layout customization, drag-and-drop reordering, and placement edit menus.</summary>
    [Parameter] public bool Editing { get; set; }

    /// <summary>Collapses the command panel while keeping tabs visible.</summary>
    [Parameter] public bool Collapsed { get; set; }

    /// <summary>Applies bordered card styling to groups and tabs.</summary>
    [Parameter] public bool Panelled { get; set; }

    /// <summary>Ribbon docking orientation.</summary>
    [Parameter] public RibbonOrientation Orientation { get; set; }

    /// <summary>Optional fallback alignment selector for tabs whose <see cref="RibbonTab.Alignment"/> is <c>null</c>.</summary>
    [Parameter] public Func<RibbonTab, RibbonTabAlignment>? DefaultTabAlignment { get; set; }

    /// <summary>Localized ribbon UI labels.</summary>
    [Parameter] public RibbonText Text { get; set; } = new();

    /// <summary>Optional callback supplying additional CSS class names per node ID.</summary>
    [Parameter] public Func<string, string?>? NodeClass { get; set; }

    /// <summary>Optional error text exposed through the info disclosure icon.</summary>
    [Parameter] public string? Error { get; set; }

    /// <summary>Optional drag-and-drop scope identifier accepting external catalog items.</summary>
    [Parameter] public string? ExternalDragScope { get; set; }

    /// <summary>Optional set of contextual node IDs treated as read-only during editing.</summary>
    [Parameter] public IReadOnlySet<string>? ContextualIds { get; set; }

    /// <summary>Raised when the active tab changes.</summary>
    [Parameter] public EventCallback<string> ActiveTabChanged { get; set; }

    /// <summary>Raised when an enabled command or control is invoked.</summary>
    [Parameter] public EventCallback<CommandInvocation> CommandInvoked { get; set; }

    /// <summary>Raised when an edit operation is requested.</summary>
    [Parameter] public EventCallback<RibbonEditOperation> Edited { get; set; }

    /// <summary>Raised when an external catalog item is dropped onto a container.</summary>
    [Parameter] public EventCallback<RibbonDropRequest> Dropped { get; set; }

    /// <summary>Optional resolver turning custom icon keys into safe URLs for CSS mask icons.</summary>
    [Parameter] public Func<string, string?>? IconUrl { get; set; }

    /// <summary>Optional custom icon template overriding default Tabler/mask rendering.</summary>
    [Parameter] public RenderFragment<ActionDescription>? IconTemplate { get; set; }

    /// <summary>Optional custom content template replacing the default control for specific actions.</summary>
    [Parameter] public Func<ActionDescription, RenderFragment?>? ContentTemplate { get; set; }

    /// <summary>Optional full custom renderer overriding the default ribbon DOM.</summary>
    [Parameter] public RenderFragment<RibbonRenderContext>? Renderer { get; set; }

    /// <summary>Optional host content placed at the trailing edge of the caption bar (isolated from ribbon tab navigation).</summary>
    [Parameter] public RenderFragment? HeaderContent { get; set; }

    /// <summary>Optional predicate determining which node IDs delegate context menus to the host.</summary>
    [Parameter] public Func<string, bool>? HandlesContextMenu { get; set; }

    /// <summary>Raised when a host-handled context menu is requested.</summary>
    [Parameter] public EventCallback<RibbonMenuRequest> ContextMenuRequested { get; set; }

    [Inject] private IJSRuntime Js { get; set; } = default!;
    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>When <c>true</c>, registers <see cref="NaRibbonHelp.Default"/> with <see cref="NaHelpRegistry"/> while mounted.</summary>
    [Parameter] public bool RegisterHelp { get; set; } = true;

    private readonly string instanceId = $"na-rk-{Guid.NewGuid():N}";
    private ElementReference root;
    private ElementReference menu;
    private IJSObjectReference? module;
    private DotNetObjectReference<NaRibbon>? receiver;
    private IDisposable? _helpRegistration;
    private string? selectedId;
    private string? menuId;
    private string? returnFocusId;
    private bool showMenu;
    private bool disposed;

    private RibbonTab? ActiveTab =>
        View.Tabs.FirstOrDefault(tab => tab.Id == (ActiveTabId ?? selectedId)) ?? View.Tabs.FirstOrDefault();

    private RibbonTabAlignment TabAlignment(RibbonTab tab) =>
        tab.Alignment ?? DefaultTabAlignment?.Invoke(tab) ?? RibbonTabAlignment.Start;

    private RibbonTab[] TabsAt(RibbonTabAlignment alignment) =>
        View.Tabs.Where(tab => TabAlignment(tab) == alignment).ToArray();

    private bool ShowPanel => (!Collapsed || Editing) && ActiveTab is not null;

    private string PanelDomId => $"{instanceId}-panel";

    private string RootClass =>
        $"na-rk-ribbon na-rk-{Orientation.ToString().ToLowerInvariant()}" +
        (Collapsed && !Editing ? " na-rk-collapsed" : string.Empty) +
        (Panelled ? " na-rk-panelled" : string.Empty);

    private string TabDomId(string id) => $"{instanceId}-tab-{id}";
    private static string Bool(bool value) => value ? "true" : "false";
    private static string NewId() => $"user-{Guid.NewGuid():N}";

    /// <inheritdoc />
    protected override void OnParametersSet()
    {
        if (!Editing || (menuId is { } id && (!CanOpenMenu(id) || Position(id) is null)))
        {
            CloseMenu();
        }
    }

    /// <inheritdoc />
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        try
        {
            if (firstRender)
            {
                var imported = await Js.InvokeAsync<IJSObjectReference>("import", "./_content/NaWebUI.Ribbon/js/na-ribbon.mjs");
                if (disposed)
                {
                    await NaJsInterop.DisposeSafeAsync(imported);
                    return;
                }

                module = imported;
                receiver = DotNetObjectReference.Create(this);
                await module.InvokeVoidAsync("attach", root, receiver);
            }

            if (showMenu && module is not null && menuId is { } id)
            {
                showMenu = false;
                await module.InvokeVoidAsync("openMenu", root, menu, id);
            }
            else if (returnFocusId is { } focus && module is not null)
            {
                returnFocusId = null;
                await module.InvokeVoidAsync("focusNode", root, focus);
            }
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(NaRibbon));
        }
    }

    private async Task SelectTab(string id, bool activate = true)
    {
        var tab = View.Tabs.FirstOrDefault(t => t.Id == id);
        if (tab is null)
        {
            return;
        }

        if (ActiveTab?.Id != id)
        {
            CloseMenu();
        }

        selectedId = id;
        if (ActiveTabId != id || Collapsed)
        {
            await ActiveTabChanged.InvokeAsync(id);
        }

        if (activate && !Editing && tab.ActivationKey is { } key)
        {
            await Invoke(new CommandInvocation(key, tab.Id));
        }
    }

    private Task Invoke(CommandInvocation invocation)
    {
        if (!View.Actions.TryGetValue(invocation.ActionKey, out var action) ||
            !action.Visible ||
            !action.Enabled ||
            action.Busy ||
            (Editing && !action.AllowInEdit))
        {
            return Task.CompletedTask;
        }

        return CommandInvoked.InvokeAsync(invocation);
    }

    private bool CanEdit(string id, RibbonEditRules operation) =>
        Editing &&
        Edited.HasDelegate &&
        !View.TransientIds.Contains(id) &&
        ContextualIds?.Contains(id) != true &&
        (Policy.RulesFor(id) & operation) == operation &&
        (operation is not (RibbonEditRules.Move or RibbonEditRules.Remove or RibbonEditRules.AddChildren) || !IsPinned(id)) &&
        !HasPinnedAncestor(id);

    private bool CanOpenMenu(string id) =>
        CanEdit(id, RibbonEditRules.Rename) ||
        CanEdit(id, RibbonEditRules.Move) ||
        CanEdit(id, RibbonEditRules.ChangePresentation) ||
        CanEdit(id, RibbonEditRules.Remove) ||
        CanEdit(id, RibbonEditRules.Copy);

    private RibbonPlacement? FindPlacement(string id) =>
        View.Leading
            .Concat(View.Trailing)
            .Concat(View.Tabs.SelectMany(tab => tab.Groups).SelectMany(group => group.Items))
            .FirstOrDefault(item => item.Id == id);

    private bool IsPinned(string id) =>
        FindPlacement(id)?.UserPinned == true ||
        View.Tabs.Any(tab => (tab.Id == id && tab.UserPinned) || tab.Groups.Any(group => group.Id == id && group.UserPinned));

    private bool HasPinnedAncestor(string id) =>
        View.Tabs.Any(tab => tab.Groups.Any(group =>
            (tab.UserPinned && group.Id == id) ||
            ((tab.UserPinned || group.UserPinned) && group.Items.Any(item => item.Id == id))));

    private (string Parent, string[] Siblings)? Position(string id)
    {
        if (View.Leading.Any(item => item.Id == id))
        {
            return (RibbonDocument.LeadingId, View.Leading.Select(item => item.Id).ToArray());
        }

        if (View.Trailing.Any(item => item.Id == id))
        {
            return (RibbonDocument.TrailingId, View.Trailing.Select(item => item.Id).ToArray());
        }

        if (View.Tabs.FirstOrDefault(tab => tab.Id == id) is { } selectedTab)
        {
            return (RibbonDocument.RootId, View.Tabs.Where(tab => TabAlignment(tab) == TabAlignment(selectedTab)).Select(tab => tab.Id).ToArray());
        }

        foreach (var tab in View.Tabs)
        {
            if (tab.Groups.Any(group => group.Id == id))
            {
                return (tab.Id, tab.Groups.Select(group => group.Id).ToArray());
            }

            foreach (var group in tab.Groups)
            {
                if (group.Items.Any(item => item.Id == id))
                {
                    return (group.Id, group.Items.Select(item => item.Id).ToArray());
                }
            }
        }

        return null;
    }

    private bool CanShift(string id, int delta)
    {
        if (!CanEdit(id, RibbonEditRules.Move) || Position(id) is not { } position)
        {
            return false;
        }

        var index = Array.IndexOf(position.Siblings, id) + delta;
        return index >= 0 && index < position.Siblings.Length && CanEdit(position.Siblings[index], RibbonEditRules.Move);
    }

    private Task Shift(string id, int delta)
    {
        if (!CanShift(id, delta) || Position(id) is not { } position)
        {
            return Task.CompletedTask;
        }

        var target = Array.IndexOf(position.Siblings, id) + (delta < 0 ? -1 : 2);
        return Apply(new RibbonMoveItem(id, position.Parent, target < position.Siblings.Length ? position.Siblings[target] : null));
    }

    private IEnumerable<(string Tab, RibbonGroup Group)> Destinations() =>
        View.Tabs.SelectMany(tab =>
            tab.Groups.Where(group => CanEdit(group.Id, RibbonEditRules.AddChildren)).Select(group => (tab.Title, group)));

    private string? Label(string id) => FindPlacement(id) is { } item
        ? item.TitleOverride ?? View.Actions.GetValueOrDefault(item.ActionKey)?.Title
        : View.Tabs.FirstOrDefault(tab => tab.Id == id)?.Title ??
          View.Tabs.SelectMany(tab => tab.Groups).FirstOrDefault(group => group.Id == id)?.Title;

    private Task ChangeLabel(string id, string? label) => Apply(new RibbonRenameNode(id, label?.Trim()));

    private bool HostMenu(string id) =>
        ContextMenuRequested.HasDelegate &&
        !View.TransientIds.Contains(id) &&
        HandlesContextMenu?.Invoke(id) == true;

    private bool CanRequestMenu(string id) => HostMenu(id) || CanOpenMenu(id);

    private async Task RequestMenu(string id, double x, double y)
    {
        if (!HostMenu(id))
        {
            await OpenMenu(id);
            return;
        }

        CloseMenu();
        var commands = new List<RibbonMenuCommand>();
        if (CanEdit(id, RibbonEditRules.Move))
        {
            commands.Add(new RibbonMenuCommand("earlier", Text.Earlier, "arrow-left", () => Shift(id, -1), CanShift(id, -1)));
            commands.Add(new RibbonMenuCommand("later", Text.Later, "arrow-right", () => Shift(id, 1), CanShift(id, 1)));
        }

        if (View.Tabs.FirstOrDefault(tab => tab.Id == id) is { } tab && CanEdit(id, RibbonEditRules.ChangePresentation))
        {
            commands.Add(new RibbonMenuCommand("align-start", Text.AlignStart, "layout-sidebar", () => Apply(new RibbonSetTabAlignment(id, RibbonTabAlignment.Start)), Checked: tab.Alignment == RibbonTabAlignment.Start));
            commands.Add(new RibbonMenuCommand("align-end", Text.AlignEnd, "layout-sidebar", () => Apply(new RibbonSetTabAlignment(id, RibbonTabAlignment.End)), Checked: tab.Alignment == RibbonTabAlignment.End));
            commands.Add(new RibbonMenuCommand("align-default", Text.AlignDefault, "refresh", () => Apply(new RibbonSetTabAlignment(id, null)), Checked: tab.Alignment is null));
        }

        if (CanEdit(id, RibbonEditRules.Remove))
        {
            commands.Add(new RibbonMenuCommand("remove", Text.Remove, "trash", () => Apply(new RibbonRemoveNode(id))));
        }

        if (CanOpenMenu(id))
        {
            commands.Add(new RibbonMenuCommand("edit", Text.EditPlacement, "settings", () => InvokeAsync(async () =>
            {
                await OpenMenu(id);
                StateHasChanged();
            })));
        }

        await ContextMenuRequested.InvokeAsync(new RibbonMenuRequest(id, x, y, commands));
    }

    private Task OpenMenu(string id)
    {
        if (CanOpenMenu(id) && Position(id) is not null)
        {
            menuId = id;
            showMenu = true;
        }

        return Task.CompletedTask;
    }

    private void CloseMenu()
    {
        if (menuId is not null)
        {
            returnFocusId = menuId;
        }

        menuId = null;
        showMenu = false;
    }

    private async Task Apply(RibbonEditOperation operation)
    {
        if (!Editing)
        {
            return;
        }

        await Edited.InvokeAsync(operation);
        if (operation is RibbonMoveItem or RibbonRemoveNode)
        {
            CloseMenu();
        }
    }

    private async Task CreateTab()
    {
        var tab = new RibbonTab(NewId(), Text.NewTab, []);
        await Apply(new RibbonAddTab(tab));
        selectedId = tab.Id;
        await ActiveTabChanged.InvokeAsync(tab.Id);
    }

    private Task CreateGroup(string tabId) =>
        Apply(new RibbonAddGroup(tabId, new RibbonGroup(NewId(), Text.NewGroup, [])));

    private string SizeLabel(RibbonSize size) => size switch
    {
        RibbonSize.Small => Text.Small,
        RibbonSize.Large => Text.Large,
        _ => Text.Medium
    };

    private string ItemClass(RibbonPlacement placement, bool edit) =>
        WithNodeClass(placement.Id, $"na-rk-item na-rk-size-{(int)placement.Size}{(placement.StartNewColumn ? " na-rk-col-break" : string.Empty)}{(edit ? " na-rk-editable" : string.Empty)}");

    private string WithNodeClass(string id, string baseClass) =>
        NodeClass?.Invoke(id) is { Length: > 0 } extra ? $"{baseClass} {extra}" : baseClass;

    private static bool IsTablerIcon(string? key) =>
        !string.IsNullOrWhiteSpace(key) &&
        (key.StartsWith("ti ", StringComparison.Ordinal) || key.StartsWith("ti-", StringComparison.Ordinal));

    private static string NormalizeTablerIcon(string key)
    {
        var trimmed = key.Trim();
        return trimmed.StartsWith("ti ", StringComparison.Ordinal) ? trimmed : $"ti {trimmed}";
    }

    private string? IconStyle(string? key)
    {
        var url = key is null ? null : IconUrl?.Invoke(key);
        return url is not null && new NavigationTarget(url).IsSafe() && url.IndexOfAny(['\'', '"', '(', ')']) < 0
            ? $"--na-rk-icon:url('{url}')"
            : null;
    }

    /// <summary>Invoked from JS when an external item hovers over an inactive tab during drag-and-drop.</summary>
    /// <param name="id">Hovered tab identifier.</param>
    [JSInvokable]
    public Task RibbonHoverTab(string id) => Editing ? SelectTab(id, activate: false) : Task.CompletedTask;

    /// <summary>Invoked from JS when a context menu is requested via keyboard or pointer.</summary>
    /// <param name="id">Target node identifier.</param>
    /// <param name="x">Viewport X coordinate.</param>
    /// <param name="y">Viewport Y coordinate.</param>
    [JSInvokable]
    public async Task RibbonMenu(string id, double x, double y)
    {
        await RequestMenu(id, x, y);
        await InvokeAsync(StateHasChanged);
    }

    /// <summary>Invoked from JS when a drag-and-drop move finishes inside the ribbon.</summary>
    /// <param name="id">Dragged node identifier.</param>
    /// <param name="parentId">Destination container identifier.</param>
    /// <param name="beforeId">Optional sibling identifier to insert before.</param>
    [JSInvokable]
    public Task RibbonMove(string id, string parentId, string? beforeId) =>
        CanEdit(id, RibbonEditRules.Move) && Position(id) is not null
            ? Apply(new RibbonMoveItem(id, parentId, beforeId))
            : Task.CompletedTask;

    /// <summary>Invoked from JS when an external catalog item is dropped onto the ribbon.</summary>
    /// <param name="item">Catalog drop payload.</param>
    /// <param name="parentId">Destination container identifier.</param>
    /// <param name="beforeId">Optional sibling identifier to insert before.</param>
    [JSInvokable]
    public Task RibbonDrop(RibbonDropItem item, string parentId, string? beforeId) =>
        CanEdit(parentId, RibbonEditRules.AddChildren) && !string.IsNullOrWhiteSpace(item.ActionKey)
            ? Dropped.InvokeAsync(new RibbonDropRequest(item, parentId, beforeId))
            : Task.CompletedTask;

    /// <inheritdoc />
    protected override void OnInitialized()
    {
        if (RegisterHelp && Services.GetService(typeof(NaHelpRegistry)) is NaHelpRegistry registry) _helpRegistration = registry.Register(NaRibbonHelp.Default);
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        disposed = true;
        _helpRegistration?.Dispose(); _helpRegistration = null;
        try { if (module is not null) await module.InvokeVoidAsync("dispose", root); }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(NaRibbon));
        }
        finally
        {
            await NaJsInterop.DisposeSafeAsync(module);
            receiver?.Dispose();
        }
    }
}
