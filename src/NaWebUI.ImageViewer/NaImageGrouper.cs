namespace NaWebUI.ImageViewer;

/// <summary>
/// Pure helper implementing the always-grouped gallery model for <see cref="NaImageItem"/> sequences.
/// </summary>
public static class NaImageGrouper
{
    /// <summary>
    /// Groups <paramref name="items"/> using <paramref name="activeDefinition"/>.
    /// Returns a single headerless group when <paramref name="activeDefinition"/> is <c>null</c> or
    /// has identifier <c>none</c>/<c>all</c>; otherwise returns groups sorted by label.
    /// </summary>
    /// <param name="items">Source image items.</param>
    /// <param name="activeDefinition">Selected grouping definition, or <c>null</c> for flat view.</param>
    /// <param name="allLabel">Fallback label for the single ungrouped container.</param>
    /// <returns>Always-non-empty list containing either 1 headerless group or sorted titled groups.</returns>
    public static IReadOnlyList<NaImageGroup> GroupItems(
        IReadOnlyList<NaImageItem>? items,
        NaImageGroupByDefinition? activeDefinition,
        string? allLabel = null)
    {
        var list = items ?? [];
        if (activeDefinition is null ||
            string.Equals(activeDefinition.Id, "none", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(activeDefinition.Id, "all", StringComparison.OrdinalIgnoreCase))
        {
            return
            [
                new NaImageGroup(
                    Key: "all",
                    Label: string.IsNullOrWhiteSpace(allLabel) ? "All" : allLabel,
                    Items: list.ToArray(),
                    ShowHeader: false,
                    IsPinned: false,
                    IsCollapsed: false)
            ];
        }

        var buckets = new Dictionary<string, (string Label, List<NaImageItem> Items)>(StringComparer.Ordinal);
        foreach (var item in list)
        {
            var rawKey = activeDefinition.KeySelector(item) ?? string.Empty;
            var key = string.IsNullOrWhiteSpace(rawKey) ? "__empty__" : rawKey.Trim();
            if (!buckets.TryGetValue(key, out var bucket))
            {
                var displaySource = key == "__empty__" ? string.Empty : key;
                var label = activeDefinition.LabelSelector is not null
                    ? activeDefinition.LabelSelector(displaySource)
                    : (string.IsNullOrWhiteSpace(displaySource) ? "—" : displaySource);
                if (string.IsNullOrWhiteSpace(label))
                {
                    label = "—";
                }

                bucket = (label, new List<NaImageItem>());
                buckets[key] = bucket;
            }

            bucket.Items.Add(item);
        }

        return buckets
            .Select(kv => new NaImageGroup(
                Key: kv.Key,
                Label: kv.Value.Label,
                Items: kv.Value.Items,
                ShowHeader: true,
                IsPinned: false,
                IsCollapsed: false))
            .OrderBy(g => g.Label, StringComparer.OrdinalIgnoreCase)
            .ToArray();
    }

    /// <summary>
    /// Creates standard built-in grouping definitions (All, Model, Category, Status).
    /// </summary>
    /// <param name="english">Set <c>true</c> for English labels, <c>false</c> for Russian labels.</param>
    /// <returns>Ordered list of standard grouping definitions.</returns>
    public static IReadOnlyList<NaImageGroupByDefinition> CreateDefaultDefinitions(bool english = false) =>
    [
        new NaImageGroupByDefinition("none", english ? "All" : "Все", _ => "all"),
        new NaImageGroupByDefinition("model", english ? "Model" : "Модель", i => i.Model),
        new NaImageGroupByDefinition("category", english ? "Category" : "Категория", i => i.Category),
        new NaImageGroupByDefinition("status", english ? "Status" : "Статус", i => i.Status)
    ];
}
