using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Built-in spatial layout mode for a guide view.
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<NaGuideLayoutKind>))]
public enum NaGuideLayoutKind
{
    /// <summary>Column headers and horizontal/nested contour lanes placed via CSS Grid.</summary>
    [JsonStringEnumMemberName("swimlanes")]
    Swimlanes,

    /// <summary>Entry card feeding a central circular ring of slotted steps and an exit card.</summary>
    [JsonStringEnumMemberName("orbit")]
    Orbit,
}
