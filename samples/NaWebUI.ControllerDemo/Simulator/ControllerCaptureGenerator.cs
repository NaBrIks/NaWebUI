using System.Globalization;
using System.Text;

namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// Generates sharp synthetic 800×500 SVG camera captures for identical-geometry
/// and shifted/scaled image comparator demonstrations.
/// </summary>
public static class ControllerCaptureGenerator
{
    /// <summary>Returns the manifest of available synthetic camera frames.</summary>
    public static IReadOnlyList<object> GetManifest()
    {
        return
        [
            new
            {
                id = "sensor-raw",
                title = "Sensor RAW (pair A/B)",
                label = "RAW Sensor · 800×500",
                group = "Optical Pair (Exact 1:1)",
                url = "/api/v1/captures/sensor-raw.svg",
                width = 800,
                height = 500,
                pairRole = "A",
                pairHint = "exact",
                notes = "Bayer-patterned simulated CMOS frame with hot pixels and readout noise"
            },
            new
            {
                id = "sensor-isp",
                title = "ISP Denoised (pair A/B)",
                label = "ISP Denoised · 800×500",
                group = "Optical Pair (Exact 1:1)",
                url = "/api/v1/captures/sensor-isp.svg",
                width = 800,
                height = 500,
                pairRole = "B",
                pairHint = "exact",
                notes = "Identical-geometry denoised and sharpened frame for ExactLock wipe/diff"
            },
            new
            {
                id = "lens-ref",
                title = "Lens Reference (trim)",
                label = "Lens Ref · 800×500",
                group = "Shifted Pair (CoupledWithTrim)",
                url = "/api/v1/captures/lens-ref.svg",
                width = 800,
                height = 500,
                pairRole = "A",
                pairHint = "coupled-trim",
                notes = "Baseline calibration chart centered at (400, 250)"
            },
            new
            {
                id = "lens-shifted",
                title = "Lens Shifted (+22, -14, 1.06x)",
                label = "Lens Shifted · 800×500",
                group = "Shifted Pair (CoupledWithTrim)",
                url = "/api/v1/captures/lens-shifted.svg",
                width = 800,
                height = 500,
                pairRole = "B",
                pairHint = "coupled-trim",
                notes = "Slightly translated/scaled capture for Shift+drag/wheel CoupledWithTrim alignment"
            }
        ];
    }

    /// <summary>Renders an 800×500 SVG frame by capture identifier, or null when unknown.</summary>
    public static string? RenderSvg(string id)
    {
        return id switch
        {
            "sensor-raw" => BuildSensorFrame(denoised: false),
            "sensor-isp" => BuildSensorFrame(denoised: true),
            "lens-ref" => BuildCalibrationFrame(shifted: false),
            "lens-shifted" => BuildCalibrationFrame(shifted: true),
            _ => null
        };
    }

