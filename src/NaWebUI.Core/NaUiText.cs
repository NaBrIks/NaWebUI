using System.Reflection;
using System.Text.Json;

namespace NaWebUI.Core;

/// <summary>
/// Lightweight dictionary-based i18n text lookup service supporting arbitrary locales,
/// neutral text keys, and an optional external resolver (e.g. <c>IStringLocalizer</c>).
/// </summary>
public sealed class NaUiText
{
    private readonly Dictionary<string, (string Ru, string En)> _entries = new(StringComparer.Ordinal);
    private readonly Dictionary<string, Dictionary<string, string>> _locales = new(StringComparer.OrdinalIgnoreCase);
    private Func<string, string, string>? _resolver;

    /// <summary>
    /// Initializes a new instance with the specified default language.
    /// </summary>
    /// <param name="defaultLanguage">Initial locale code (for example <c>ru</c> or <c>en</c>).</param>
    public NaUiText(string defaultLanguage = "ru")
    {
        NaCoreTranslations.RegisterDefaults(this);
        LoadEmbeddedCoreDefaults();
        Language = NormalizeLanguage(defaultLanguage);
    }

    /// <summary>Current active locale code.</summary>
    public string Language { get; private set; }

    /// <summary>Raised whenever <see cref="Language"/> or registered translations change.</summary>
    public event Action? Changed;

    /// <summary>
    /// Selects between Russian and English text for the active language (convenience helper for demos).
    /// </summary>
    public string Pick(string ru, string en)
    {
        if (Language == "ru")
        {
            return ru;
        }

        if (Language == "en")
        {
            return en;
        }

        if (_locales.TryGetValue(Language, out var active) && active.TryGetValue(en, out var hit))
        {
            return hit;
        }

        return en;
    }

    /// <summary>
    /// Resolves a neutral i18n key using the custom resolver, active locale dictionary,
    /// legacy bilingual table, English fallback, or the provided <paramref name="fallback"/>.
    /// </summary>
    /// <param name="textKey">Neutral localization key.</param>
    /// <param name="fallback">Default fallback text when the key is missing.</param>
    public string Resolve(string? textKey, string fallback)
    {
        if (string.IsNullOrWhiteSpace(textKey))
        {
            return fallback;
        }

        if (_resolver is not null)
        {
            var custom = _resolver(textKey, fallback);
            if (!string.IsNullOrEmpty(custom))
            {
                return custom;
            }
        }

        if (_locales.TryGetValue(Language, out var active) && active.TryGetValue(textKey, out var value))
        {
            return value;
        }

        if (_entries.TryGetValue(textKey, out var pair))
        {
            return Pick(pair.Ru, pair.En);
        }

        if (_locales.TryGetValue("en", out var en) && en.TryGetValue(textKey, out var enVal))
        {
            return enVal;
        }

        return string.IsNullOrEmpty(fallback) ? textKey : fallback;
    }

    /// <summary>Looks up a registered key or returns the key itself if unregistered.</summary>
    /// <param name="key">Translation key.</param>
    public string this[string key] => Resolve(key, key);

    /// <summary>Registers or overrides a bilingual translation pair.</summary>
    public void AddTranslation(string key, string ru, string en) => _entries[key] = (ru, en);

    /// <summary>Merges a flat key-value dictionary for the given locale (matching JSON i18n files).</summary>
    public void RegisterMessages(string locale, IReadOnlyDictionary<string, string> messages)
    {
        var code = NormalizeLanguage(locale);
        if (!_locales.TryGetValue(code, out var target))
        {
            target = new Dictionary<string, string>(StringComparer.Ordinal);
            _locales[code] = target;
        }

        foreach (var (k, v) in messages)
        {
            target[k] = v;
        }

        Changed?.Invoke();
    }

    /// <summary>Merges a flat JSON string dictionary into the specified locale.</summary>
    /// <param name="locale">Locale code (e.g. <c>de</c>, <c>fr</c>, <c>zh</c>).</param>
    /// <param name="json">Flat UTF-8 JSON object mapping keys to translated strings.</param>
    public void LoadJson(string locale, string json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return;
        }

        var parsed = JsonSerializer.Deserialize<Dictionary<string, string>>(json);
        if (parsed is { Count: > 0 })
        {
            RegisterMessages(locale, parsed);
        }
    }

    /// <summary>Loads all <c>*.json</c> locale files from <paramref name="directoryPath"/> using file stems as locale codes.</summary>
    /// <param name="directoryPath">Path containing <c>ru.json</c>, <c>en.json</c>, <c>de.json</c>, etc.</param>
    public void LoadDirectory(string directoryPath)
    {
        if (string.IsNullOrWhiteSpace(directoryPath) || !Directory.Exists(directoryPath))
        {
            return;
        }

        foreach (var file in Directory.EnumerateFiles(directoryPath, "*.json", SearchOption.TopDirectoryOnly))
        {
            var locale = Path.GetFileNameWithoutExtension(file);
            if (!string.IsNullOrWhiteSpace(locale))
            {
                LoadJson(locale, File.ReadAllText(file));
            }
        }
    }

    private void LoadEmbeddedCoreDefaults()
    {
        const string prefix = "NaWebUI.Core.i18n.";
        var asm = Assembly.GetExecutingAssembly();
        foreach (var name in asm.GetManifestResourceNames())
        {
            if (!name.StartsWith(prefix, StringComparison.Ordinal) || !name.EndsWith(".json", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            var locale = name[prefix.Length..^5];
            using var stream = asm.GetManifestResourceStream(name);
            if (stream is null)
            {
                continue;
            }

            using var reader = new StreamReader(stream);
            LoadJson(locale, reader.ReadToEnd());
        }
    }

    /// <summary>Attaches an external resolver delegate (for example wrapping <c>IStringLocalizer</c>).</summary>
    public void SetResolver(Func<string, string, string>? resolver)
    {
        _resolver = resolver;
        Changed?.Invoke();
    }

    /// <summary>Updates the active UI locale.</summary>
    public void SetLanguage(string language)
    {
        var normalized = NormalizeLanguage(language);
        if (normalized == Language)
        {
            return;
        }

        Language = normalized;
        Changed?.Invoke();
    }

    private static string NormalizeLanguage(string? language) =>
        string.IsNullOrWhiteSpace(language) ? "ru" : language.Trim().ToLowerInvariant();
}
