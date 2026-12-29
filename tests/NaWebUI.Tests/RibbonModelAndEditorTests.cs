using NaWebUI.Ribbon;
using Xunit;

namespace NaWebUI.Tests;

public sealed class RibbonModelAndEditorTests
{
    private static RibbonDocument CreateSampleDocument() => new()
    {
        Leading = [new RibbonPlacement("lead-home", "app.home", TitleOverride: "Главная")],
        Tabs =
        [
            new RibbonTab(
                "tab-main",
                "Главная",
                [
                    new RibbonGroup(
                        "grp-ops",
                        "Операции",
                        [
                            new RibbonPlacement("btn-run", "ops.run", TitleOverride: "Запуск", Size: RibbonSize.Large),
                            new RibbonPlacement("btn-stop", "ops.stop", TitleOverride: "Стоп", Size: RibbonSize.Medium),
                        ])
                ],
                Alignment: RibbonTabAlignment.Start),
            new RibbonTab(
                "tab-help",
                "Справка",
                [],
                Alignment: RibbonTabAlignment.End)
        ],
        Trailing = [new RibbonPlacement("trail-info", "app.info", ShowLabel: false)],
    };

    [Fact]
    public void DocumentSerializesCyrillicUnescapedAndEscapesScriptTags()
    {
        var doc = new RibbonDocument
        {
            Tabs =
            [
                new RibbonTab(
                    "tab-1",
                    "Главная <script>alert(1)</script>",
                    [
                        new RibbonGroup(
                            "grp-1",
                            "Данные",
                            [new RibbonPlacement("item-1", "cmd.open", TitleOverride: "Открыть")])
                    ])
            ]
        };

        var json = doc.ToJson();
        Assert.Contains("Главная", json, StringComparison.Ordinal);
        Assert.Contains("Открыть", json, StringComparison.Ordinal);
        Assert.DoesNotContain("\\u0413", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("<script>", json, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("\\u003Cscript\\u003E", json, StringComparison.OrdinalIgnoreCase);

        var roundTripped = RibbonDocument.FromJson(json);
        Assert.Equal("Главная <script>alert(1)</script>", roundTripped.Tabs[0].Title);
        Assert.Equal("Открыть", roundTripped.Tabs[0].Groups[0].Items[0].TitleOverride);
    }

    [Fact]
    public void DocumentValidationEnforcesLimitsAndRejectsInvalidSchema()
    {
        var tooManyTabs = Enumerable.Range(0, 33)
            .Select(i => new RibbonTab($"tab-{i}", $"Tab {i}", []))
            .ToArray();
        var doc = new RibbonDocument { Tabs = tooManyTabs };
        Assert.Throws<ArgumentException>(() => doc.Validate());

        var badSchema = new RibbonDocument { SchemaVersion = 99 };
        Assert.Throws<ArgumentException>(() => badSchema.Validate());

        var duplicateId = new RibbonDocument
        {
            Tabs =
            [
                new RibbonTab("dup", "One", []),
                new RibbonTab("dup", "Two", []),
            ]
        };
        Assert.Throws<ArgumentException>(() => duplicateId.Validate());

        var controlChar = new RibbonDocument
        {
            Tabs = [new RibbonTab("t1", "Line1\nLine2", [])]
        };
        Assert.Throws<ArgumentException>(() => controlChar.Validate());

        Assert.Throws<ArgumentException>(() => RibbonDocument.Parse(new string(' ', RibbonDocument.MaxJsonLength + 1)));
    }

    [Fact]
    public void RibbonEditorAppliesImmutableOperationsAndRespectsPolicy()
    {
        var original = CreateSampleDocument();
        var policy = new RibbonEditPolicy();

        var addTab = RibbonEditor.Apply(
            original,
            new RibbonAddTab(new RibbonTab("tab-custom", "Пользовательская", [])),
            policy);
        Assert.True(addTab.Success);
        Assert.Equal(2, original.Tabs.Length);
        Assert.Equal(3, addTab.Document.Tabs.Length);

        var addGroup = RibbonEditor.Apply(
            addTab.Document,
            new RibbonAddGroup("tab-custom", new RibbonGroup("grp-custom", "Моя группа", [])),
            policy);
        Assert.True(addGroup.Success);

        var addItem = RibbonEditor.Apply(
            addGroup.Document,
            new RibbonAddItem("grp-custom", new RibbonPlacement("btn-custom", "ops.custom")),
            policy);
        Assert.True(addItem.Success);

        var copyItem = RibbonEditor.Apply(
            addItem.Document,
            new RibbonCopyItem("btn-run", "btn-run-copy", "grp-custom"),
            policy);
        Assert.True(copyItem.Success);
        Assert.Equal(2, copyItem.Document.Tabs[2].Groups[0].Items.Length);

        var moveItem = RibbonEditor.Apply(
            copyItem.Document,
            new RibbonMoveItem("btn-run-copy", "grp-custom", BeforeId: "btn-custom"),
            policy);
        Assert.True(moveItem.Success);
        Assert.Equal("btn-run-copy", moveItem.Document.Tabs[2].Groups[0].Items[0].Id);

        var rename = RibbonEditor.Apply(
            moveItem.Document,
            new RibbonRenameNode("btn-custom", "Переименовано"),
            policy);
        Assert.True(rename.Success);
        Assert.Equal("Переименовано", rename.Document.Tabs[2].Groups[0].Items[1].TitleOverride);

        var resize = RibbonEditor.Apply(
            rename.Document,
            new RibbonSetSize("btn-custom", RibbonSize.Small),
            policy);
        Assert.True(resize.Success);
        Assert.Equal(RibbonSize.Small, resize.Document.Tabs[2].Groups[0].Items[1].Size);

        var align = RibbonEditor.Apply(
            resize.Document,
            new RibbonSetTabAlignment("tab-custom", RibbonTabAlignment.End),
            policy);
        Assert.True(align.Success);
        Assert.Equal(RibbonTabAlignment.End, align.Document.Tabs[2].Alignment);

        var pin = RibbonEditor.Apply(align.Document, new RibbonSetPinned("btn-custom", true), policy);
        Assert.True(pin.Success);
        var removePinned = RibbonEditor.Apply(pin.Document, new RibbonRemoveNode("btn-custom"), policy);
        Assert.False(removePinned.Success);
        Assert.Equal(pin.Document, removePinned.Document);

        var lockedPolicy = new RibbonEditPolicy(
            original,
            new Dictionary<string, RibbonEditRules>
            {
                ["btn-run"] = RibbonEditRules.Move,
            },
            restrictTemplates: true);
        var forbiddenRename = RibbonEditor.Apply(original, new RibbonRenameNode("btn-run", "No"), lockedPolicy);
        Assert.False(forbiddenRename.Success);
        var forbiddenRemove = RibbonEditor.Apply(original, new RibbonRemoveNode("btn-run"), lockedPolicy);
        Assert.False(forbiddenRemove.Success);
    }

    [Fact]
    public async Task CommandDispatcherEnforcesBusyProtectionAndAvailability()
    {
        using var dispatcher = new RibbonCommandDispatcher();
        var action = new ActionDescription("ops.run", "Запуск");
        var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

        var firstTask = dispatcher.ExecuteAsync(
            new CommandInvocation("ops.run", "btn-run"),
            action,
            editing: false,
            async (_, _) =>
            {
                started.SetResult();
                await release.Task;
                return new CommandResult(true);
            });

        await started.Task;
        Assert.True(dispatcher.IsBusy("ops.run"));

        var second = await dispatcher.ExecuteAsync(
            new CommandInvocation("ops.run", "btn-run"),
            action,
            editing: false,
            (_, _) => Task.FromResult(new CommandResult(true)));
        Assert.False(second.Success);

        release.SetResult();
        var first = await firstTask;
        Assert.True(first.Success);
        Assert.False(dispatcher.IsBusy("ops.run"));

        var blockedInEdit = await dispatcher.ExecuteAsync(
            new CommandInvocation("ops.run", "btn-run"),
            action,
            editing: true,
            (_, _) => Task.FromResult(new CommandResult(true)));
        Assert.False(blockedInEdit.Success);

        var separatorResult = await dispatcher.ExecuteAsync(
            new CommandInvocation("ops.sep", "sep-1"),
            new ActionDescription("ops.sep", "Sep", Kind: RibbonControlKind.Separator),
            editing: false,
            (_, _) => Task.FromResult(new CommandResult(true)));
        Assert.False(separatorResult.Success);
    }

    [Fact]
    public void RibbonViewFiltersInvisibleActionsUnsafeLinksAndEmptyGroups()
    {
        var doc = new RibbonDocument
        {
            Leading =
            [
                new RibbonPlacement("l-vis", "app.visible"),
                new RibbonPlacement("l-hid", "app.hidden"),
            ],
            Tabs =
            [
                new RibbonTab(
                    "tab-main",
                    "Main",
                    [
                        new RibbonGroup("g-keep", "Keep", [new RibbonPlacement("p1", "app.link")]),
                        new RibbonGroup("g-empty", "Empty", [new RibbonPlacement("p2", "app.hidden")]),
                    ]),
                new RibbonTab(
                    "tab-gated",
                    "Gated",
                    [new RibbonGroup("g-gated", "G", [new RibbonPlacement("p3", "app.visible")])],
                    ActivationKey: "app.hidden"),
            ]
        };

        var actions = new[]
        {
            new ActionDescription("app.visible", "Visible"),
            new ActionDescription("app.hidden", "Hidden", Visible: false),
            new ActionDescription("app.link", "Unsafe Link", Navigation: new NavigationTarget("javascript:alert(1)")),
        };

        var view = RibbonView.Create(doc, actions, editing: false);
        Assert.Single(view.Leading);
        Assert.Single(view.Tabs);
        Assert.Single(view.Tabs[0].Groups);
        Assert.Equal("g-keep", view.Tabs[0].Groups[0].Id);
        Assert.Null(view.Actions["app.link"].Navigation);
        Assert.False(view.Actions["app.link"].Enabled);

        var editView = RibbonView.Create(doc, actions, editing: true);
        Assert.Equal(2, editView.Tabs[0].Groups.Length);
    }
}
