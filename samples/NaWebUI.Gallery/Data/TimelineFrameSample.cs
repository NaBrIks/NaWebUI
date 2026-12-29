using NaWebUI.ImageViewer;

namespace NaWebUI.Gallery.Data;

/// <summary>
/// Links a synthetic captured frame image to a timeline epoch millisecond timestamp.
/// </summary>
public sealed record TimelineFrameSample(
    string Id,
    double TimestampMs,
    string LabelRu,
    string LabelEn,
    NaImageItem Item);
