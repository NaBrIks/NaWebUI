using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Extended 16-hue categorical palette tones derived via <c>color-mix(in srgb, ...)</c>.
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<NaGuideTone>))]
public enum NaGuideTone
{
    /// <summary>Primary blue tone.</summary>
    [JsonStringEnumMemberName("blue")] Blue,
    /// <summary>Muted steel-blue tone.</summary>
    [JsonStringEnumMemberName("steel")] Steel,
    /// <summary>Bright cyan tone.</summary>
    [JsonStringEnumMemberName("cyan")] Cyan,
    /// <summary>Deep teal tone.</summary>
    [JsonStringEnumMemberName("teal")] Teal,
    /// <summary>Balanced green tone.</summary>
    [JsonStringEnumMemberName("green")] Green,
    /// <summary>Emerald green tone.</summary>
    [JsonStringEnumMemberName("emerald")] Emerald,
    /// <summary>Warm olive tone.</summary>
    [JsonStringEnumMemberName("olive")] Olive,
    /// <summary>Amber warning tone.</summary>
    [JsonStringEnumMemberName("amber")] Amber,
    /// <summary>Vibrant orange tone.</summary>
    [JsonStringEnumMemberName("orange")] Orange,
    /// <summary>Coral warm-red tone.</summary>
    [JsonStringEnumMemberName("coral")] Coral,
    /// <summary>Crimson alert tone.</summary>
    [JsonStringEnumMemberName("crimson")] Crimson,
    /// <summary>Rose pink-red tone.</summary>
    [JsonStringEnumMemberName("rose")] Rose,
    /// <summary>Classic purple tone.</summary>
    [JsonStringEnumMemberName("purple")] Purple,
    /// <summary>Rich violet tone.</summary>
    [JsonStringEnumMemberName("violet")] Violet,
    /// <summary>Indigo blue-violet tone.</summary>
    [JsonStringEnumMemberName("indigo")] Indigo,
    /// <summary>Neutral slate-gray tone.</summary>
    [JsonStringEnumMemberName("slate")] Slate,
}
