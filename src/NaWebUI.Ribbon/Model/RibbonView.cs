namespace NaWebUI.Ribbon;

/// <summary>
/// Projected ribbon layout filtered by visible actions and merged with contextual contributions.
/// </summary>
/// <param name="Leading">Visible placements in the leading zone.</param>
/// <param name="Tabs">Visible tabs and projected groups.</param>
/// <param name="Trailing">Visible placements in the trailing zone.</param>
/// <param name="Actions">Lookup map of active visible actions.</param>
public sealed record RibbonView(
    RibbonPlacement[] Leading,
    RibbonTab[] Tabs,
    RibbonPlacement[] Trailing,
    IReadOnlyDictionary<string, ActionDescription> Actions)
{
    /// <summary>
    /// Identifiers belonging to transient contextual contributions that cannot be persisted or edited.
    /// </summary>
    public IReadOnlySet<string> TransientIds { get; init; } = new HashSet<string>(StringComparer.Ordinal);

    /// <summary>
    /// Creates a visible view from a persisted layout document, action states, and optional contributions.
    /// </summary>
    /// <param name="document">Persisted layout document.</param>
    /// <param name="descriptions">Available action descriptions.</param>
    /// <param name="contributions">Optional transient contextual contributions.</param>
    /// <param name="editing">When <c>true</c>, retains empty groups so users can drop items into them.</param>
    /// <returns>The projected <see cref="RibbonView"/>.</returns>
    public static RibbonView Create(
        RibbonDocument document,
        IEnumerable<ActionDescription> descriptions,
        IEnumerable<RibbonContribution>? contributions = null,
        bool editing = false)
    {
        var actions = new Dictionary<string, ActionDescription>(StringComparer.Ordinal);
        foreach (var description in descriptions)
        {
            if (!description.Visible)
            {
                continue;
            }

            var safe = description.Navigation is { } target && !target.IsSafe()
                ? description with { Navigation = null, Enabled = false }
                : description;
            actions.Add(description.ActionKey, safe);
        }

        HashSet<string> ids = new(StringComparer.Ordinal);
        HashSet<string> transient = new(StringComparer.Ordinal);
        HashSet<string> owners = new(StringComparer.Ordinal);
        var leading = document.Leading.Where(Visible).ToList();
        var tabs = document.Tabs.Where(VisibleTab).Select(Project).ToList();
        var trailing = document.Trailing.Where(Visible).ToList();

        foreach (var item in document.Placements())
        {
            ids.Add(item.Id);
        }

        foreach (var tab in document.Tabs)
        {
            ids.Add(tab.Id);
            foreach (var group in tab.Groups)
            {
                ids.Add(group.Id);
            }
        }

        foreach (var contribution in contributions ?? [])
        {
            if (!owners.Add(contribution.OwnerId))
            {
                throw new ArgumentException($"Duplicate ribbon contribution owner '{contribution.OwnerId}'.");
            }

            foreach (var item in contribution.Leading ?? [])
            {
                Register(item.Id);
                if (Visible(item))
                {
                    leading.Add(item);
                }
            }

            foreach (var tab in contribution.Tabs)
            {
                Register(tab.Id);
                foreach (var group in tab.Groups)
                {
                    Register(group.Id);
                    foreach (var item in group.Items)
                    {
                        Register(item.Id);
                    }
                }

                if (VisibleTab(tab))
                {
                    tabs.Add(Project(tab));
                }
            }

            foreach (var item in contribution.Trailing ?? [])
            {
                Register(item.Id);
                if (Visible(item))
                {
                    trailing.Add(item);
                }
            }
        }

        return new RibbonView([.. leading], [.. tabs], [.. trailing], actions) { TransientIds = transient };

        bool Visible(RibbonPlacement item) => actions.ContainsKey(item.ActionKey);
        bool VisibleTab(RibbonTab tab) => tab.ActivationKey is null || actions.ContainsKey(tab.ActivationKey);

        RibbonTab Project(RibbonTab tab) => tab with
        {
            Groups = tab.Groups
                .Select(group => group with { Items = group.Items.Where(Visible).ToArray() })
                .Where(group => editing || group.Items.Length > 0)
                .ToArray()
        };

        void Register(string id)
        {
            if (!ids.Add(id))
            {
                throw new ArgumentException($"Duplicate ribbon contribution node identifier '{id}'.");
            }

            transient.Add(id);
        }
    }
}
