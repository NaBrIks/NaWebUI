namespace NaWebUI.Gallery.Data;

/// <summary>
/// Represents a single industrial video stream record in the <c>NaDataTable</c> showcase.
/// </summary>
public sealed record CameraStreamRecord(
    int Id,
    string Name,
    string Zone,
    string Codec,
    int? Width,
    int? Height,
    double? Fps,
    double? BitrateMbps,
    TimeSpan? Duration,
    DateTime? LastActive,
    string Status,
    bool Recording,
    bool CanEdit,
    bool CanDelete,
    bool CanInspect);
