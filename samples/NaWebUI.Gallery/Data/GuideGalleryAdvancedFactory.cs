using NaWebUI.Core;
using NaWebUI.Guide;

namespace NaWebUI.Gallery.Data;

/// <summary>
/// Produces advanced <see cref="NaGuideDocument"/> demonstrations (multi-contour workflow and 16x3 palette stand)
/// resolved through neutral <see cref="NaUiText"/> keys.
/// </summary>
public static class GuideGalleryAdvancedFactory
{
    /// <summary>3. Multi-contour 2-view stand (Orbit simple + Swimlanes detailed with slices and developer notes).</summary>
    public static NaGuideDocument CreateMultiContourWorkflow(NaUiText text) => new()
    {
        Title = text.Resolve("gallery.guide.d3.title", "Request Processing Workflow"),
        Summary = text.Resolve("gallery.guide.d3.summary", "Two views over a single topology: simple orbit overview and detailed swimlanes with filter slices."),
        Views =
        [
            new("simple", text.Resolve("gallery.guide.d3.vSimple", "Simple"), NaGuideLayoutKind.Orbit, CenterTitle: text.Resolve("gallery.guide.d3.center", "Processing Loop"), EdgeRouting: NaGuideEdgeRouting.Curved, Tooltip: text.Resolve("gallery.guide.d3.vSimpleTip", "High-level loop without backend lanes")),
            new("detailed", text.Resolve("gallery.guide.d3.vDetailed", "Detailed"), NaGuideLayoutKind.Swimlanes, EdgeRouting: NaGuideEdgeRouting.Orthogonal, Tooltip: text.Resolve("gallery.guide.d3.vDetailedTip", "User, state machine, services, and journal contours")),
        ],
        Slices =
        [
            new("all", text.Resolve("gallery.guide.d3.sAll", "All"), ["rq-submit", "rq-review", "rq-wait", "rq-route", "rq-done", "rq-worker", "rq-notify", "rq-log"]),
            new("clarify", text.Resolve("gallery.guide.d3.sClarify", "Clarify"), ["rq-review", "rq-wait", "rq-notify"], ["e-rq-rev-wait", "e-rq-wait-ntf", "e-rq-wait-rev"]),
            new("engine", text.Resolve("gallery.guide.d3.sEngine", "Engine"), ["rq-submit", "rq-review", "rq-route", "rq-done", "rq-log"], ["e-rq-sub-rev", "e-rq-rev-rt", "e-rq-rt-done", "e-rq-done-log"]),
        ],
        Columns =
        [
            new("s1", text.Resolve("gallery.guide.d3.c1", "Intake"), "1"),
            new("s2", text.Resolve("gallery.guide.d3.c2", "Review"), "2"),
            new("s3", text.Resolve("gallery.guide.d3.c3", "Clarify"), "3"),
            new("s4", text.Resolve("gallery.guide.d3.c4", "Route"), "4"),
            new("s5", text.Resolve("gallery.guide.d3.c5", "Resolve"), "5"),
        ],
        Contours =
        [
            new("lane-fsm", text.Resolve("gallery.guide.d3.laneFsm", "State Machine"), NaGuideTone.Blue, Row: 1, Col: 1, ColSpan: 5),
            new("lane-svc", text.Resolve("gallery.guide.d3.laneSvc", "Background Services & Journal"), NaGuideTone.Slate, Row: 2, Col: 1, ColSpan: 5),
        ],
        Nodes =
        [
            new()
            {
                Id = "rq-submit",
                OrbitSlot = "entry",
                ContourId = "lane-fsm",
                ColIndex = 1,
                Row = 1,
                Icon = "ti-inbox",
                StepLabel = text.Resolve("gallery.guide.step1", "Step 1"),
                Title = text.Resolve("gallery.guide.d3.sub.title", "Submit"),
                Code = "received",
                Summary = text.Resolve("gallery.guide.d3.sub.summary", "Registers payload and attachments."),
                Tone = NaGuideTone.Blue,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d3.sub.badge", "Step 1 · Intake"),
                    Code = "received",
                    Lead = text.Resolve("gallery.guide.d3.sub.lead", "Creates record and captures author metadata."),
                    Impact = text.Resolve("gallery.guide.d3.sub.impact", "State machine enqueues item for review."),
                    DeveloperNotes = ["POST /api/requests -> 201 Created", "Idempotency key: X-Request-Id"],
                },
            },
            new()
            {
                Id = "rq-review",
                OrbitSlot = "top",
                ContourId = "lane-fsm",
                ColIndex = 2,
                Row = 1,
                Icon = "ti-search",
                StepLabel = text.Resolve("gallery.guide.step2", "Step 2"),
                Title = text.Resolve("gallery.guide.d3.rev.title", "Triage"),
                Code = "in_review",
                Summary = text.Resolve("gallery.guide.d3.rev.summary", "Classification, completeness check, and routing."),
                Tone = NaGuideTone.Steel,
                Chips = [text.Resolve("gallery.guide.d3.rev.chip", "Rules")],
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d3.rev.badge", "Step 2 · Review"),
                    Code = "in_review",
                    Lead = text.Resolve("gallery.guide.d3.rev.lead", "Analyzer and owner verify input completeness."),
                    Impact = text.Resolve("gallery.guide.d3.rev.impact", "Transitions to clarification or routes to execution team."),
                    Points =
                    [
                        text.Resolve("gallery.guide.d3.rev.p1", "Assigns category tags."),
                        text.Resolve("gallery.guide.d3.rev.p2", "Evaluates urgency."),
                    ],
                    DeveloperNotes = ["Transition table: received -> in_review -> {waiting, routed, resolved}"],
                },
            },
            new()
            {
                Id = "rq-wait",
                OrbitSlot = "bottom-right",
                ContourId = "lane-fsm",
                ColIndex = 3,
                Row = 1,
                Icon = "ti-help-circle",
                StepLabel = text.Resolve("gallery.guide.step3", "Step 3"),
                Title = text.Resolve("gallery.guide.d3.wait.title", "Awaiting Info"),
                Code = "waiting",
                Summary = text.Resolve("gallery.guide.d3.wait.summary", "Structured questionnaire sent to author."),
                Tone = NaGuideTone.Amber,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d3.wait.badge", "Step 3 · Waiting"),
                    Code = "waiting",
                    Lead = text.Resolve("gallery.guide.d3.wait.lead", "When fields are missing, generates a short question form."),
                    Impact = text.Resolve("gallery.guide.d3.wait.impact", "Emits notification event and awaits reply."),
                    DeveloperNotes = ["SLA timer paused while state = waiting."],
                },
            },
            new()
            {
                Id = "rq-route",
                OrbitSlot = "bottom-left",
                ContourId = "lane-fsm",
                ColIndex = 4,
                Row = 1,
                Icon = "ti-arrows-exchange",
                StepLabel = text.Resolve("gallery.guide.step4", "Step 4"),
                Title = text.Resolve("gallery.guide.d3.rt.title", "Routed"),
                Code = "routed",
                Summary = text.Resolve("gallery.guide.d3.rt.summary", "Assigns owning engineering group."),
                Tone = NaGuideTone.Purple,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d3.rt.badge", "Step 4 · Routed"),
                    Code = "routed",
                    Lead = text.Resolve("gallery.guide.d3.rt.lead", "Owning team receives ticket and context."),
                    Impact = text.Resolve("gallery.guide.d3.rt.impact", "Moves to resolved upon completion."),
                },
            },
            new()
            {
                Id = "rq-done",
                OrbitSlot = "exit",
                ContourId = "lane-fsm",
                ColIndex = 5,
                Row = 1,
                Icon = "ti-circle-check",
                StepLabel = text.Resolve("gallery.guide.step5", "Step 5"),
                Title = text.Resolve("gallery.guide.d3.done.title", "Resolved"),
                Code = "resolved",
                Summary = text.Resolve("gallery.guide.d3.done.summary", "Publishes resolution and notifies author."),
                Tone = NaGuideTone.Green,
                ToneVariant = NaGuideToneVariant.Vivid,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d3.done.badge", "Step 5 · Done"),
                    Code = "resolved",
                    Lead = text.Resolve("gallery.guide.d3.done.lead", "Request is closed with documented outcome."),
                    Impact = text.Resolve("gallery.guide.d3.done.impact", "Writes terminal entry to append-only journal."),
                    Actions =
                    [
                        new(text.Resolve("gallery.guide.d3.done.action", "Stand Settings"), Href: "/settings", Icon: "ti-settings"),
                    ],
                },
            },
            new()
            {
                Id = "rq-worker",
                ViewIds = ["detailed"],
                ContourId = "lane-svc",
                ColIndex = 2,
                Row = 1,
                Icon = "ti-apps",
                Title = text.Resolve("gallery.guide.d3.wrk.title", "Analysis Worker"),
                Code = "svc.analyze",
                Summary = text.Resolve("gallery.guide.d3.wrk.summary", "Async triage and draft summary."),
                Tone = NaGuideTone.Teal,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d3.wrk.badge", "Service · Worker"),
                    Code = "svc.analyze",
                    Lead = text.Resolve("gallery.guide.d3.wrk.lead", "Background worker consumes review queue."),
                    DeveloperNotes = ["Retries: exponential backoff up to 3x."],
                },
            },
            new()
            {
                Id = "rq-notify",
                ViewIds = ["detailed"],
                ContourId = "lane-svc",
                ColIndex = 3,
                Row = 1,
                Icon = "ti-bell",
                Title = text.Resolve("gallery.guide.d3.ntf.title", "Notification Gateway"),
                Code = "svc.notify",
                Summary = text.Resolve("gallery.guide.d3.ntf.summary", "Delivers email and chat alerts."),
                Tone = NaGuideTone.Crimson,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d3.ntf.badge", "Service · Alerts"),
                    Code = "svc.notify",
                    Lead = text.Resolve("gallery.guide.d3.ntf.lead", "Dispatches alerts on clarification and completion."),
                },
            },
            new()
            {
                Id = "rq-log",
                ViewIds = ["detailed"],
                ContourId = "lane-svc",
                ColIndex = 4,
                ColSpan = 2,
                Row = 1,
                Icon = "ti-database-export",
                Title = text.Resolve("gallery.guide.d3.log.title", "Event Journal"),
                Code = "audit_log",
                Summary = text.Resolve("gallery.guide.d3.log.summary", "Immutable transition history."),
                Tone = NaGuideTone.Olive,
                Inspector = new()
                {
                    Badge = text.Resolve("gallery.guide.d3.log.badge", "Storage · Audit"),
                    Code = "audit_log",
                    Lead = text.Resolve("gallery.guide.d3.log.lead", "Every state transition appends an immutable row."),
                    DeveloperNotes = ["Retention: 365 days, indexed by (RequestId, Timestamp)."],
                },
            },
        ],
        Edges =
        [
            new("e-rq-sub-rev", "rq-submit", "rq-review", text.Resolve("gallery.guide.d3.e1", "to triage"), Tone: NaGuideTone.Blue),
            new("e-rq-rev-wait", "rq-review", "rq-wait", text.Resolve("gallery.guide.d3.e2", "clarify"), Tone: NaGuideTone.Amber),
            new("e-rq-wait-rev", "rq-wait", "rq-review", text.Resolve("gallery.guide.d3.e3", "reply"), Tone: NaGuideTone.Amber, Dashed: true),
            new("e-rq-rev-rt", "rq-review", "rq-route", text.Resolve("gallery.guide.d3.e4", "assign"), Tone: NaGuideTone.Purple),
            new("e-rq-rt-done", "rq-route", "rq-done", text.Resolve("gallery.guide.d3.e5", "done"), Tone: NaGuideTone.Green),
            new("e-rq-rev-wrk", "rq-review", "rq-worker", text.Resolve("gallery.guide.d3.e6", "job"), Tone: NaGuideTone.Teal),
            new("e-rq-wait-ntf", "rq-wait", "rq-notify", text.Resolve("gallery.guide.d3.e7", "prompt"), Tone: NaGuideTone.Crimson),
            new("e-rq-done-log", "rq-done", "rq-log", text.Resolve("gallery.guide.d3.e8", "append"), Tone: NaGuideTone.Olive, Dashed: true),
        ],
        Flows =
        [
            new("f-rq-submit", "rq-submit", NaGuideTone.Blue, ["rq-submit", "rq-review"], [new("e-rq-sub-rev", Order: 1)]),
            new("f-rq-review", "rq-review", NaGuideTone.Steel, ["rq-review", "rq-wait", "rq-route", "rq-worker"],
            [
                new("e-rq-rev-wait", Order: 1),
                new("e-rq-rev-rt", Order: 2),
                new("e-rq-rev-wrk", Order: 3),
            ]),
            new("f-rq-wait", "rq-wait", NaGuideTone.Amber, ["rq-wait", "rq-notify", "rq-review"],
            [
                new("e-rq-wait-ntf", Order: 1),
                new("e-rq-wait-rev", Dashed: true, Order: 2),
            ]),
            new("f-rq-route", "rq-route", NaGuideTone.Purple, ["rq-route", "rq-done"], [new("e-rq-rt-done", Order: 1)]),
            new("f-rq-done", "rq-done", NaGuideTone.Green, ["rq-done", "rq-log"], [new("e-rq-done-log", Order: 1)]),
            new("f-rq-worker", "rq-worker", NaGuideTone.Teal, ["rq-worker", "rq-review"], [new("e-rq-rev-wrk", Order: 1)]),
            new("f-rq-notify", "rq-notify", NaGuideTone.Crimson, ["rq-notify", "rq-wait"], [new("e-rq-wait-ntf", Order: 1)]),
            new("f-rq-log", "rq-log", NaGuideTone.Olive, ["rq-log", "rq-done"], [new("e-rq-done-log", Order: 1)]),
        ],
    };

    /// <summary>4. Extended architecture stand showcasing nested contours and all 16 palette hues x 3 variants.</summary>
    public static NaGuideDocument CreateExtendedPaletteStand(NaUiText text, bool expandedText) => new()
    {
        Title = text.Resolve("gallery.guide.d4.title", "Extended 16×3 Palette & Nested Contours"),
        Summary = text.Resolve("gallery.guide.d4.summary", "All 16 palette hues with soft / base / vivid variants, nested contour layout, and live ResizeObserver arrow recalculation."),
        Views =
        [
            new("palette", text.Resolve("gallery.guide.d4.view", "Palette"), NaGuideLayoutKind.Swimlanes, EdgeRouting: NaGuideEdgeRouting.Orthogonal),
        ],
        Columns =
        [
            new("g1", text.Resolve("gallery.guide.d4.c1", "Edge"), "1"),
            new("g2", text.Resolve("gallery.guide.d4.c2", "Route"), "2"),
            new("g3", text.Resolve("gallery.guide.d4.c3", "Compute"), "3"),
            new("g4", text.Resolve("gallery.guide.d4.c4", "Sink"), "4"),
        ],
        Contours =
        [
            new("c-outer", text.Resolve("gallery.guide.d4.cOuter", "Processing Cluster (Outer Contour)"), NaGuideTone.Indigo, Row: 1, Col: 1, ColSpan: 4),
            new("c-inner", text.Resolve("gallery.guide.d4.cInner", "Pipeline Core (Nested Contour)"), NaGuideTone.Teal, Row: 2, Col: 2, ColSpan: 2, ParentContourId: "c-outer"),
            new("c-obs", text.Resolve("gallery.guide.d4.cObs", "Observability & Security"), NaGuideTone.Slate, Row: 2, Col: 1, ColSpan: 4),
        ],
        Nodes =
        [
            PaletteNode("p-blue", "c-outer", 1, 1, "ti-world", "Edge Proxy", NaGuideTone.Blue, NaGuideToneVariant.Base, text, expandedText),
            PaletteNode("p-steel", "c-outer", 2, 1, "ti-key", "Auth Gate", NaGuideTone.Steel, NaGuideToneVariant.Soft, text, expandedText),
            PaletteNode("p-cyan", "c-outer", 3, 1, "ti-arrows-exchange", "Router", NaGuideTone.Cyan, NaGuideToneVariant.Vivid, text, expandedText),
            PaletteNode("p-teal", "c-outer", 4, 1, "ti-lock", "TLS Term", NaGuideTone.Teal, NaGuideToneVariant.Base, text, expandedText),

            PaletteNode("p-green", "c-inner", 1, 1, "ti-apps", "Parser", NaGuideTone.Green, NaGuideToneVariant.Base, text, expandedText),
            PaletteNode("p-emerald", "c-inner", 2, 1, "ti-refresh", "Normalizer", NaGuideTone.Emerald, NaGuideToneVariant.Vivid, text, expandedText),
            PaletteNode("p-olive", "c-inner", 1, 2, "ti-filter", "Enricher", NaGuideTone.Olive, NaGuideToneVariant.Soft, text, expandedText),
            PaletteNode("p-amber", "c-inner", 2, 2, "ti-clock", "Scheduler", NaGuideTone.Amber, NaGuideToneVariant.Base, text, expandedText),

            PaletteNode("p-orange", "c-outer", 1, 2, "ti-cloud-upload", "Ingest", NaGuideTone.Orange, NaGuideToneVariant.Base, text, expandedText),
            PaletteNode("p-coral", "c-outer", 4, 2, "ti-world-upload", "Dispatcher", NaGuideTone.Coral, NaGuideToneVariant.Vivid, text, expandedText),

            PaletteNode("p-crimson", "c-obs", 1, 1, "ti-alert-triangle", "Alerting", NaGuideTone.Crimson, NaGuideToneVariant.Base, text, expandedText),
            PaletteNode("p-rose", "c-obs", 2, 1, "ti-exclamation-mark", "Anomaly", NaGuideTone.Rose, NaGuideToneVariant.Soft, text, expandedText),
            PaletteNode("p-purple", "c-obs", 3, 1, "ti-chart-bar", "Metrics", NaGuideTone.Purple, NaGuideToneVariant.Base, text, expandedText),
            PaletteNode("p-violet", "c-obs", 4, 1, "ti-topology-star-3", "Tracing", NaGuideTone.Violet, NaGuideToneVariant.Vivid, text, expandedText),

            PaletteNode("p-indigo", "c-obs", 1, 2, "ti-database", "Cold Store", NaGuideTone.Indigo, NaGuideToneVariant.Soft, text, expandedText),
            PaletteNode("p-slate", "c-obs", 2, 2, "ti-file-text", "Audit Log", NaGuideTone.Slate, NaGuideToneVariant.Base, text, expandedText),
        ],
        Edges =
        [
            new("ep-1", "p-blue", "p-steel", "HTTPS", Tone: NaGuideTone.Blue),
            new("ep-2", "p-steel", "p-cyan", "JWT", Tone: NaGuideTone.Steel),
            new("ep-3", "p-cyan", "p-teal", "mTLS", Tone: NaGuideTone.Cyan),
            new("ep-4", "p-orange", "p-green", "batch", Tone: NaGuideTone.Orange),
            new("ep-5", "p-green", "p-emerald", "ast", Tone: NaGuideTone.Green),
            new("ep-6", "p-emerald", "p-amber", "tick", Tone: NaGuideTone.Emerald),
            new("ep-7", "p-olive", "p-amber", "rules", Tone: NaGuideTone.Olive, Dashed: true),
            new("ep-8", "p-amber", "p-coral", "emit", Tone: NaGuideTone.Coral),
            new("ep-9", "p-crimson", "p-rose", "signal", Tone: NaGuideTone.Crimson),
            new("ep-10", "p-purple", "p-violet", "span", Tone: NaGuideTone.Violet),
        ],
        Flows =
        [
            new("fp-edge", "p-blue", NaGuideTone.Blue, ["p-blue", "p-steel", "p-cyan", "p-teal"],
            [
                new("ep-1", Order: 1),
                new("ep-2", Order: 2),
                new("ep-3", Order: 3),
            ]),
            new("fp-core", "p-orange", NaGuideTone.Emerald, ["p-orange", "p-green", "p-emerald", "p-amber", "p-coral"],
            [
                new("ep-4", Order: 1),
                new("ep-5", Order: 2),
                new("ep-6", Order: 3),
                new("ep-8", Order: 4),
            ]),
            new("fp-obs", "p-crimson", NaGuideTone.Crimson, ["p-crimson", "p-rose"], [new("ep-9", Order: 1)]),
            new("fp-trace", "p-purple", NaGuideTone.Violet, ["p-purple", "p-violet"], [new("ep-10", Order: 1)]),
        ],
    };

    private static NaGuideNode PaletteNode(
        string id,
        string contourId,
        int col,
        int row,
        string icon,
        string title,
        NaGuideTone tone,
        NaGuideToneVariant variant,
        NaUiText text,
        bool expandedText)
    {
        var toneName = tone.ToString().ToLowerInvariant();
        var varName = variant.ToString().ToLowerInvariant();
        return new NaGuideNode
        {
            Id = id,
            ContourId = contourId,
            ColIndex = col,
            Row = row,
            Icon = icon,
            Title = title,
            StepLabel = varName,
            Code = $"{toneName}.{varName}",
            Summary = expandedText
                ? string.Format(text.Resolve("gallery.guide.d4.nodeExpanded", "Expanded card text to verify live HTML grid height growth and ResizeObserver SVG arrow recalculation ({0}/{1})."), toneName, varName)
                : string.Format(text.Resolve("gallery.guide.d4.nodeCompact", "Tone {0} ({1})"), toneName, varName),
            Tone = tone,
            ToneVariant = variant,
            Inspector = new()
            {
                Badge = $"{toneName} · {varName}",
                Code = $"data-na-tone=\"{toneName}\"",
                Lead = text.Resolve("gallery.guide.d4.nodeLead", "Ink, background, border, and glow are derived via color-mix(in srgb, ...) against the active theme."),
                Impact = text.Resolve("gallery.guide.d4.nodeImpact", "Switching across all 14 themes updates card contrast automatically without per-theme hex tables."),
                Actions =
                [
                    new(text.Resolve("gallery.guide.d4.openGraph", "Open Topology Graph"), Href: "/graph", Icon: "ti-arrow-right"),
                ],
            },
        };
    }
}
