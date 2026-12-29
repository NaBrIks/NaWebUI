namespace NaWebUI.Guide;

/// <summary>
/// Validates referential integrity across views, slices, columns, contours, nodes, edges, and flows.
/// </summary>
public static class NaGuideValidator
{
    /// <summary>
    /// Validates <paramref name="document"/> and returns all detected errors.
    /// An empty list indicates a valid document.
    /// </summary>
    public static IReadOnlyList<NaGuideValidationError> Validate(NaGuideDocument document)
    {
        ArgumentNullException.ThrowIfNull(document);

        var errors = new List<NaGuideValidationError>();

        var viewIds = CheckUnique(document.Views.Select(static v => v.Id), "view", errors);
        CheckUnique(document.Slices.Select(static s => s.Id), "slice", errors);
        var columnIds = CheckUnique(document.Columns.Select(static c => c.Id), "column", errors);
        var contourIds = CheckUnique(document.Contours.Select(static c => c.Id), "contour", errors);
        var nodeIds = CheckUnique(document.Nodes.Select(static n => n.Id), "node", errors);
        var edgeIds = CheckUnique(document.Edges.Select(static e => e.Id), "edge", errors);
        CheckUnique(document.Flows.Select(static f => f.Id), "flow", errors);

        foreach (var contour in document.Contours)
        {
            if (!string.IsNullOrWhiteSpace(contour.ParentContourId) && !contourIds.Contains(contour.ParentContourId))
            {
                errors.Add(new("contour.parent_missing",
                    $"Contour '{contour.Id}' references missing parentContourId '{contour.ParentContourId}'."));
            }
        }

        foreach (var node in document.Nodes)
        {
            if (node.ViewIds is { Count: > 0 })
            {
                foreach (var viewId in node.ViewIds)
                {
                    if (!viewIds.Contains(viewId))
                    {
                        errors.Add(new("node.view_missing",
                            $"Node '{node.Id}' references missing viewId '{viewId}'."));
                    }
                }
            }

            if (!string.IsNullOrWhiteSpace(node.ContourId) && !contourIds.Contains(node.ContourId))
            {
                errors.Add(new("node.contour_missing",
                    $"Node '{node.Id}' references missing contourId '{node.ContourId}'."));
            }

            if (!string.IsNullOrWhiteSpace(node.Col) && columnIds.Count > 0 && !columnIds.Contains(node.Col))
            {
                errors.Add(new("node.col_missing",
                    $"Node '{node.Id}' references missing column id '{node.Col}'."));
            }
        }

        foreach (var edge in document.Edges)
        {
            if (!nodeIds.Contains(edge.From))
            {
                errors.Add(new("edge.from_missing",
                    $"Edge '{edge.Id}' references missing source node '{edge.From}'."));
            }

            if (!nodeIds.Contains(edge.To))
            {
                errors.Add(new("edge.to_missing",
                    $"Edge '{edge.Id}' references missing target node '{edge.To}'."));
            }
        }

        foreach (var slice in document.Slices)
        {
            foreach (var nodeId in slice.NodeIds)
            {
                if (!nodeIds.Contains(nodeId))
                {
                    errors.Add(new("slice.node_missing",
                        $"Slice '{slice.Id}' references missing node '{nodeId}'."));
                }
            }

            if (slice.EdgeIds is not null)
            {
                foreach (var edgeId in slice.EdgeIds)
                {
                    if (!edgeIds.Contains(edgeId))
                    {
                        errors.Add(new("slice.edge_missing",
                            $"Slice '{slice.Id}' references missing edge '{edgeId}'."));
                    }
                }
            }
        }

        foreach (var flow in document.Flows)
        {
            if (!string.IsNullOrWhiteSpace(flow.TriggerNodeId) && !nodeIds.Contains(flow.TriggerNodeId))
            {
                errors.Add(new("flow.trigger_missing",
                    $"Flow '{flow.Id}' references missing triggerNodeId '{flow.TriggerNodeId}'."));
            }

            if (flow.TargetNodeIds is not null)
            {
                foreach (var targetId in flow.TargetNodeIds)
                {
                    if (!nodeIds.Contains(targetId))
                    {
                        errors.Add(new("flow.target_missing",
                            $"Flow '{flow.Id}' references missing target node '{targetId}'."));
                    }
                }
            }

            if (flow.Steps is not null)
            {
                foreach (var step in flow.Steps)
                {
                    if (!edgeIds.Contains(step.EdgeId))
                    {
                        errors.Add(new("flow.edge_missing",
                            $"Flow '{flow.Id}' references missing edge '{step.EdgeId}'."));
                    }
                }
            }
        }

        return errors;
    }

    /// <summary>
    /// Throws <see cref="InvalidOperationException"/> if <paramref name="document"/> contains validation errors.
    /// </summary>
    public static void ThrowIfInvalid(NaGuideDocument document)
    {
        var errors = Validate(document);
        if (errors.Count == 0)
        {
            return;
        }

        var message = "Invalid NaGuideDocument:\n" + string.Join("\n", errors.Select(static e => $"- [{e.Code}] {e.Message}"));
        throw new InvalidOperationException(message);
    }

    private static HashSet<string> CheckUnique(IEnumerable<string> ids, string kind, List<NaGuideValidationError> errors)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var id in ids)
        {
            if (string.IsNullOrWhiteSpace(id))
            {
                errors.Add(new($"{kind}.id_empty", $"{kind} item is missing a valid id."));
                continue;
            }

            if (!seen.Add(id))
            {
                errors.Add(new($"{kind}.id_duplicate", $"Duplicate {kind} id '{id}'."));
            }
        }

        return seen;
    }
}
