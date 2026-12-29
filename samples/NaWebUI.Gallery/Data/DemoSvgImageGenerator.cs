using System.Globalization;
using System.Text;

namespace NaWebUI.Gallery.Data;

/// <summary>
/// Generates crisp 800x500 synthetic SVG calibration charts for the <c>NaImageViewer</c> and <c>NaTimeline</c> demos.
/// </summary>
public static class DemoSvgImageGenerator
{
    private const int Width = 800;
    private const int Height = 500;

    /// <summary>Generates an SVG document matching the requested demo image ID, or <c>null</c> if unknown.</summary>
    public static string? Generate(string id) => id switch
    {
        "cam-a-raw" => BuildChart("CAM-A · RAW REFERENCE", "Class 1 / ExactLock · Sensor noise baseline", "#1d2430", "#2f3a4a", "#f59e0b", 0, 0, 1.0, "raw"),
        "cam-a-denoise" => BuildChart("CAM-A · DENOISED v3", "Class 1 / ExactLock · Clean luminance response", "#1b2630", "#2a3b4a", "#22c55e", 0, 0, 1.0, "denoise"),
        "cam-a-quant" => BuildChart("CAM-A · QUANTIZED Q32", "Class 1 / ExactLock · 16x16 block artifacts", "#222430", "#3a3d4f", "#f97316", 0, 0, 1.0, "quant"),
        "cam-a-edge" => BuildChart("CAM-A · SOBEL EDGES", "Class 1 / ExactLock · High-frequency contours", "#0f172a", "#1e293b", "#38bdf8", 0, 0, 1.0, "edge"),
        "cam-b-wide" => BuildChart("CAM-B · BASE FRAME", "Class 2 / CoupledWithTrim · Reference geometry", "#1c222d", "#2f3947", "#60a5fa", 0, 0, 1.0, "denoise"),
        "cam-b-shifted" => BuildChart("CAM-B · SHIFTED +4% / 18px", "Class 2 / Trim B: Shift+wheel, Shift+drag", "#241f2a", "#3d3348", "#fbbf24", 18, -12, 1.04, "shifted"),
        "cam-b-lowlight" => BuildChart("CAM-B · LOW-LIGHT BOOST", "Class 2 / Night exposure +12 dB", "#111820", "#1f2c3a", "#a78bfa", 12, 8, 1.03, "raw"),
        "cam-c-calib" => BuildChart("CAM-C · DISTORTION GRID", "Optical reticle calibration target", "#182026", "#2c3a44", "#2dd4bf", 0, 0, 1.0, "calib"),
        "cam-c-chroma" => BuildChart("CAM-C · CHROMA BARS", "Reference color & luma balance", "#1e1f26", "#31333d", "#f472b6", 0, 0, 1.0, "chroma"),
        "cam-c-thermal" => BuildChart("CAM-C · THERMAL PROFILE", "Pseudo-color hotspot diagnostics", "#21151d", "#3d222e", "#ef4444", 0, 0, 1.0, "thermal"),
        "cam-d-burst1" => BuildChart("CAM-D · BURST #1", "Autofocus stability pass 1", "#182421", "#2a3f3a", "#4ade80", 0, 0, 1.0, "denoise"),
        "cam-d-burst2" => BuildChart("CAM-D · BURST #2", "Autofocus micro-shift pass 2", "#1e221b", "#353d30", "#facc15", 8, -6, 1.015, "shifted"),
        _ => null
    };

