using System.Globalization;

namespace NaWebUI.Table;

/// <summary>
/// Pure, testable sorting helper for table columns.
/// </summary>
public static class NaTableSorter
{
    /// <summary>
    /// Advances sort direction in the canonical cycle: <c>None -&gt; Ascending -&gt; Descending -&gt; None</c>.
    /// </summary>
    /// <param name="current">Current sort direction.</param>
    /// <returns>Next sort direction.</returns>
    public static NaSortDirection NextDirection(NaSortDirection current) =>
        current switch
        {
            NaSortDirection.None => NaSortDirection.Ascending,
            NaSortDirection.Ascending => NaSortDirection.Descending,
            NaSortDirection.Descending => NaSortDirection.None,
            _ => NaSortDirection.Ascending
        };

    /// <summary>
    /// Compares two cell values safely with typed comparison and consistent null placement (nulls last).
    /// </summary>
    /// <param name="left">Left cell value.</param>
    /// <param name="right">Right cell value.</param>
    /// <param name="direction">Sort direction.</param>
    /// <returns>Comparison result suitable for <see cref="IComparer{T}"/>.</returns>
    public static int CompareValues(object? left, object? right, NaSortDirection direction = NaSortDirection.Ascending)
    {
        if (direction == NaSortDirection.None || (left is null && right is null))
        {
            return 0;
        }

        if (left is null)
        {
            return 1;
        }

        if (right is null)
        {
            return -1;
        }

        var cmp = CompareNonNull(left, right);
        return direction == NaSortDirection.Descending ? -cmp : cmp;
    }

    /// <summary>
    /// Sorts a sequence of rows using <paramref name="valueSelector"/> and <paramref name="direction"/>.
    /// </summary>
    /// <typeparam name="TItem">Row item type.</typeparam>
    /// <param name="items">Source items.</param>
    /// <param name="valueSelector">Selector extracting the sort key from each row.</param>
    /// <param name="direction">Sort direction.</param>
    /// <returns>Sorted list of items, or original sequence when <paramref name="direction"/> is <see cref="NaSortDirection.None"/>.</returns>
    public static IReadOnlyList<TItem> Sort<TItem>(
        IEnumerable<TItem> items,
        Func<TItem, object?> valueSelector,
        NaSortDirection direction)
    {
        ArgumentNullException.ThrowIfNull(items);
        ArgumentNullException.ThrowIfNull(valueSelector);

        if (direction == NaSortDirection.None)
        {
            return items is IReadOnlyList<TItem> list ? list : items.ToList();
        }

        return items
            .OrderBy(static item => item, Comparer<TItem>.Create((a, b) => CompareValues(valueSelector(a), valueSelector(b), direction)))
            .ToList();
    }

    private static int CompareNonNull(object a, object b)
    {
        if (a is string sa && b is string sb)
        {
            return StringComparer.CurrentCultureIgnoreCase.Compare(sa, sb);
        }

        if (a is DateTimeOffset dtoA && b is DateTimeOffset dtoB)
        {
            return dtoA.CompareTo(dtoB);
        }

        if (a is DateTime dtA && b is DateTime dtB)
        {
            return dtA.CompareTo(dtB);
        }

        if (a is DateOnly dA && b is DateOnly dB)
        {
            return dA.CompareTo(dB);
        }

        if (a is TimeSpan tsA && b is TimeSpan tsB)
        {
            return tsA.CompareTo(tsB);
        }

        if (a is bool boolA && b is bool boolB)
        {
            return boolA.CompareTo(boolB);
        }

        if (NaTableFilterEngine.TryGetDecimal(a, out var numA) && NaTableFilterEngine.TryGetDecimal(b, out var numB))
        {
            return numA.CompareTo(numB);
        }

        if (a is IComparable compA && a.GetType() == b.GetType())
        {
            return compA.CompareTo(b);
        }

        var strA = Convert.ToString(a, CultureInfo.CurrentCulture);
        var strB = Convert.ToString(b, CultureInfo.CurrentCulture);
        return StringComparer.CurrentCultureIgnoreCase.Compare(strA, strB);
    }
}
