using NaWebUI.Guide;
using Xunit;

namespace NaWebUI.Tests;

public sealed class GuideDocumentTests
{
    [Fact]
    public void ValidatorAcceptsValidDocumentAndRejectsBrokenReferences()
    {
        var valid = new NaGuideDocument
        {
            Title = "Valid",
            Views = [new("v1", "View 1")],
            Columns = [new("c1", "Col 1", "1"), new("c2", "Col 2", "2")],
            Contours = [new("outer", "Outer", NaGuideTone.Blue), new("inner", "Inner", NaGuideTone.Teal, ParentContourId: "outer")],
            Nodes =
            [
                new() { Id = "n1", Title = "One", ContourId = "outer", Col = "c1" },
                new() { Id = "n2", Title = "Two", ContourId = "inner", Col = "c2" },
            ],
            Edges = [new("e1", "n1", "n2", "next")],
            Slices = [new("s1", "Slice", ["n1", "n2"], ["e1"])],
            Flows = [new("f1", "n1", NaGuideTone.Blue, ["n1", "n2"], [new("e1")])],
        };

        Assert.Empty(NaGuideValidator.Validate(valid));

        var invalid = valid with
        {
            Nodes = [.. valid.Nodes, new() { Id = "n1", Title = "Duplicate" }],
            Edges = [.. valid.Edges, new("e-bad", "n1", "missing-node")],
            Flows = [new("f-bad", "missing-trigger", NaGuideTone.Amber, ["missing-target"], [new("missing-edge")])],
        };

        var errors = NaGuideValidator.Validate(invalid);
        Assert.Contains(errors, e => e.Code == "node.id_duplicate");
        Assert.Contains(errors, e => e.Code == "edge.to_missing");
        Assert.Contains(errors, e => e.Code == "flow.trigger_missing");
        Assert.Contains(errors, e => e.Code == "flow.target_missing");
        Assert.Contains(errors, e => e.Code == "flow.edge_missing");
        Assert.Throws<InvalidOperationException>(() => NaGuideValidator.ThrowIfInvalid(invalid));
    }

    [Fact]
    public void GuideHelpDescriptorIsPopulated()
    {
        var help = NaGuideHelp.Default;
        Assert.Equal("na-guide", help.Key);
        Assert.NotEmpty(help.Sections);
        Assert.All(help.Sections, s => Assert.NotEmpty(s.Items));
    }
}