    private static string BuildSensorFrame(bool denoised)
    {
        var sb = new StringBuilder(4096);
        sb.Append("""<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500">""");
        sb.Append("<defs>");
        sb.Append("""<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">""");
        sb.Append(denoised
            ? """<stop offset="0%" stop-color="#17202b"/><stop offset="100%" stop-color="#243447"/>"""
            : """<stop offset="0%" stop-color="#1f2730"/><stop offset="100%" stop-color="#303842"/>""");
        sb.Append("</linearGradient>");
        sb.Append("""<pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M 40 0 L 0 0 0 40" fill="none" stroke="#6d89a6" stroke-opacity="0.22" stroke-width="1"/></pattern>""");
        sb.Append("</defs>");
        sb.Append("""<rect width="800" height="500" fill="url(#bg)"/>""");
        sb.Append("""<rect width="800" height="500" fill="url(#grid)"/>""");

        // Simulated PCB board & microcontroller package (exact same geometry in both frames)
        sb.Append("""<rect x="130" y="78" width="540" height="344" rx="14" fill="#183d2e" stroke="#48b07b" stroke-width="3"/>""");
        sb.Append("""<rect x="150" y="98" width="500" height="304" rx="8" fill="none" stroke="#85e0af" stroke-opacity="0.45" stroke-dasharray="8 6"/>""");

        // Copper traces
        sb.Append("""<g fill="none" stroke="#d9a441" stroke-width="3" stroke-linecap="round" opacity="0.8">""");
        sb.Append("""<path d="M 200 180 L 310 180 L 340 210 L 340 290 L 240 290 L 200 330"/>""");
        sb.Append("""<path d="M 600 180 L 490 180 L 460 210 L 460 290 L 560 290 L 600 330"/>""");
        sb.Append("""<path d="M 400 120 L 400 380"/>""");
        sb.Append("""<path d="M 180 250 L 620 250"/>""");
        sb.Append("</g>");

        // Central MCU chip
        sb.Append("""<rect x="330" y="185" width="140" height="130" rx="6" fill="#232830" stroke="#c8d3de" stroke-width="2"/>""");
        sb.Append("""<text x="400" y="242" text-anchor="middle" fill="#e6edf5" font-family="monospace" font-size="20" font-weight="700">ESP32</text>""");
        sb.Append("""<text x="400" y="266" text-anchor="middle" fill="#9fb3c8" font-family="monospace" font-size="13">MCU-CAM</text>""");

        // Resolution bars
        for (int i = 0; i < 6; i++)
        {
            int x = 168 + i * 16;
            string col = i % 2 == 0 ? "#e2e8f0" : "#64748b";
            sb.AppendFormat(CultureInfo.InvariantCulture, """<rect x="{0}" y="122" width="10" height="44" fill="{1}"/>""", x, col);
        }

        // LED indicator pads
        string[] ledCols = ["#ef4444", "#f59e0b", "#10b981", "#38bdf8", "#a855f7"];
        for (int i = 0; i < ledCols.Length; i++)
        {
            int cx = 532 + i * 24;
            sb.AppendFormat(CultureInfo.InvariantCulture, """<circle cx="{0}" cy="144" r="7" fill="{1}" stroke="#ffffff" stroke-opacity="0.7" stroke-width="1.5"/>""", cx, ledCols[i]);
        }

        // Fiducial crosshairs
        AppendCrosshair(sb, 168, 380, denoised ? "#38bdf8" : "#f59e0b");
        AppendCrosshair(sb, 632, 380, denoised ? "#38bdf8" : "#f59e0b");

        if (!denoised)
        {
            // Simulated raw noise speckles & hot pixels
            var rng = new Random(7331);
            sb.Append("<g>");
            for (int i = 0; i < 240; i++)
            {
                int nx = rng.Next(12, 788);
                int ny = rng.Next(12, 488);
                int r = rng.Next(1, 3);
                string c = i % 9 == 0 ? "#ff6b6b" : (i % 7 == 0 ? "#ffd166" : "#cbd5e1");
                double op = i % 9 == 0 ? 0.85 : 0.28;
                sb.AppendFormat(CultureInfo.InvariantCulture, """<rect x="{0}" y="{1}" width="{2}" height="{2}" fill="{3}" fill-opacity="{4:F2}"/>""", nx, ny, r, c, op);
            }
            sb.Append("</g>");
            // Subtle warm cast overlay
            sb.Append("""<rect width="800" height="500" fill="#d97706" fill-opacity="0.06"/>""");
        }
        else
        {
            // Clean sharpened optical highlight ring
            sb.Append("""<circle cx="400" cy="250" r="108" fill="none" stroke="#38bdf8" stroke-opacity="0.55" stroke-width="1.5" stroke-dasharray="6 4"/>""");
        }

        // Header/footer metadata strip
        sb.Append("""<rect x="0" y="0" width="800" height="32" fill="#0f172a" fill-opacity="0.72"/>""");
        sb.AppendFormat(CultureInfo.InvariantCulture,
            """<text x="16" y="21" fill="{0}" font-family="monospace" font-size="14" font-weight="700">{1}</text>""",
            denoised ? "#38bdf8" : "#f59e0b",
            denoised ? "CAPTURE B · ISP DENOISED · SHARPEN +0.8" : "CAPTURE A · RAW SENSOR · ISO 800 · NOISE");
        sb.Append("""<text x="784" y="21" text-anchor="end" fill="#cbd5e1" font-family="monospace" font-size="12">800×500 · EXACT 1:1</text>""");
        sb.Append("""<rect x="0" y="468" width="800" height="32" fill="#0f172a" fill-opacity="0.72"/>""");
        sb.AppendFormat(CultureInfo.InvariantCulture,
            """<text x="16" y="489" fill="#cbd5e1" font-family="monospace" font-size="12">{0}</text>""",
            denoised ? "SNR: 41.8 dB · Edge MTF: 0.84 · Hot Pixels: 0" : "SNR: 24.3 dB · Edge MTF: 0.56 · Hot Pixels: 27");
        sb.Append("</svg>");
        return sb.ToString();
    }

