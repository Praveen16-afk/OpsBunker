using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace OpsBunker.API.Features.Export;

public sealed class UnsafeExportException : Exception { }

public static class ExportSafety
{
    // DTOs exclude all operational and Identity data. This additional check blocks
    // recognizable credentials pasted into otherwise permitted text.
    private static readonly Regex Credential = new(
        @"\b(password|pwd|passwordhash|connectionstrings?|client[_-]?secret|api[_-]?key|access[_-]?token|refresh[_-]?token|opsbunker\.session|authorization|cookie|set-cookie)\s*[""']?\s*[:=]\s*\S" +
        @"|\bbearer\s+[a-z0-9._~-]{12,}|\b(?:postgres(?:ql)?|mongodb(?:\+srv)?|https?)://[^/\s]+@" +
        @"|\b(?:host|server|data source)\s*=[^;\r\n]+;\s*(?:port|database|initial catalog|user id|username)\s*=" +
        @"|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----",
        RegexOptions.CultureInvariant | RegexOptions.IgnoreCase | RegexOptions.NonBacktracking);

    internal static bool ContainsCredential(string text) => Credential.IsMatch(text);

    public static void CheckText(string text)
    {
        if (Credential.IsMatch(text)) throw new UnsafeExportException();
    }

    internal sealed class CheckedString : JsonConverter<string>
    {
        public override string? Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options)
        {
            var text = reader.GetString() ?? throw new JsonException();
            if (text.Contains('\0')) throw new JsonException();
            CheckText(text);
            return text;
        }

        public override void Write(Utf8JsonWriter writer, string value, JsonSerializerOptions options)
        {
            CheckText(value);
            writer.WriteStringValue(value);
        }
    }

    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true,
        Converters = { new CheckedString() }
    };

    internal static bool IsSafeUrl(string? url) => url is null ||
        (Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps &&
         uri.IsWellFormedOriginalString() && uri.UserInfo.Length == 0 &&
         uri.Query.Length == 0 && uri.Fragment.Length == 0 &&
         !url.Any(c => char.IsWhiteSpace(c) || char.IsControl(c) || c == '\\'));

    internal static void CheckUrl(string? url)
    {
        if (!IsSafeUrl(url)) throw new UnsafeExportException();
    }

    public static byte[] JsonBytes(PrivateExport backup)
    {
        foreach (var reference in backup.EvidenceReferences) CheckUrl(reference.Url);
        return JsonSerializer.SerializeToUtf8Bytes(backup, Options);
    }
}
