using NaWebUI.Core;
using NaWebUI.Guide;

namespace NaWebUI.Gallery.Data;

/// <summary>
/// Produces basic <see cref="NaGuideDocument"/> demonstrations (simple linear pipeline and Orbit cycle)
/// resolved through neutral <see cref="NaUiText"/> keys.
/// </summary>
public static class GuideGalleryFactory
{
    /// <summary>1. Simple single-layer linear pipeline (no view switcher, no slices).</summary>
    public static NaGuideDocument CreateSimplePipeline(NaUiText text) => new()
    {
        Title = text.Resolve("gallery.guide.d1.title", "Telemetry Node Startup"),
        Summary = text.Resolve("gallery.guide.d1.summary", "Simple single-layer 4-step pipeline: view switcher is hidden while flow playback and inspector stay active."),
        Views =
        [
            new("single", text.Resolve("gallery.guide.d1.view", "Diagram"), NaGuideLayoutKind.Swimlanes, EdgeRouting: NaGuideEdgeRouting.Orthogonal),
        ],
        Columns =
        [
            new("c1", text.Resolve("gallery.guide.d1.c1", "Power"), "1"),
            new("c2", text.Resolve("gallery.guide.d1.c2", "Self-test"), "2"),
            new("c3", text.Resolve("gallery.guide.d1.c3", "Link"), "3"),
            new("c4", text.Resolve("gallery.guide.d1.c4", "Online"), "4"),
        ],
        Nodes =
        [
            new()
            {
                Id = "boot",
                Col = "c1",
                Row = 1,
                Icon = "ti-bolt",
                StepLabel = text.Resolve("gallery.guide.step1", "Step 1"),
                Title = text.Resolve("gallery.guide.d1.boot.title", "Power On"),
                Code = "BOOT",
                Summary = text.Resolve("gallery.guide.d1.boot.summary", "Loads baseline configuration from flash storage."),
                Tone = NaGuideTone.Blue,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d1.boot.badge", "Step 1 · Boot"),
                    Lead = text.Resolve("gallery.guide.d1.boot.lead", "Controller validates rail voltage and reads sensor parameters."),
                    Impact = text.Resolve("gallery.guide.d1.boot.impact", "On healthy power rail, execution moves to self-test."),
                    Points =
                    [
                        text.Resolve("gallery.guide.d1.boot.p1", "Verify configuration checksum."),
                        text.Resolve("gallery.guide.d1.boot.p2", "Initialize hardware RTC."),
                    ],
                },
            },
            new()
            {
                Id = "selftest",
                Col = "c2",
                Row = 1,
                Icon = "ti-checks",
                StepLabel = text.Resolve("gallery.guide.step2", "Step 2"),
                Title = text.Resolve("gallery.guide.d1.test.title", "Self-test"),
                Code = "POST",
                Summary = text.Resolve("gallery.guide.d1.test.summary", "Probes I2C bus and verifies calibration tables."),
                Tone = NaGuideTone.Amber,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d1.test.badge", "Step 2 · Diagnostics"),
                    Lead = text.Resolve("gallery.guide.d1.test.lead", "Runs a quick test across temperature, pressure, and memory blocks."),
                    Impact = text.Resolve("gallery.guide.d1.test.impact", "Passing nodes proceed to link establishment."),
                    Points =
                    [
                        text.Resolve("gallery.guide.d1.test.p1", "Send probe packet to each peripheral."),
                        text.Resolve("gallery.guide.d1.test.p2", "Record warnings in ring buffer."),
                    ],
                },
            },
            new()
            {
                Id = "connect",
                Col = "c3",
                Row = 1,
                Icon = "ti-plug",
                StepLabel = text.Resolve("gallery.guide.step3", "Step 3"),
                Title = text.Resolve("gallery.guide.d1.link.title", "Link Up"),
                Code = "SYNC",
                Summary = text.Resolve("gallery.guide.d1.link.summary", "Broker handshake and clock skew check."),
                Tone = NaGuideTone.Cyan,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d1.link.badge", "Step 3 · Transport"),
                    Lead = text.Resolve("gallery.guide.d1.link.lead", "Opens session and fetches polling interval."),
                    Impact = text.Resolve("gallery.guide.d1.link.impact", "Broker acknowledges control command subscription."),
                    Points =
                    [
                        text.Resolve("gallery.guide.d1.link.p1", "Synchronize clock via SNTP."),
                        text.Resolve("gallery.guide.d1.link.p2", "Subscribe to configuration channel."),
                    ],
                },
            },
            new()
            {
                Id = "streaming",
                Col = "c4",
                Row = 1,
                Icon = "ti-broadcast",
                StepLabel = text.Resolve("gallery.guide.step4", "Step 4"),
                Title = text.Resolve("gallery.guide.d1.stream.title", "Streaming"),
                Code = "ONLINE",
                Summary = text.Resolve("gallery.guide.d1.stream.summary", "Periodic telemetry packet publishing."),
                Tone = NaGuideTone.Green,
                ToneVariant = NaGuideToneVariant.Vivid,
                Chips = ["10 Hz", "MQTT"],
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d1.stream.badge", "Step 4 · Active"),
                    Lead = text.Resolve("gallery.guide.d1.stream.lead", "Node operates normally and publishes live readings."),
                    Impact = text.Resolve("gallery.guide.d1.stream.impact", "Link drops fall back to the Link Up step."),
                    Points =
                    [
                        text.Resolve("gallery.guide.d1.stream.p1", "Packets carry monotonic sequence IDs."),
                        text.Resolve("gallery.guide.d1.stream.p2", "Local buffer absorbs brief outages."),
                    ],
                    Actions =
                    [
                        new(text.Resolve("gallery.guide.d1.stream.action", "Open Streams Table"), Href: "/table", Icon: "ti-arrow-right"),
                    ],
                },
            },
        ],
        Edges =
        [
            new("e-boot-test", "boot", "selftest", text.Resolve("gallery.guide.d1.e1", "power ok"), Tone: NaGuideTone.Blue),
            new("e-test-link", "selftest", "connect", text.Resolve("gallery.guide.d1.e2", "checks passed"), Tone: NaGuideTone.Amber),
            new("e-link-stream", "connect", "streaming", text.Resolve("gallery.guide.d1.e3", "session ready"), Tone: NaGuideTone.Green),
        ],
        Flows =
        [
            new("f-boot", "boot", NaGuideTone.Blue, ["boot", "selftest", "connect", "streaming"],
            [
                new("e-boot-test", Order: 1),
                new("e-test-link", Order: 2),
                new("e-link-stream", Order: 3),
            ]),
            new("f-selftest", "selftest", NaGuideTone.Amber, ["selftest", "connect"], [new("e-test-link", Order: 1)]),
            new("f-connect", "connect", NaGuideTone.Cyan, ["connect", "streaming"], [new("e-link-stream", Order: 1)]),
            new("f-streaming", "streaming", NaGuideTone.Green, ["streaming"],
            [
                new("e-link-stream", text.Resolve("gallery.guide.d1.f4", "stream active"), Order: 1),
            ]),
        ],
    };

    /// <summary>2. Orbit calibration loop with curved edges, marching ants, and comet animation.</summary>
    public static NaGuideDocument CreateOrbitCycle(NaUiText text) => new()
    {
        Title = text.Resolve("gallery.guide.d2.title", "Camera Calibration Loop"),
        Summary = text.Resolve("gallery.guide.d2.summary", "Orbit layout: entry card, 4 calibration steps around the ring, and exit into production."),
        Views =
        [
            new(
                "orbit",
                text.Resolve("gallery.guide.d2.view", "Cycle"),
                NaGuideLayoutKind.Orbit,
                CenterTitle: text.Resolve("gallery.guide.d2.center", "Calibration Loop"),
                EdgeRouting: NaGuideEdgeRouting.Curved),
        ],
        Nodes =
        [
            new()
            {
                Id = "cal-in",
                OrbitSlot = "entry",
                Icon = "ti-photo",
                StepLabel = text.Resolve("gallery.guide.entry", "Entry"),
                Title = text.Resolve("gallery.guide.d2.in.title", "Input Frame"),
                Summary = text.Resolve("gallery.guide.d2.in.summary", "Snapshot of calibration board under current lighting."),
                Tone = NaGuideTone.Blue,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d2.in.badge", "Entry · Capture"),
                    Lead = text.Resolve("gallery.guide.d2.in.lead", "Operator locks mount and captures calibration frames."),
                    Impact = text.Resolve("gallery.guide.d2.in.impact", "Frame enters quality and exposure check."),
                },
            },
            new()
            {
                Id = "cal-check",
                OrbitSlot = "top",
                Icon = "ti-focus-2",
                StepLabel = text.Resolve("gallery.guide.step1", "Step 1"),
                Title = text.Resolve("gallery.guide.d2.check.title", "Analyze Geometry"),
                Code = "DETECT",
                Summary = text.Resolve("gallery.guide.d2.check.summary", "Detects board corners and computes reprojection error."),
                Tone = NaGuideTone.Indigo,
                Chips = ["RMSE"],
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d2.check.badge", "Orbit · Analysis"),
                    Lead = text.Resolve("gallery.guide.d2.check.lead", "Detector measures lens distortion and edge contrast."),
                    Impact = text.Resolve("gallery.guide.d2.check.impact", "High RMSE asks for another angle; otherwise proceeds straight to finish."),
                    Points =
                    [
                        text.Resolve("gallery.guide.d2.check.p1", "Target error threshold < 0.35 px."),
                        text.Resolve("gallery.guide.d2.check.p2", "Check corner illumination uniformity."),
                    ],
                },
            },
            new()
            {
                Id = "cal-ask",
                OrbitSlot = "bottom-right",
                Icon = "ti-adjustments",
                StepLabel = text.Resolve("gallery.guide.step2", "Step 2"),
                Title = text.Resolve("gallery.guide.d2.ask.title", "Request Angle"),
                Code = "ADJUST",
                Summary = text.Resolve("gallery.guide.d2.ask.summary", "Prompts operator to tilt board or adjust exposure."),
                Tone = NaGuideTone.Amber,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d2.ask.badge", "Orbit · Adjust"),
                    Lead = text.Resolve("gallery.guide.d2.ask.lead", "Highlights under-sampled regions of the field of view."),
                    Impact = text.Resolve("gallery.guide.d2.ask.impact", "Instructs operator to take the next sample."),
                },
            },
            new()
            {
                Id = "cal-apply",
                OrbitSlot = "bottom-left",
                Icon = "ti-repeat",
                StepLabel = text.Resolve("gallery.guide.step3", "Step 3"),
                Title = text.Resolve("gallery.guide.d2.apply.title", "Resample"),
                Code = "RETRY",
                Summary = text.Resolve("gallery.guide.d2.apply.summary", "Appends sample points and refits camera matrix."),
                Tone = NaGuideTone.Purple,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d2.apply.badge", "Orbit · Retry"),
                    Lead = text.Resolve("gallery.guide.d2.apply.lead", "Merges new snapshot into the accumulated sample set."),
                    Impact = text.Resolve("gallery.guide.d2.apply.impact", "Returns control to geometry analysis."),
                },
            },
            new()
            {
                Id = "cal-out",
                OrbitSlot = "exit",
                Icon = "ti-circle-check",
                StepLabel = text.Resolve("gallery.guide.exit", "Exit"),
                Title = text.Resolve("gallery.guide.d2.out.title", "Profile Saved"),
                Code = "READY",
                Summary = text.Resolve("gallery.guide.d2.out.summary", "Undistortion coefficients applied to live stream."),
                Tone = NaGuideTone.Green,
                ToneVariant = NaGuideToneVariant.Vivid,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d2.out.badge", "Exit · Done"),
                    Lead = text.Resolve("gallery.guide.d2.out.lead", "Validated calibration matrix is active for downstream pipelines."),
                    Impact = text.Resolve("gallery.guide.d2.out.impact", "Image viewer switches to corrected stream."),
                    Actions =
                    [
                        new(text.Resolve("gallery.guide.d2.out.action", "Open Image Viewer"), Href: "/images", Icon: "ti-arrow-right"),
                    ],
                },
            },
        ],
        Edges =
        [
            new("e-cal-in", "cal-in", "cal-check", text.Resolve("gallery.guide.d2.e1", "frame"), Tone: NaGuideTone.Blue),
            new("e-cal-ask", "cal-check", "cal-ask", text.Resolve("gallery.guide.d2.e2", "needs angle"), Tone: NaGuideTone.Amber),
            new("e-cal-retry", "cal-ask", "cal-apply", text.Resolve("gallery.guide.d2.e3", "captured"), Tone: NaGuideTone.Purple),
            new("e-cal-loop", "cal-apply", "cal-check", text.Resolve("gallery.guide.d2.e4", "refit"), Tone: NaGuideTone.Purple, Dashed: true),
            new("e-cal-done", "cal-check", "cal-out", text.Resolve("gallery.guide.d2.e5", "RMSE ok"), Tone: NaGuideTone.Green),
        ],
        Flows =
        [
            new("f-cal-in", "cal-in", NaGuideTone.Blue, ["cal-in", "cal-check"], [new("e-cal-in", Order: 1)]),
            new("f-cal-check", "cal-check", NaGuideTone.Indigo, ["cal-check", "cal-ask", "cal-out"],
            [
                new("e-cal-ask", Order: 1),
                new("e-cal-done", Dashed: true, Order: 2),
            ]),
            new("f-cal-ask", "cal-ask", NaGuideTone.Amber, ["cal-ask", "cal-apply"], [new("e-cal-retry", Order: 1)]),
            new("f-cal-apply", "cal-apply", NaGuideTone.Purple, ["cal-apply", "cal-check"], [new("e-cal-loop", Order: 1)]),
            new("f-cal-out", "cal-out", NaGuideTone.Green, ["cal-check", "cal-out"], [new("e-cal-done", Order: 1)]),
        ],
    };
}
