using NaWebUI.ImageViewer;
using Xunit;

namespace NaWebUI.Tests;

public sealed class ImageViewerGroupingTests
{
    private static readonly NaImageItem[] SampleItems =
    [
        new("1", "/img/1.png", Title: "Frame 1", Model: "Alpha", Category: "Cam-B", Status: "OK"),
        new("2", "/img/2.png", Title: "Frame 2", Model: "Beta", Category: "Cam-A", Status: "Alert"),
        new("3", "/img/3.png", Title: "Frame 3", Model: "Alpha", Category: "Cam-A", Status: "OK"),
        new("4", "/img/4.png", Title: "Frame 4", Model: null, Category: "Cam-B", Status: "Pending"),
    ];

    [Fact]
    public void FlatGroupingReturnsSingleHeaderlessGroup()
    {
        var withNull = NaImageGrouper.GroupItems(SampleItems, activeDefinition: null, allLabel: "Все кадры");
        Assert.Single(withNull);
        Assert.Equal("all", withNull[0].Key);
        Assert.Equal("Все кадры", withNull[0].Label);
        Assert.False(withNull[0].ShowHeader);
        Assert.Equal(4, withNull[0].Items.Count);

        var defs = NaImageGrouper.CreateDefaultDefinitions(english: true);
        var withNone = NaImageGrouper.GroupItems(SampleItems, defs[0]);
        Assert.Single(withNone);
        Assert.False(withNone[0].ShowHeader);
    }

    [Fact]
    public void DynamicGroupingSwitchesByModelCategoryAndStatus()
    {
        var defs = NaImageGrouper.CreateDefaultDefinitions(english: true).ToDictionary(d => d.Id);

        var byModel = NaImageGrouper.GroupItems(SampleItems, defs["model"]);
        Assert.Equal(3, byModel.Count);
        Assert.All(byModel, g => Assert.True(g.ShowHeader));
        Assert.Equal(["Alpha", "Beta", "—"], byModel.Select(g => g.Label).ToArray());
        Assert.Equal(2, byModel.Single(g => g.Label == "Alpha").Items.Count);

        var byCategory = NaImageGrouper.GroupItems(SampleItems, defs["category"]);
        Assert.Equal(["Cam-A", "Cam-B"], byCategory.Select(g => g.Label).ToArray());
        Assert.All(byCategory, g => Assert.Equal(2, g.Items.Count));

        var byStatus = NaImageGrouper.GroupItems(SampleItems, defs["status"]);
        Assert.Equal(["Alert", "OK", "Pending"], byStatus.Select(g => g.Label).ToArray());
    }

    [Fact]
    public void PinnedGroupsPreserveFlag()
    {
        var pinned = new NaImageGroup(
            Key: "baseline",
            Label: "Baseline",
            Items: [SampleItems[0], SampleItems[1]],
            ShowHeader: true,
            IsPinned: true,
            IsCollapsed: false);

        Assert.True(pinned.IsPinned);
        Assert.True(pinned.ShowHeader);
        Assert.False(pinned.IsCollapsed);
        Assert.Equal(2, pinned.Items.Count);
    }
}
