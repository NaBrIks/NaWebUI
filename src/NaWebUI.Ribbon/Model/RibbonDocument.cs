using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Unicode;

namespace NaWebUI.Ribbon;

/// <summary>
/// JSON-serializable layout document describing ribbon tabs, groups, and placements.
/// Uses <see cref="UnicodeRanges.All"/> so Cyrillic and international captions round-trip unescaped.
/// </summary>
public sealed record RibbonDocument
{
    /// <summary>Current supported schema version.</summary>
    public const int CurrentSchemaVersion = 1;

    /// <summary>Maximum allowed serialized JSON length in characters.</summary>
    public const int MaxJsonLength = 128 * 1024;

    /// <summary>Reserved root node identifier for top-level tab operations.</summary>
    public const string RootId = "ribbon.root";

    /// <summary>Reserved node identifier for the leading command area.</summary>
    public const string LeadingId = "ribbon.leading";

    /// <summary>Reserved node identifier for the trailing command area.</summary>
    public const string TrailingId = "ribbon.trailing";

    /// <summary>Schema version of the serialized document.</summary>
    public int SchemaVersion { get; init; } = CurrentSchemaVersion;

    /// <summary>Application template version associated with this document.</summary>
    public int TemplateVersion { get; init; } = 1;

    /// <summary>Placements rendered in the leading area.</summary>
    public RibbonPlacement[] Leading { get; init; } = [];

    /// <summary>Top-level ribbon tabs.</summary>
    public RibbonTab[] Tabs { get; init; } = [];

    /// <summary>Placements rendered in the trailing area.</summary>
    public RibbonPlacement[] Trailing { get; init; } = [];

    /// <summary>Host template identifiers explicitly suppressed by the user.</summary>
    public string[] SuppressedDefaultIds { get; init; } = [];

