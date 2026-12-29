using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Card side anchor used for edge port placement.
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<NaGuideSide>))]
public enum NaGuideSide
{
    /// <summary>Automatically choose the closest facing side.</summary>
    [JsonStringEnumMemberName("auto")] Auto,
    /// <summary>Top edge of the node card.</summary>
    [JsonStringEnumMemberName("top")] Top,
    /// <summary>Right edge of the node card.</summary>
    [JsonStringEnumMemberName("right")] Right,
    /// <summary>Bottom edge of the node card.</summary>
    [JsonStringEnumMemberName("bottom")] Bottom,
    /// <summary>Left edge of the node card.</summary>
    [JsonStringEnumMemberName("left")] Left,
}
