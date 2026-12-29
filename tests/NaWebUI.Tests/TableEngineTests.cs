using NaWebUI.Table;
using Xunit;

namespace NaWebUI.Tests;

public sealed class TableEngineTests
{
    [Fact]
    public void MatchesTextSelectAndBoolean()
    {
        Assert.True(NaTableFilterEngine.Matches(NaColumnKind.Text, "Camera North-01", "north"));
        Assert.False(NaTableFilterEngine.Matches(NaColumnKind.Text, "Camera North-01", "south"));
        Assert.True(NaTableFilterEngine.Matches(NaColumnKind.Text, "anything", "   "));

        Assert.True(NaTableFilterEngine.Matches(NaColumnKind.Select, "H.265", "h.265"));
        Assert.False(NaTableFilterEngine.Matches(NaColumnKind.Select, "H.265", "H.264"));
        Assert.True(NaTableFilterEngine.Matches(NaColumnKind.Select, "H.265", ""));

        Assert.True(NaTableFilterEngine.Matches(NaColumnKind.Boolean, true, "true"));
        Assert.False(NaTableFilterEngine.Matches(NaColumnKind.Boolean, true, "false"));
        Assert.True(NaTableFilterEngine.Matches(NaColumnKind.Boolean, "false", "false"));
        Assert.False(NaTableFilterEngine.Matches(NaColumnKind.Boolean, null, "true"));
    }

    [Theory]
    [InlineData(10, "10", true)]
    [InlineData(10, "11", false)]
    [InlineData(15, ">10", true)]
    [InlineData(10, ">10", false)]
    [InlineData(10, ">=10", true)]
    [InlineData(9, ">=10", false)]
    [InlineData(5, "<10", true)]
    [InlineData(10, "<10", false)]
    [InlineData(10, "<=10", true)]
    [InlineData(11, "<=10", false)]
    [InlineData(15, "10..20", true)]
    [InlineData(10, "10..20", true)]
    [InlineData(20, "10..20", true)]
    [InlineData(25, "10..20", false)]
    [InlineData(25, "10..", true)]
    [InlineData(5, "..10", true)]
    [InlineData(15, "..10", false)]
    [InlineData(10, "abc", false)]
    public void MatchesNumberExpressions(int value, string filter, bool expected)
    {
        Assert.Equal(expected, NaTableFilterEngine.Matches(NaColumnKind.Number, value, filter));
    }

    [Fact]
    public void InvalidNumberFilterIsFlagged()
    {
        Assert.False(NaTableFilterEngine.IsNumberFilterValid("abc"));
        Assert.False(NaTableFilterEngine.IsNumberFilterValid("10..xyz"));
        Assert.False(NaTableFilterEngine.IsNumberFilterValid(">=nope"));
        Assert.True(NaTableFilterEngine.IsNumberFilterValid("10..20"));
        Assert.True(NaTableFilterEngine.IsNumberFilterValid(""));
    }

    [Fact]
    public void MatchesDateAndDuration()
    {
        var date = new DateOnly(2026, 12, 28);
        Assert.True(NaTableFilterEngine.Matches(NaColumnKind.Date, date, "2026.12.28"));
        Assert.True(NaTableFilterEngine.Matches(NaColumnKind.Date, date, "2026-12-28"));
        Assert.True(NaTableFilterEngine.Matches(NaColumnKind.Date, date, "2026.12"));
        Assert.False(NaTableFilterEngine.Matches(NaColumnKind.Date, date, "2025.12.28"));

        var duration = TimeSpan.FromMinutes(12) + TimeSpan.FromSeconds(34);
        Assert.True(NaTableFilterEngine.Matches(NaColumnKind.Duration, duration, "00:12:34"));
        Assert.True(NaTableFilterEngine.Matches(NaColumnKind.Duration, duration, ">00:10:00"));
        Assert.False(NaTableFilterEngine.Matches(NaColumnKind.Duration, duration, "<00:10:00"));
        Assert.True(NaTableFilterEngine.Matches(NaColumnKind.Duration, duration, "00:10:00..00:15:00"));
        Assert.False(NaTableFilterEngine.Matches(NaColumnKind.Duration, duration, "00:15:00..00:20:00"));
        Assert.Equal("00:12:34", NaTableFilterEngine.FormatDuration(duration));
    }

    [Fact]
    public void SorterCyclesDirectionAndPlacesNullsLast()
    {
        Assert.Equal(NaSortDirection.Ascending, NaTableSorter.NextDirection(NaSortDirection.None));
        Assert.Equal(NaSortDirection.Descending, NaTableSorter.NextDirection(NaSortDirection.Ascending));
        Assert.Equal(NaSortDirection.None, NaTableSorter.NextDirection(NaSortDirection.Descending));

        var rows = new (string Name, int? Score)[]
        {
            ("B", 20),
            ("NullRow", null),
            ("A", 5),
            ("C", 100),
        };

        var asc = NaTableSorter.Sort(rows, r => r.Score, NaSortDirection.Ascending);
        Assert.Equal(["A", "B", "C", "NullRow"], asc.Select(r => r.Name).ToArray());

        var desc = NaTableSorter.Sort(rows, r => r.Score, NaSortDirection.Descending);
        Assert.Equal(["C", "B", "A", "NullRow"], desc.Select(r => r.Name).ToArray());

        var none = NaTableSorter.Sort(rows, r => r.Score, NaSortDirection.None);
        Assert.Equal(["B", "NullRow", "A", "C"], none.Select(r => r.Name).ToArray());
    }
}