    /// <summary>
    /// Shared JSON serializer options preserving Unicode characters and rejecting unmapped members.
    /// </summary>
    public static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Encoder = JavaScriptEncoder.Create(UnicodeRanges.All),
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        MaxDepth = 16
    };

    /// <summary>
    /// Parses and validates a ribbon document from a JSON string.
    /// </summary>
    /// <param name="json">Serialized JSON representation.</param>
    /// <returns>The validated <see cref="RibbonDocument"/>.</returns>
    public static RibbonDocument FromJson(string json) => Parse(json);

    /// <summary>
    /// Parses and validates a ribbon document from a JSON string.
    /// </summary>
    /// <param name="json">Serialized JSON representation.</param>
    /// <returns>The validated <see cref="RibbonDocument"/>.</returns>
    public static RibbonDocument Parse(string json)
    {
        ArgumentNullException.ThrowIfNull(json);
        if (json.Length > MaxJsonLength)
        {
            throw new ArgumentException("Layout JSON exceeds maximum allowed size.", nameof(json));
        }

        using var value = JsonDocument.Parse(json, new JsonDocumentOptions { MaxDepth = JsonOptions.MaxDepth });
        return Parse(value.RootElement);
    }

    /// <summary>
    /// Parses and validates a ribbon document from a <see cref="JsonElement"/>.
    /// </summary>
    /// <param name="json">JSON object element.</param>
    /// <returns>The validated <see cref="RibbonDocument"/>.</returns>
    public static RibbonDocument Parse(JsonElement json)
    {
        if (json.ValueKind != JsonValueKind.Object ||
            !json.TryGetProperty("schemaVersion", out var version) ||
            version.ValueKind != JsonValueKind.Number ||
            !version.TryGetInt32(out var number) ||
            number != CurrentSchemaVersion)
        {
            throw new ArgumentException("Unsupported ribbon layout schema version.", nameof(json));
        }

        if (json.GetRawText().Length > MaxJsonLength)
        {
            throw new ArgumentException("Layout JSON exceeds maximum allowed size.", nameof(json));
        }

        var result = json.Deserialize<RibbonDocument>(JsonOptions)
            ?? throw new ArgumentException("Empty ribbon layout.", nameof(json));
        result.Validate();
        return result;
    }

    /// <summary>
    /// Validates and serializes this document to JSON with unescaped Unicode text.
    /// </summary>
    /// <returns>Serialized JSON string.</returns>
    public string ToJson()
    {
        Validate();
        var json = JsonSerializer.Serialize(this, JsonOptions);
        if (json.Length > MaxJsonLength)
        {
            throw new ArgumentException("Layout JSON exceeds maximum allowed size.");
        }

        return json;
    }

    /// <summary>
    /// Enumerates all command placements across leading, tab group, and trailing areas.
    /// </summary>
    /// <returns>Sequence of placements.</returns>
    public IEnumerable<RibbonPlacement> Placements() =>
        Leading.Concat(Tabs.SelectMany(tab => tab.Groups).SelectMany(group => group.Items)).Concat(Trailing);

    /// <summary>
    /// Enumerates distinct action keys referenced by placements and tab activation hooks.
    /// </summary>
    /// <returns>Distinct action keys.</returns>
    public IEnumerable<string> ActionKeys() =>
        Placements().Select(item => item.ActionKey)
            .Concat(Tabs.Select(tab => tab.ActivationKey).OfType<string>())
            .Distinct(StringComparer.Ordinal);

    /// <summary>
    /// Validates schema version, collection bounds, identifier uniqueness, and text constraints.
    /// </summary>
    public void Validate()
    {
        if (SchemaVersion != CurrentSchemaVersion || TemplateVersion < 1)
        {
            throw new ArgumentException("Unsupported ribbon layout version.");
        }

        Limit(Leading, 64);
        Limit(Tabs, 32);
        Limit(Trailing, 64);
        Limit(SuppressedDefaultIds, 512);

        HashSet<string> ids = new(StringComparer.Ordinal) { RootId, LeadingId, TrailingId };
        HashSet<string> templates = new(StringComparer.Ordinal);

        foreach (var tab in Tabs)
        {
            Node(tab.Id, tab.TemplateId);
            Text(tab.Title, 128, "tab title");
            if (tab.Alignment is { } alignment && !Enum.IsDefined(alignment))
            {
                throw new ArgumentException("Unknown tab alignment.");
            }

            if (tab.ActivationKey is not null)
            {
                Text(tab.ActivationKey, 256, "activation key");
            }

            Limit(tab.Groups, 32);
            foreach (var group in tab.Groups)
            {
                Node(group.Id, group.TemplateId);
                Text(group.Title, 128, "group title");
                Limit(group.Items, 128);
                foreach (var item in group.Items)
                {
                    Item(item);
                }
            }
        }

        foreach (var item in Leading)
        {
            Item(item);
        }

        foreach (var item in Trailing)
        {
            Item(item);
        }

        if (ids.Count > 2048)
        {
            throw new ArgumentException("Ribbon layout exceeds maximum allowed node count.");
        }

        HashSet<string> suppressed = new(StringComparer.Ordinal);
        foreach (var id in SuppressedDefaultIds)
        {
            Text(id, 128, "suppressed template id");
            if (!suppressed.Add(id) || templates.Contains(id))
            {
                throw new ArgumentException("Invalid suppressed default identifier list.");
            }
        }

        void Node(string id, string? templateId)
        {
            Text(id, 128, "identifier");
            if (!ids.Add(id))
            {
                throw new ArgumentException($"Duplicate ribbon node identifier '{id}'.");
            }

            if (templateId is null)
            {
                return;
            }

            Text(templateId, 128, "template identifier");
            if (!templates.Add(templateId))
            {
                throw new ArgumentException($"Duplicate ribbon template identifier '{templateId}'.");
            }
        }

        void Item(RibbonPlacement item)
        {
            Node(item.Id, item.TemplateId);
            Text(item.ActionKey, 256, "action key");
            if (item.TitleOverride is not null)
            {
                Text(item.TitleOverride, 128, "title override");
            }

            if (item.IconOverride is not null)
            {
                Text(item.IconOverride, 512, "icon override");
            }

            if (!Enum.IsDefined(item.Size))
            {
                throw new ArgumentException("Unknown ribbon item size.");
            }
        }
    }

    private static void Limit<T>(T[]? values, int max)
    {
        if (values is null || values.Length > max || values.Any(value => value is null))
        {
            throw new ArgumentException("Invalid ribbon layout collection size or null entry.");
        }
    }

    internal static void Text(string? text, int max, string field)
    {
        if (string.IsNullOrWhiteSpace(text) || text.Length > max || text.Any(char.IsControl))
        {
            throw new ArgumentException($"Invalid ribbon field '{field}'.");
        }
    }
}
