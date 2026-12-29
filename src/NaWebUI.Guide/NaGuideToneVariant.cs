using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Intensity variant for a <see cref="NaGuideTone"/>.
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<NaGuideToneVariant>))]
public enum NaGuideToneVariant
{
    /// <summary>Subtle tint with softer border contrast.</summary>
    [JsonStringEnumMemberName("soft")]
    Soft,

    /// <summary>Default balanced categorical tone.</summary>
    [JsonStringEnumMemberName("base")]
    Base,

    /// <summary>Stronger fill, border, and glow for focal nodes.</summary>
    [JsonStringEnumMemberName("vivid")]
    Vivid,
}
