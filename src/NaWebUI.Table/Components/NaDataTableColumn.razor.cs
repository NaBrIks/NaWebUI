using Microsoft.AspNetCore.Components;

namespace NaWebUI.Table;

/// <summary>
/// Declarative column configuration for <see cref="NaDataTable{TItem}"/>.
/// </summary>
/// <typeparam name="TItem">Row item type.</typeparam>
public partial class NaDataTableColumn<TItem> : ComponentBase, IDisposable
{
    private bool _initialized;

    [CascadingParameter]
    private NaDataTable<TItem>? Table { get; set; }

    /// <summary>Stable key used for layout persistence and column reordering.</summary>
    [Parameter] public string? Key { get; set; }

    /// <summary>Header display title.</summary>
    [Parameter] public string Title { get; set; } = "";

    /// <summary>Semantic data kind controlling formatting, alignment, sorting, and filtering.</summary>
    [Parameter] public NaColumnKind Kind { get; set; } = NaColumnKind.Text;

    /// <summary>Value extractor used for display, sorting, and filtering when overrides are not supplied.</summary>
    [Parameter] public Func<TItem, object?>? Value { get; set; }

    /// <summary>Optional custom sort key extractor.</summary>
    [Parameter] public Func<TItem, object?>? SortBy { get; set; }

    /// <summary>Optional custom filter value extractor.</summary>
    [Parameter] public Func<TItem, object?>? FilterBy { get; set; }

    /// <summary>Optional custom cell template.</summary>
    [Parameter] public RenderFragment<TItem>? Template { get; set; }

    /// <summary>Optional custom header content fragment.</summary>
    [Parameter] public RenderFragment? HeaderContent { get; set; }

    /// <summary>Optional explicit dropdown options for <see cref="NaColumnKind.Select"/> columns.</summary>
    [Parameter] public IReadOnlyList<NaFilterOption>? FilterOptions { get; set; }

    /// <summary>Whether clicking the header toggles sorting.</summary>
    [Parameter] public bool Sortable { get; set; } = true;

    /// <summary>Whether the filter row renders a control for this column.</summary>
    [Parameter] public bool Filterable { get; set; } = true;

    /// <summary>Whether the column hosts pinned row action buttons.</summary>
    [Parameter] public bool IsActions { get; set; }

    /// <summary>Whether an actions column is pinned at the trailing end instead of the leading edge.</summary>
    [Parameter] public bool TrailingAction { get; set; }

    /// <summary>Whether the column is hidden by default until enabled in the column visibility menu.</summary>
    [Parameter] public bool HiddenByDefault { get; set; }

    /// <summary>Whether the column expands to fill remaining horizontal width.</summary>
    [Parameter] public bool Stretch { get; set; }

    /// <summary>Optional CSS width specification (for example <c>120px</c>).</summary>
    [Parameter] public string? Width { get; set; }

    /// <summary>Optional minimum width in pixels.</summary>
    [Parameter] public int? MinWidth { get; set; }

    /// <summary>Optional maximum width in pixels.</summary>
    [Parameter] public int? MaxWidth { get; set; }

    /// <summary>Optional horizontal alignment (<c>left</c>, <c>center</c>, or <c>right</c>).</summary>
    [Parameter] public string? Align { get; set; }

    /// <summary>Optional CSS class name(s) applied to body cells.</summary>
    [Parameter] public string? Class { get; set; }

    /// <summary>Optional CSS class name(s) applied to the header cell.</summary>
    [Parameter] public string? HeaderClass { get; set; }

    /// <summary>Optional tooltip text displayed on the column header.</summary>
    [Parameter] public string? HeaderTooltip { get; set; }

    /// <summary>Display text for <c>true</c> values in boolean columns.</summary>
    [Parameter] public string TrueLabel { get; set; } = "Да";

    /// <summary>Display text for <c>false</c> values in boolean columns.</summary>
    [Parameter] public string FalseLabel { get; set; } = "Нет";

    internal string EffectiveKey =>
        !string.IsNullOrWhiteSpace(Key)
            ? Key
            : !string.IsNullOrWhiteSpace(Title)
                ? Title
                : Kind.ToString();

    /// <summary>
    /// Converts this column's metadata into a non-generic <see cref="NaTableColumnDefinition"/>.
    /// </summary>
    public NaTableColumnDefinition ToDefinition() =>
        new(
            Key: EffectiveKey,
            Title: Title,
            Kind: Kind,
            Width: Width,
            MinWidth: MinWidth,
            MaxWidth: MaxWidth,
            Sortable: Sortable,
            Filterable: Filterable,
            IsActions: IsActions,
            TrailingAction: TrailingAction,
            HiddenByDefault: HiddenByDefault,
            Stretch: Stretch,
            HeaderTooltip: HeaderTooltip,
            TrueLabel: TrueLabel,
            FalseLabel: FalseLabel);

    /// <inheritdoc />
    public override async Task SetParametersAsync(ParameterView parameters)
    {
        var prevKey = Key;
        var prevTitle = Title;
        var prevKind = Kind;
        var prevSortable = Sortable;
        var prevFilterable = Filterable;
        var prevIsActions = IsActions;
        var prevTrailing = TrailingAction;
        var prevHidden = HiddenByDefault;
        var prevStretch = Stretch;
        var prevWidth = Width;
        var prevAlign = Align;
        var prevClass = Class;
        var prevHeaderClass = HeaderClass;
        var prevFilterOptions = FilterOptions;
        var prevTrueLabel = TrueLabel;
        var prevFalseLabel = FalseLabel;

        await base.SetParametersAsync(parameters);

        if (_initialized && (
            !string.Equals(prevKey, Key, StringComparison.Ordinal) ||
            !string.Equals(prevTitle, Title, StringComparison.Ordinal) ||
            prevKind != Kind ||
            prevSortable != Sortable ||
            prevFilterable != Filterable ||
            prevIsActions != IsActions ||
            prevTrailing != TrailingAction ||
            prevHidden != HiddenByDefault ||
            prevStretch != Stretch ||
            !string.Equals(prevWidth, Width, StringComparison.Ordinal) ||
            !string.Equals(prevAlign, Align, StringComparison.Ordinal) ||
            !string.Equals(prevClass, Class, StringComparison.Ordinal) ||
            !string.Equals(prevHeaderClass, HeaderClass, StringComparison.Ordinal) ||
            !string.Equals(prevTrueLabel, TrueLabel, StringComparison.Ordinal) ||
            !string.Equals(prevFalseLabel, FalseLabel, StringComparison.Ordinal) ||
            !OptionsEqual(prevFilterOptions, FilterOptions)))
        {
            Table?.NotifyColumnChanged();
        }
    }

    /// <inheritdoc />
    protected override void OnInitialized()
    {
        _initialized = true;
        Table?.RegisterColumn(this);
    }

    /// <inheritdoc />
    public void Dispose()
    {
        Table?.UnregisterColumn(this);
    }

    private static bool OptionsEqual(IReadOnlyList<NaFilterOption>? a, IReadOnlyList<NaFilterOption>? b)
    {
        if (ReferenceEquals(a, b))
        {
            return true;
        }

        if (a is null || b is null || a.Count != b.Count)
        {
            return false;
        }

        for (var i = 0; i < a.Count; i++)
        {
            if (a[i] != b[i])
            {
                return false;
            }
        }

        return true;
    }
}
