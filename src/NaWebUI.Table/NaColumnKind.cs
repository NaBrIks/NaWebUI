namespace NaWebUI.Table;

/// <summary>
/// Semantic data kind of a table column controlling default formatting, alignment, sorting, and filter input.
/// </summary>
public enum NaColumnKind
{
    /// <summary>Plain text with case-insensitive substring filtering.</summary>
    Text,

    /// <summary>Enumerated value filtered via exact-match dropdown.</summary>
    Select,

    /// <summary>Boolean flag filtered via true/false/all dropdown.</summary>
    Boolean,

    /// <summary>Numeric value supporting comparison (<c>&gt;</c>, <c>&gt;=</c>, <c>&lt;</c>, <c>&lt;=</c>) and range (<c>min..max</c>) filters.</summary>
    Number,

    /// <summary>Date or timestamp formatted as <c>yyyy.MM.dd</c> with prefix/substring filtering.</summary>
    Date,

    /// <summary>Time duration formatted as <c>HH:mm:ss</c> with exact or comparison filtering.</summary>
    Duration,

    /// <summary>Compact technical codec identifier displayed with tabular alignment.</summary>
    Codec,

    /// <summary>Pixel resolution (<c>Width × Height</c>) rendered in an aligned micro-grid.</summary>
    Resolution,

    /// <summary>Non-filterable utility or action column.</summary>
    None
}