    private static string BuildChart(
        string title,
        string subtitle,
        string bg,
        string gridColor,
        string accent,
        double tx,
        double ty,
        double scale,
        string variant)
    {
        var sb = new StringBuilder(6144);
        sb.Append(CultureInfo.InvariantCulture,
            $"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{Width}\" height=\"{Height}\" viewBox=\"0 0 {Width} {Height}\">");
        sb.Append("<defs>");
        sb.Append(CultureInfo.InvariantCulture,
            $"<linearGradient id=\"bg\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0%\" stop-color=\"{bg}\"/><stop offset=\"100%\" stop-color=\"#0c1118\"/></linearGradient>");
        if (variant == "thermal")
        {
            sb.Append("<radialGradient id=\"heat1\" cx=\"0.35\" cy=\"0.42\" r=\"0.28\"><stop offset=\"0%\" stop-color=\"#fef08a\" stop-opacity=\"0.95\"/><stop offset=\"45%\" stop-color=\"#f97316\" stop-opacity=\"0.75\"/><stop offset=\"100%\" stop-color=\"#7f1d1d\" stop-opacity=\"0\"/></radialGradient>");
            sb.Append("<radialGradient id=\"heat2\" cx=\"0.72\" cy=\"0.52\" r=\"0.22\"><stop offset=\"0%\" stop-color=\"#fb7185\" stop-opacity=\"0.9\"/><stop offset=\"55%\" stop-color=\"#be123c\" stop-opacity=\"0.6\"/><stop offset=\"100%\" stop-color=\"#4c0519\" stop-opacity=\"0\"/></radialGradient>");
        }
        sb.Append("</defs>");

        sb.Append(CultureInfo.InvariantCulture, $"<rect width=\"{Width}\" height=\"{Height}\" fill=\"url(#bg)\"/>");

        if (variant == "thermal")
        {
            sb.Append("<rect width=\"800\" height=\"500\" fill=\"url(#heat1)\"/>");
            sb.Append("<rect width=\"800\" height=\"500\" fill=\"url(#heat2)\"/>");
        }

        // Apply geometry transform (exact identity for Class 1; shift/scale for Class 2).
        var cx = Width / 2.0;
        var cy = Height / 2.0;
        sb.Append(CultureInfo.InvariantCulture,
            $"<g transform=\"translate({tx:0.##},{ty:0.##}) translate({cx:0.##},{cy:0.##}) scale({scale:0.####}) translate({-cx:0.##},{-cy:0.##})\">");

        // Calibration grid (40px pitch).
        sb.Append(CultureInfo.InvariantCulture, $"<g stroke=\"{gridColor}\" stroke-width=\"1\" opacity=\"0.72\">");
        for (var x = 40; x < Width; x += 40)
        {
            sb.Append(CultureInfo.InvariantCulture, $"<line x1=\"{x}\" y1=\"0\" x2=\"{x}\" y2=\"{Height}\"/>");
        }
        for (var y = 40; y < Height; y += 40)
        {
            sb.Append(CultureInfo.InvariantCulture, $"<line x1=\"0\" y1=\"{y}\" x2=\"{Width}\" y2=\"{y}\"/>");
        }
        sb.Append("</g>");

        // Outer calibration frame & corner crosshairs.
        sb.Append(CultureInfo.InvariantCulture,
            $"<rect x=\"24\" y=\"24\" width=\"{Width - 48}\" height=\"{Height - 48}\" fill=\"none\" stroke=\"{accent}\" stroke-width=\"2\" opacity=\"0.85\"/>");
        sb.Append(CultureInfo.InvariantCulture, $"<line x1=\"{cx}\" y1=\"24\" x2=\"{cx}\" y2=\"{Height - 24}\" stroke=\"{accent}\" stroke-width=\"1\" stroke-dasharray=\"6 6\" opacity=\"0.5\"/>");
        sb.Append(CultureInfo.InvariantCulture, $"<line x1=\"24\" y1=\"{cy}\" x2=\"{Width - 24}\" y2=\"{cy}\" stroke=\"{accent}\" stroke-width=\"1\" stroke-dasharray=\"6 6\" opacity=\"0.5\"/>");

        // Color bars along bottom.
        string[] bars = variant == "edge"
            ? ["#e2e8f0", "#cbd5e1", "#94a3b8", "#64748b", "#475569", "#334155", "#1e293b", "#0f172a"]
            : ["#e2e8f0", "#facc15", "#22d3ee", "#22c55e", "#e879f9", "#ef4444", "#3b82f6", "#0f172a"];
        var barW = 86;
        for (var i = 0; i < bars.Length; i++)
        {
            var bx = 56 + i * barW;
            sb.Append(CultureInfo.InvariantCulture,
                $"<rect x=\"{bx}\" y=\"408\" width=\"{barW}\" height=\"36\" fill=\"{bars[i]}\" opacity=\"{(variant == "chroma" ? "0.96" : "0.78")}\"/>");
        }

        // Quantization blocks for Q32.
        if (variant == "quant")
        {
            sb.Append("<g fill=\"#f97316\" opacity=\"0.11\">");
            for (var y = 64; y < 380; y += 32)
            {
                for (var x = 64; x < 720; x += 32)
                {
                    if ((x + y) % 64 == 0)
                    {
                        sb.Append(CultureInfo.InvariantCulture, $"<rect x=\"{x}\" y=\"{y}\" width=\"30\" height=\"30\"/>");
                    }
                }
            }
            sb.Append("</g>");
        }

        // Concentric resolution target (center-left).
        sb.Append(CultureInfo.InvariantCulture, $"<g transform=\"translate(220,210)\" fill=\"none\" stroke=\"{(variant == "edge" ? "#38bdf8" : "#e5e7eb")}\">");
        for (var r = 18; r <= 108; r += 18)
        {
            sb.Append(CultureInfo.InvariantCulture, $"<circle cx=\"0\" cy=\"0\" r=\"{r}\" stroke-width=\"{(r == 54 ? "2.4" : "1.3")}\" opacity=\"{(variant == "quant" ? "0.65" : "0.9")}\"/>");
        }
        sb.Append(CultureInfo.InvariantCulture, $"<circle cx=\"0\" cy=\"0\" r=\"5\" fill=\"{accent}\" stroke=\"none\"/>");
        sb.Append("</g>");

        // Line-pair resolution wedge (right).
        sb.Append("<g transform=\"translate(480,145)\">");
        sb.Append(CultureInfo.InvariantCulture, $"<rect x=\"0\" y=\"0\" width=\"190\" height=\"125\" fill=\"{(variant == "chroma" ? "rgba(15,23,42,0.55)" : "rgba(255,255,255,0.05)")}\" stroke=\"{accent}\" stroke-width=\"1.4\"/>");
        for (var i = 0; i < 12; i++)
        {
            var lx = 14 + i * 14;
            var sw = 1.2 + (i % 4) * 0.8;
            sb.Append(CultureInfo.InvariantCulture,
                $"<line x1=\"{lx}\" y1=\"16\" x2=\"{lx}\" y2=\"108\" stroke=\"#f1f5f9\" stroke-width=\"{sw:0.#}\" opacity=\"{(variant == "quant" && i > 6 ? "0.45" : "0.88")}\"/>");
        }
        sb.Append("</g>");

        // Simulated deterministic sensor noise speckles for RAW / shifted variants.
        if (variant is "raw" or "quant" or "shifted")
        {
            sb.Append("<g fill=\"#f8fafc\" opacity=\"0.28\">");
            var seed = variant == "raw" ? 17 : variant == "quant" ? 41 : 73;
            for (var i = 0; i < 160; i++)
            {
                seed = (seed * 1103515245 + 12345) & 0x7fffffff;
                var nx = 32 + (seed % 736);
                seed = (seed * 1103515245 + 12345) & 0x7fffffff;
                var ny = 70 + (seed % 320);
                var size = variant == "quant" ? 4 : 2;
                sb.Append(CultureInfo.InvariantCulture, $"<rect x=\"{nx}\" y=\"{ny}\" width=\"{size}\" height=\"{size}\"/>");
            }
            sb.Append("</g>");
        }

        // Calibration diagonal markers.
        if (variant == "calib")
        {
            sb.Append(CultureInfo.InvariantCulture, $"<path d=\"M60 60 Q400 20 740 60 M60 440 Q400 480 740 440\" fill=\"none\" stroke=\"{accent}\" stroke-width=\"2\" opacity=\"0.85\"/>");
        }

        // Labels.
        sb.Append("<g font-family=\"Segoe UI, system-ui, sans-serif\">");
        sb.Append(CultureInfo.InvariantCulture,
            $"<text x=\"46\" y=\"58\" fill=\"#f8fafc\" font-size=\"22\" font-weight=\"700\" letter-spacing=\"0.03em\">{Escape(title)}</text>");
        sb.Append(CultureInfo.InvariantCulture,
            $"<text x=\"46\" y=\"80\" fill=\"{accent}\" font-size=\"13\" font-weight=\"500\">{Escape(subtitle)}</text>");
        sb.Append(CultureInfo.InvariantCulture,
            $"<text x=\"752\" y=\"58\" text-anchor=\"end\" fill=\"#cbd5e1\" font-family=\"Consolas, monospace\" font-size=\"13\">{Width}x{Height}</text>");
        sb.Append(CultureInfo.InvariantCulture,
            $"<text x=\"752\" y=\"78\" text-anchor=\"end\" fill=\"#94a3b8\" font-family=\"Consolas, monospace\" font-size=\"12\">dx={tx:+0;-0;0} dy={ty:+0;-0;0} s={scale:0.###}</text>");
        sb.Append("</g>");

        sb.Append("</g></svg>");
        return sb.ToString();
    }

    private static string Escape(string value) =>
        value.Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;").Replace("\"", "&quot;");
}
