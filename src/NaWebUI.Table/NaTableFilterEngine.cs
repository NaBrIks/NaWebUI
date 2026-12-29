using System.Globalization;

namespace NaWebUI.Table;

/// <summary>
/// Pure, testable filtering and formatting engine for <see cref="NaColumnKind"/> values.
/// </summary>
public static class NaTableFilterEngine
{
    /// <summary>
    /// Evaluates whether <paramref name="rawValue"/> matches <paramref name="filter"/> for the specified column kind.
    /// </summary>
    /// <param name="kind">Semantic column kind.</param>
    /// <param name="rawValue">Raw cell value.</param>
    /// <param name="filter">User-entered filter expression.</param>
    /// <returns><c>true</c> if the value matches the filter.</returns>
    public static bool Matches(NaColumnKind kind, object? rawValue, string? filter) =>
        kind switch
        {
            NaColumnKind.Text or NaColumnKind.Codec or NaColumnKind.Resolution => MatchesText(rawValue, filter),
            NaColumnKind.Select => MatchesSelect(rawValue, filter),
            NaColumnKind.Boolean => MatchesBoolean(rawValue, filter),
            NaColumnKind.Number => MatchesNumber(rawValue, filter),
            NaColumnKind.Date => MatchesDate(rawValue, filter),
            NaColumnKind.Duration => MatchesDuration(rawValue, filter),
            _ => true
        };

    /// <summary>Performs case-insensitive substring matching.</summary>
    /// <param name="rawValue">Raw cell value.</param>
    /// <param name="filter">Search substring.</param>
    public static bool MatchesText(object? rawValue, string? filter)
    {
        var needle = filter?.Trim() ?? "";
        if (needle.Length == 0) return true;
        var text = rawValue switch
        {
            null => null,
            string s => s,
            _ => Convert.ToString(rawValue, CultureInfo.CurrentCulture)
        };
        return text is not null && text.Contains(needle, StringComparison.CurrentCultureIgnoreCase);
    }

    /// <summary>Performs case-insensitive exact value matching for enumerated dropdown filters.</summary>
    /// <param name="rawValue">Raw cell value.</param>
    /// <param name="filter">Selected option value.</param>
    public static bool MatchesSelect(object? rawValue, string? filter) =>
        string.IsNullOrEmpty(filter) || string.Equals(FormatSelectValue(rawValue), filter, StringComparison.CurrentCultureIgnoreCase);

    /// <summary>Performs boolean matching against <c>"true"</c> or <c>"false"</c>.</summary>
    /// <param name="rawValue">Raw cell value.</param>
    /// <param name="filter">Filter token (<c>"true"</c> or <c>"false"</c>).</param>
    public static bool MatchesBoolean(object? rawValue, string? filter)
    {
        if (string.IsNullOrEmpty(filter)) return true;
        var expected = string.Equals(filter, "true", StringComparison.OrdinalIgnoreCase);
        return rawValue switch
        {
            bool b => b == expected,
            string s when bool.TryParse(s, out var parsed) => parsed == expected,
            _ => false
        };
    }

    /// <summary>
    /// Matches numeric values against expressions (<c>n</c>, <c>&gt;n</c>, <c>&gt;=n</c>, <c>&lt;n</c>, <c>&lt;=n</c>, <c>min..max</c>).
    /// </summary>
    /// <param name="rawValue">Raw cell value.</param>
    /// <param name="filter">Numeric filter expression.</param>
    public static bool MatchesNumber(object? rawValue, string? filter)
    {
        var (isValid, predicate) = EvaluateNumberFilter(filter);
        if (predicate is null) return isValid;
        return TryGetDecimal(rawValue, out var value) && predicate(value);
    }

    /// <summary>
    /// Parses a numeric filter expression and returns its validity flag and optional predicate.
    /// </summary>
    /// <param name="filter">Numeric filter expression (<c>n</c>, <c>&gt;n</c>, <c>&gt;=n</c>, <c>&lt;n</c>, <c>&lt;=n</c>, <c>min..max</c>).</param>
    /// <returns>Tuple containing <c>IsValid</c> and the compiled predicate (or <c>null</c> when empty/incomplete).</returns>
    public static (bool IsValid, Func<decimal, bool>? Predicate) EvaluateNumberFilter(string? filter)
    {
        var text = filter?.Trim() ?? "";
        if (text.Length == 0) return (true, null);

        var rangeIndex = text.IndexOf("..", StringComparison.Ordinal);
        if (rangeIndex >= 0)
        {
            var left = text[..rangeIndex].Trim();
            var right = text[(rangeIndex + 2)..].Trim();
            if (left.Length == 0 && right.Length == 0) return (true, null);

            var hasMin = left.Length > 0;
            var hasMax = right.Length > 0;
            decimal min = 0, max = 0;
            if ((hasMin && !TryParseDecimal(left, out min)) || (hasMax && !TryParseDecimal(right, out max)))
                return (false, null);

            if (hasMin && hasMax) return (true, v => v >= min && v <= max);
            return hasMin ? (true, v => v >= min) : (true, v => v <= max);
        }

        var op = ExtractComparisonOperator(text, out var rest);
        if (op is not null)
        {
            if (rest.Length == 0 || rest is "-" or "+") return (true, null);
            if (!TryParseDecimal(rest, out var target)) return (false, null);
            return (true, op switch
            {
                ">=" => v => v >= target,
                "<=" => v => v <= target,
                ">" => v => v > target,
                "<" => v => v < target,
                _ => v => v == target
            });
        }

        if (text is "-" or "+") return (true, null);
        return TryParseDecimal(text, out var exact) ? (true, v => v == exact) : (false, null);
    }

