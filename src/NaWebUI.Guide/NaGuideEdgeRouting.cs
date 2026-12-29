using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Path geometry mode for guide connector arrows.
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<NaGuideEdgeRouting>))]
public enum NaGuideEdgeRouting
{
    /// <summary>Rounded orthogonal connectors avoiding intermediate cards.</summary>
    [JsonStringEnumMemberName("orthogonal")]
    Orthogonal,

    /// <summary>Smooth cubic Bezier curves.</summary>
    [JsonStringEnumMemberName("curved")]
    Curved,
}
