using System.Globalization;
using System.Security.Cryptography;

namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// Manages the 4 simulated API key slots with one-time CSPRNG secret generation.
/// Never stores plaintext secrets after returning them from create/rotate.
/// </summary>
public sealed class ControllerKeyStore
{
    private readonly ApiKeySlot[] _keys =
    [
        new ApiKeySlot(1, "Operator Console", "active", "nw_op_9f2a", "2026.12.20 08:15 UTC", "2026.12.28 11:40 UTC", 142),
        new ApiKeySlot(2, "Metrics Scraper", "active", "nw_ms_41c8", "2026.12.22 14:02 UTC", "2026.12.28 12:00 UTC", 894),
        new ApiKeySlot(3, "Unused Slot", "empty", null, null, null, 0),
        new ApiKeySlot(4, "Field Service", "revoked", "nw_fs_0a7d", "2026.11.04 09:30 UTC", "2026.11.29 17:12 UTC", 19)
    ];

    /// <summary>Returns a copy of all 4 slot metadata records.</summary>
    public IReadOnlyList<ApiKeySlot> GetAll() => _keys.ToArray();

    /// <summary>Applies create, rotate, or revoke on a slot (1..4).</summary>
    public (ApiKeySlot Slot, string? OneTimeSecret) Mutate(int slotNumber, string action, string? label)
    {
        if (slotNumber is < 1 or > 4)
        {
            throw new ArgumentOutOfRangeException(nameof(slotNumber), "Slot must be between 1 and 4.");
        }

        var idx = slotNumber - 1;
        var current = _keys[idx];
        var stamp = DateTimeOffset.UtcNow.ToString("yyyy.MM.dd HH:mm", CultureInfo.InvariantCulture) + " UTC";
        var cleanLabel = string.IsNullOrWhiteSpace(label) ? current.Label : label.Trim();
        if (cleanLabel.Length > 36)
        {
            cleanLabel = cleanLabel[..36];
        }

        switch (action.Trim().ToLowerInvariant())
        {
            case "create":
            case "rotate":
                var secret = GenerateOneTimeSecret(slotNumber);
                var next = new ApiKeySlot(slotNumber, cleanLabel, "active", secret[..10], stamp, null, 0);
                _keys[idx] = next;
                return (next, secret);

            case "revoke":
                var revoked = current with { Status = "revoked" };
                _keys[idx] = revoked;
                return (revoked, null);

            default:
                throw new ArgumentException($"Unsupported key action '{action}'. Use create, rotate, or revoke.");
        }
    }

    private static string GenerateOneTimeSecret(int slot)
    {
        var bytes = RandomNumberGenerator.GetBytes(12);
        return $"nw_k{slot}_{Convert.ToHexString(bytes).ToLowerInvariant()}";
    }
}
