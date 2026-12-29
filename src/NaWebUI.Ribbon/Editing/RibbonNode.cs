namespace NaWebUI.Ribbon;

internal sealed record RibbonNode(string Id, string ParentId, int Index, object Value)
{
    internal string? TemplateId => Value switch
    {
        RibbonPlacement placement => placement.TemplateId,
        RibbonGroup group => group.TemplateId,
        RibbonTab tab => tab.TemplateId,
        _ => null
    };

    internal string? ActionKey => Value switch
    {
        RibbonPlacement placement => placement.ActionKey,
        RibbonTab tab => tab.ActivationKey,
        _ => null
    };

    internal string? Title => Value switch
    {
        RibbonPlacement placement => placement.TitleOverride,
        RibbonGroup group => group.Title,
        RibbonTab tab => tab.Title,
        _ => null
    };

    internal bool Pinned => Value switch
    {
        RibbonPlacement placement => placement.UserPinned,
        RibbonGroup group => group.UserPinned,
        RibbonTab tab => tab.UserPinned,
        _ => false
    };

    internal static Dictionary<string, RibbonNode> BuildIndex(RibbonDocument document)
    {
        Dictionary<string, RibbonNode> result = new(StringComparer.Ordinal);
        AddItems(document.Leading, RibbonDocument.LeadingId);
        AddItems(document.Trailing, RibbonDocument.TrailingId);
        for (var t = 0; t < document.Tabs.Length; t++)
        {
            var tab = document.Tabs[t];
            result.Add(tab.Id, new RibbonNode(tab.Id, RibbonDocument.RootId, t, tab));
            for (var g = 0; g < tab.Groups.Length; g++)
            {
                var group = tab.Groups[g];
                result.Add(group.Id, new RibbonNode(group.Id, tab.Id, g, group));
                AddItems(group.Items, group.Id);
            }
        }

        return result;

        void AddItems(RibbonPlacement[] items, string parentId)
        {
            for (var i = 0; i < items.Length; i++)
            {
                result.Add(items[i].Id, new RibbonNode(items[i].Id, parentId, i, items[i]));
            }
        }
    }
}
