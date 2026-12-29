namespace NaWebUI.Ribbon;

/// <summary>
/// Enforces per-node edit permissions and protects host-defined baseline layouts.
/// </summary>
public sealed class RibbonEditPolicy
{
    private readonly Dictionary<string, RibbonEditRules> _rules;
    private readonly Dictionary<string, RibbonNode> _baseline;
    private readonly HashSet<string> _knownTemplates;
    private readonly bool _hasBaseline;
    private readonly bool _restrictTemplates;

    /// <summary>
    /// Initializes an edit policy with an optional baseline snapshot and per-node rule overrides.
    /// </summary>
    /// <param name="baseline">Optional reference document whose protected nodes are validated.</param>
    /// <param name="rules">Optional dictionary mapping node identifiers to allowed <see cref="RibbonEditRules"/>.</param>
    /// <param name="restrictTemplates">When <c>true</c>, forbids adding new host template identifiers outside the baseline.</param>
    public RibbonEditPolicy(
        RibbonDocument? baseline = null,
        IReadOnlyDictionary<string, RibbonEditRules>? rules = null,
        bool restrictTemplates = false)
    {
        _rules = rules is null
            ? new Dictionary<string, RibbonEditRules>(StringComparer.Ordinal)
            : new Dictionary<string, RibbonEditRules>(rules, StringComparer.Ordinal);
        _hasBaseline = baseline is not null;
        _restrictTemplates = restrictTemplates;
        _baseline = baseline is null
            ? new Dictionary<string, RibbonNode>(StringComparer.Ordinal)
            : RibbonNode.BuildIndex(RibbonDocument.Parse(baseline.ToJson()));
        _knownTemplates = _baseline.Values
            .Select(node => node.TemplateId)
            .OfType<string>()
            .Concat(baseline?.SuppressedDefaultIds ?? [])
            .ToHashSet(StringComparer.Ordinal);
    }

    /// <summary>
    /// Returns allowed edit rules for the specified node identifier.
    /// </summary>
    /// <param name="id">Node identifier.</param>
    /// <returns>Permitted rule flags (defaults to <see cref="RibbonEditRules.All"/>).</returns>
    public RibbonEditRules RulesFor(string id) => _rules.GetValueOrDefault(id, RibbonEditRules.All);

    /// <summary>
    /// Derives a policy enforcing the same rules against a new host baseline with template restriction enabled.
    /// </summary>
    /// <param name="baseline">Baseline ribbon document.</param>
    /// <returns>A new policy bound to <paramref name="baseline"/>.</returns>
    public RibbonEditPolicy WithBaseline(RibbonDocument baseline) => new(baseline, _rules, restrictTemplates: true);

    internal void Demand(string id, RibbonEditRules rule)
    {
        if ((RulesFor(id) & rule) != rule)
        {
            throw new ArgumentException($"Operation '{rule}' is forbidden for node '{id}'.");
        }
    }

    /// <summary>
    /// Validates a candidate layout document against structural constraints and baseline rules.
    /// </summary>
    /// <param name="document">Candidate ribbon document.</param>
    public void Validate(RibbonDocument document)
    {
        document.Validate();
        if (!_hasBaseline)
        {
            return;
        }

        var nodes = RibbonNode.BuildIndex(document);
        foreach (var (id, original) in _baseline)
        {
            if (!nodes.TryGetValue(id, out var current))
            {
                Demand(id, RibbonEditRules.Remove);
                continue;
            }

            if (original.Value.GetType() != current.Value.GetType() ||
                original.TemplateId != current.TemplateId ||
                original.ActionKey != current.ActionKey)
            {
                throw new ArgumentException($"Identity of ribbon node '{id}' changed.");
            }

            if (original.ParentId != current.ParentId)
            {
                Demand(id, RibbonEditRules.Move);
                Demand(current.ParentId, RibbonEditRules.AddChildren);
            }

            if (original.Title != current.Title)
            {
                Demand(id, RibbonEditRules.Rename);
            }

            if (original.Value is RibbonPlacement originalItem &&
                current.Value is RibbonPlacement currentItem &&
                (originalItem.Size != currentItem.Size ||
                 originalItem.IconOverride != currentItem.IconOverride ||
                 originalItem.ShowLabel != currentItem.ShowLabel))
            {
                Demand(id, RibbonEditRules.ChangePresentation);
            }

            if (original.Value is RibbonTab originalTab &&
                current.Value is RibbonTab currentTab &&
                originalTab.Alignment != currentTab.Alignment)
            {
                Demand(id, RibbonEditRules.ChangePresentation);
            }

            if (original.Pinned != current.Pinned)
            {
                Demand(id, RibbonEditRules.ChangePresentation);
            }
        }

        foreach (var (id, node) in nodes)
        {
            if (_baseline.ContainsKey(id))
            {
                continue;
            }

            if (_restrictTemplates &&
                (node.TemplateId is not null || node.Value is RibbonTab { ActivationKey: not null }))
            {
                throw new ArgumentException("Only the host application can introduce template nodes.");
            }

            Demand(node.ParentId, RibbonEditRules.AddChildren);
        }

        if (_restrictTemplates && document.SuppressedDefaultIds.Any(id => !_knownTemplates.Contains(id)))
        {
            throw new ArgumentException("Suppressed default identifier does not exist in baseline.");
        }

        foreach (var parent in _baseline.Values.Where(Fixed).Select(node => node.ParentId).Distinct(StringComparer.Ordinal))
        {
            var original = _baseline.Values
                .Where(node => node.ParentId == parent && Fixed(node) && nodes.ContainsKey(node.Id))
                .OrderBy(node => node.Index)
                .Select(node => node.Id);
            var current = nodes.Values
                .Where(node => node.ParentId == parent && _baseline.ContainsKey(node.Id) && Fixed(node))
                .OrderBy(node => node.Index)
                .Select(node => node.Id);
            if (!original.SequenceEqual(current, StringComparer.Ordinal))
            {
                throw new ArgumentException("Relative order of protected ribbon nodes changed.");
            }
        }
    }

    private bool Fixed(RibbonNode node) => !RulesFor(node.Id).HasFlag(RibbonEditRules.Move);
}
