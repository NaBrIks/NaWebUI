namespace NaWebUI.Gallery.Data;

/// <summary>
/// Selects the active top-level navigation shell presented by the gallery.
/// </summary>
public enum GalleryShellMode
{
    /// <summary>Direction A: collapsible left sidebar tree with compact top bar (<c>NaAppShell</c>).</summary>
    Classic,

    /// <summary>Direction B: fixed-height command ribbon without a duplicate top bar (<c>NaRibbon</c>).</summary>
    Ribbon
}