    private static string BuildCalibrationFrame(bool shifted)
    {
        var sb = new StringBuilder(4096);
        sb.Append("""<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500">""");
        sb.Append("""<rect width="800" height="500" fill="#131922"/>""");

        // Fixed outer grid
        sb.Append("""<g stroke="#293548" stroke-width="1">""");
        for (int x = 0; x <= 800; x += 50)
        {
            sb.AppendFormat(CultureInfo.InvariantCulture, """<line x1="{0}" y1="0" x2="{0}" y2="500"/>""", x);
        }
        for (int y = 0; y <= 500; y += 50)
        {
            sb.AppendFormat(CultureInfo.InvariantCulture, """<line x1="0" y1="{0}" x2="800" y2="{0}"/>""", y);
        }
        sb.Append("</g>");

        // Target transform for shifted capture (+22px X, -14px Y, 1.06x scale around center)
        string transform = shifted
            ? "translate(422 236) scale(1.06) translate(-400 -250)"
            : "";
        sb.AppendFormat(CultureInfo.InvariantCulture, """<g transform="{0}">""", transform);

        // Checkerboard calibration squares in 4 quadrants
        for (int row = 0; row < 4; row++)
        {
            for (int col = 0; col < 6; col++)
            {
                if ((row + col) % 2 != 0) continue;
                int x = 220 + col * 60;
                int y = 130 + row * 60;
                sb.AppendFormat(CultureInfo.InvariantCulture, """<rect x="{0}" y="{1}" width="60" height="60" fill="{2}" fill-opacity="0.22"/>""",
                    x, y, shifted ? "#f59e0b" : "#38bdf8");
            }
        }

        sb.AppendFormat(CultureInfo.InvariantCulture,
            """<rect x="220" y="130" width="360" height="240" fill="none" stroke="{0}" stroke-width="2.5"/>""",
            shifted ? "#f59e0b" : "#38bdf8");
        sb.AppendFormat(CultureInfo.InvariantCulture,
            """<circle cx="400" cy="250" r="88" fill="none" stroke="{0}" stroke-width="2"/>""",
            shifted ? "#fb923c" : "#7dd3fc");
        sb.Append("""<circle cx="400" cy="250" r="44" fill="none" stroke="#e2e8f0" stroke-width="1.5" stroke-dasharray="5 5"/>""");
        AppendCrosshair(sb, 400, 250, shifted ? "#f59e0b" : "#38bdf8");
        AppendCrosshair(sb, 260, 170, "#22c55e");
        AppendCrosshair(sb, 540, 170, "#22c55e");
        AppendCrosshair(sb, 260, 330, "#22c55e");
        AppendCrosshair(sb, 540, 330, "#22c55e");

        sb.AppendFormat(CultureInfo.InvariantCulture,
            """<text x="400" y="114" text-anchor="middle" fill="{0}" font-family="monospace" font-size="15" font-weight="700">{1}</text>""",
            shifted ? "#fbbf24" : "#7dd3fc",
            shifted ? "OPTICS B (+22, -14 px, 106%)" : "OPTICS A (0, 0 px, 100%)");
        sb.Append("</g>");

        // Header/footer metadata strip
        sb.Append("""<rect x="0" y="0" width="800" height="32" fill="#0f172a" fill-opacity="0.82"/>""");
        sb.AppendFormat(CultureInfo.InvariantCulture,
            """<text x="16" y="21" fill="{0}" font-family="monospace" font-size="14" font-weight="700">{1}</text>""",
            shifted ? "#f59e0b" : "#38bdf8",
            shifted ? "SHIFTED FRAME · USE COUPLED-TRIM + SHIFT" : "REFERENCE FRAME · CALIBRATION GRID");
        sb.Append("""<text x="784" y="21" text-anchor="end" fill="#cbd5e1" font-family="monospace" font-size="12">800×500 · TRIM TEST</text>""");
        sb.Append("</svg>");
        return sb.ToString();
    }

    private static void AppendCrosshair(StringBuilder sb, int cx, int cy, string color)
    {
        sb.AppendFormat(CultureInfo.InvariantCulture,
            """<g stroke="{0}" stroke-width="2"><circle cx="{1}" cy="{2}" r="11" fill="none"/><line x1="{3}" y1="{2}" x2="{4}" y2="{2}"/><line x1="{1}" y1="{5}" x2="{1}" y2="{6}"/></g>""",
            color, cx, cy, cx - 18, cx + 18, cy - 18, cy + 18);
    }
}
