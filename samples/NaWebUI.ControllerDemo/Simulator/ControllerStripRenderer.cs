namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// Renders pixel colors for the simulated 10-pixel addressable WS2812 RGB strip.
/// </summary>
public static class ControllerStripRenderer
{
    /// <summary>Normalizes a hex RGB color string to lowercase <c>#rrggbb</c>.</summary>
    public static string NormalizeHex(string? hex)
    {
        if (string.IsNullOrWhiteSpace(hex)) return "#2563eb";
        var s = hex.Trim();
        if (!s.StartsWith('#')) s = "#" + s;
        return s.Length == 7 ? s.ToLowerInvariant() : "#2563eb";
    }

    /// <summary>Builds a complete <see cref="StripState"/> snapshot for the given simulation tick.</summary>
    public static StripState BuildStrip(
        bool enabled,
        string driver,
        string effect,
        string colorHex,
        int periodMs,
        int brightness,
        long tick)
    {
        const int count = 10;
        var pixels = new string[count];
        double scale = Math.Clamp(brightness, 0, 100) / 100.0;
        for (int i = 0; i < count; i++)
        {
            if (!enabled || brightness <= 0)
            {
                pixels[i] = "#1b1f27";
                continue;
            }

            if (effect == "solid")
            {
                pixels[i] = ScaleHex(colorHex, scale);
            }
            else if (effect == "chase")
            {
                int head = (int)(tick % count);
                int dist = (head - i + count) % count;
                double fade = dist == 0 ? 1.0 : dist == 1 ? 0.55 : dist == 2 ? 0.25 : 0.08;
                pixels[i] = ScaleHex(colorHex, scale * fade);
            }
            else
            {
                double hue = ((i * 36.0) + (tick * (360.0 / Math.Max(2, periodMs / 160.0)))) % 360.0;
                pixels[i] = HslToHex(hue, 0.85, 0.52 * (0.35 + 0.65 * scale));
            }
        }

        return new StripState(enabled, driver, effect, colorHex, periodMs, brightness, count, pixels);
    }

    private static string ScaleHex(string hex, double factor)
    {
        int r = Convert.ToInt32(hex[1..3], 16);
        int g = Convert.ToInt32(hex[3..5], 16);
        int b = Convert.ToInt32(hex[5..7], 16);
        return $"#{Math.Clamp((int)(r * factor), 0, 255):x2}{Math.Clamp((int)(g * factor), 0, 255):x2}{Math.Clamp((int)(b * factor), 0, 255):x2}";
    }

    private static string HslToHex(double h, double s, double l)
    {
        double c = (1 - Math.Abs(2 * l - 1)) * s;
        double x = c * (1 - Math.Abs((h / 60.0) % 2 - 1));
        double m = l - c / 2;
        (double r, double g, double b) = h switch
        {
            < 60 => (c, x, 0.0),
            < 120 => (x, c, 0.0),
            < 180 => (0.0, c, x),
            < 240 => (0.0, x, c),
            < 300 => (x, 0.0, c),
            _ => (c, 0.0, x)
        };
        return $"#{Math.Clamp((int)((r + m) * 255), 0, 255):x2}{Math.Clamp((int)((g + m) * 255), 0, 255):x2}{Math.Clamp((int)((b + m) * 255), 0, 255):x2}";
    }
}