    /// <summary>Returns whether a numeric filter expression is syntactically valid.</summary>
    /// <param name="filter">Numeric filter expression.</param>
    public static bool IsNumberFilterValid(string? filter) => EvaluateNumberFilter(filter).IsValid;

    /// <summary>Matches date values normalized to <c>yyyy.MM.dd</c>, supporting exact dates and prefixes/substrings.</summary>
    /// <param name="rawValue">Raw cell value.</param>
    /// <param name="filter">Date expression or partial prefix.</param>
    public static bool MatchesDate(object? rawValue, string? filter)
    {
        var needle = filter?.Trim() ?? "";
        if (needle.Length == 0) return true;
        if (!TryGetLocalDate(rawValue, out var actual)) return false;

        if (DateOnly.TryParseExact(
                needle,
                ["yyyy.MM.dd", "yyyy-MM-dd", "dd.MM.yyyy"],
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var target))
        {
            return actual == target;
        }

        var normalized = needle.Replace('-', '.').Replace('/', '.');
        return actual.ToString("yyyy.MM.dd", CultureInfo.InvariantCulture)
            .Contains(normalized, StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>Matches duration values (<see cref="TimeSpan"/> or <c>HH:mm:ss</c> strings) via exact, prefix, or comparison expressions.</summary>
    /// <param name="rawValue">Raw cell value.</param>
    /// <param name="filter">Duration text or comparison expression (<c>&gt;00:05:00</c>, <c>00:01:00..00:10:00</c>).</param>
    public static bool MatchesDuration(object? rawValue, string? filter)
    {
        var text = filter?.Trim() ?? "";
        if (text.Length == 0) return true;
        if (!TryGetDuration(rawValue, out var actual)) return false;

        var rangeIndex = text.IndexOf("..", StringComparison.Ordinal);
        if (rangeIndex >= 0)
        {
            var left = text[..rangeIndex].Trim();
            var right = text[(rangeIndex + 2)..].Trim();
            if (left.Length == 0 && right.Length == 0) return true;

            TimeSpan min = default, max = default;
            var hasMin = left.Length > 0;
            var hasMax = right.Length > 0;
            if ((hasMin && !TryParseDuration(left, out min)) || (hasMax && !TryParseDuration(right, out max)))
                return false;

            return (!hasMin || actual >= min) && (!hasMax || actual <= max);
        }

        var op = ExtractComparisonOperator(text, out var rest);
        if (op is not null)
        {
            if (rest.Length == 0) return true;
            if (!TryParseDuration(rest, out var target)) return false;
            return op switch
            {
                ">=" => actual >= target,
                "<=" => actual <= target,
                ">" => actual > target,
                "<" => actual < target,
                _ => actual == target
            };
        }

        return TryParseDuration(text, out var exact)
            ? actual == exact
            : FormatDuration(actual).Contains(text, StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>Converts a raw value to a stable string key for <see cref="NaColumnKind.Select"/> filters.</summary>
    /// <param name="rawValue">Raw cell value.</param>
    public static string FormatSelectValue(object? rawValue) =>
        rawValue switch
        {
            null => "",
            string s => s,
            Enum e => e.ToString(),
            _ => Convert.ToString(rawValue, CultureInfo.CurrentCulture) ?? ""
        };

    /// <summary>Formats a cell value using NaWebUI display conventions.</summary>
    /// <param name="kind">Semantic column kind.</param>
    /// <param name="rawValue">Raw cell value.</param>
    /// <param name="trueLabel">Display text for <c>true</c>.</param>
    /// <param name="falseLabel">Display text for <c>false</c>.</param>
    public static string? FormatValue(NaColumnKind kind, object? rawValue, string trueLabel = "Да", string falseLabel = "Нет") =>
        rawValue switch
        {
            null => null,
            bool b => b ? trueLabel : falseLabel,
            DateTimeOffset dto => dto.ToLocalTime().ToString("yyyy.MM.dd HH:mm", CultureInfo.InvariantCulture),
            DateTime dt => (dt.Kind == DateTimeKind.Utc ? dt.ToLocalTime() : dt).ToString("yyyy.MM.dd HH:mm", CultureInfo.InvariantCulture),
            DateOnly d => d.ToString("yyyy.MM.dd", CultureInfo.InvariantCulture),
            TimeSpan ts => FormatDuration(ts),
            IFormattable formattable => formattable.ToString(null, CultureInfo.CurrentCulture),
            _ => rawValue.ToString()
        };

    /// <summary>Formats a <see cref="TimeSpan"/> as <c>HH:mm:ss</c> (or <c>d.HH:mm:ss</c> when 24 hours or longer).</summary>
    /// <param name="value">Duration value.</param>
    public static string FormatDuration(TimeSpan value)
    {
        var abs = value.Duration();
        var prefix = value < TimeSpan.Zero ? "-" : "";
        return abs.Days > 0
            ? $"{prefix}{abs.Days}.{abs.Hours:00}:{abs.Minutes:00}:{abs.Seconds:00}"
            : $"{prefix}{abs.Hours:00}:{abs.Minutes:00}:{abs.Seconds:00}";
    }

    /// <summary>Attempts to convert a raw value into a <see cref="decimal"/>.</summary>
    /// <param name="value">Raw value.</param>
    /// <param name="result">Parsed decimal when successful.</param>
    public static bool TryGetDecimal(object? value, out decimal result)
    {
        switch (value)
        {
            case decimal d: result = d; return true;
            case int i: result = i; return true;
            case long l: result = l; return true;
            case short s: result = s; return true;
            case byte b: result = b; return true;
            case sbyte sb: result = sb; return true;
            case ushort us: result = us; return true;
            case uint ui: result = ui; return true;
            case ulong ul: result = ul; return true;
            case double dbl when !double.IsNaN(dbl) && !double.IsInfinity(dbl)
                                 && dbl >= (double)decimal.MinValue && dbl <= (double)decimal.MaxValue:
                result = (decimal)dbl;
                return true;
            case float flt when !float.IsNaN(flt) && !float.IsInfinity(flt):
                result = (decimal)flt;
                return true;
            case string str:
                return TryParseDecimal(str, out result);
            default:
                result = 0;
                return false;
        }
    }

    /// <summary>Attempts to extract a local <see cref="DateOnly"/> from a raw value.</summary>
    /// <param name="rawValue">Raw value.</param>
    /// <param name="date">Extracted date when successful.</param>
    public static bool TryGetLocalDate(object? rawValue, out DateOnly date)
    {
        switch (rawValue)
        {
            case DateOnly d:
                date = d;
                return true;
            case DateTime dt:
                date = DateOnly.FromDateTime(dt.Kind == DateTimeKind.Utc ? dt.ToLocalTime() : dt);
                return true;
            case DateTimeOffset dto:
                date = DateOnly.FromDateTime(dto.ToLocalTime().DateTime);
                return true;
            case string s when DateOnly.TryParseExact(s.Trim(), ["yyyy.MM.dd", "yyyy-MM-dd", "dd.MM.yyyy"],
                CultureInfo.InvariantCulture, DateTimeStyles.None, out var exactDate):
                date = exactDate;
                return true;
            case string s when DateTimeOffset.TryParse(s, CultureInfo.CurrentCulture, DateTimeStyles.None, out var parsedDto):
                date = DateOnly.FromDateTime(parsedDto.ToLocalTime().DateTime);
                return true;
            case string s when DateOnly.TryParse(s, CultureInfo.CurrentCulture, out var parsedDate):
                date = parsedDate;
                return true;
            default:
                date = default;
                return false;
        }
    }

    /// <summary>Attempts to extract a <see cref="TimeSpan"/> from a raw value.</summary>
    /// <param name="rawValue">Raw value.</param>
    /// <param name="duration">Extracted duration when successful.</param>
    public static bool TryGetDuration(object? rawValue, out TimeSpan duration)
    {
        switch (rawValue)
        {
            case TimeSpan ts: duration = ts; return true;
            case string s: return TryParseDuration(s, out duration);
            default: duration = default; return false;
        }
    }

    private static bool TryParseDuration(string text, out TimeSpan result)
    {
        var trimmed = text.Trim();
        return TimeSpan.TryParseExact(trimmed, [@"hh\:mm\:ss", @"h\:mm\:ss", @"d\.hh\:mm\:ss", @"mm\:ss", @"m\:ss"], CultureInfo.InvariantCulture, out result)
            || TimeSpan.TryParse(trimmed, CultureInfo.InvariantCulture, out result);
    }

    private static bool TryParseDecimal(string text, out decimal result)
    {
        const NumberStyles styles = NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint;
        return decimal.TryParse(text, styles, CultureInfo.CurrentCulture, out result)
            || decimal.TryParse(text, styles, CultureInfo.InvariantCulture, out result);
    }

    private static string? ExtractComparisonOperator(string text, out string rest)
    {
        foreach (var candidate in (string[])[">=", "<=", ">", "<", "="])
        {
            if (text.StartsWith(candidate, StringComparison.Ordinal))
            {
                rest = text[candidate.Length..].Trim();
                return candidate;
            }
        }
        rest = text;
        return null;
    }
}
