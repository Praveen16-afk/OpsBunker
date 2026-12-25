using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.WebUtilities;
using Npgsql;

namespace OpsBunker.API.Data;

internal static class DatabaseSettings
{
    public static string Connection(IConfiguration config, bool development)
    {
        var connection = config.GetConnectionString("OpsBunker");
        if (string.IsNullOrWhiteSpace(connection))
            throw new InvalidOperationException("Configure ConnectionStrings:OpsBunker.");

        var options = connection.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase) ||
                      connection.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
            ? NeonUri(connection)
            : new NpgsqlConnectionStringBuilder(connection);

        if (!development || options.Host is not ("localhost" or "127.0.0.1" or "::1"))
        {
            if (options.SslMode != SslMode.VerifyFull)
                throw new InvalidOperationException("PostgreSQL requires SSL Mode=VerifyFull.");
            options.GssEncryptionMode = GssEncryptionMode.Disable;
            if (options.IncludeErrorDetail || options.LogParameters)
                throw new InvalidOperationException("Sensitive database diagnostics must be disabled.");
        }
        const string prefix = "dpapi:";
        if (options.Password is not { } password || !password.StartsWith(prefix, StringComparison.Ordinal))
            return options.ConnectionString;

        if (!development || !OperatingSystem.IsWindows())
            throw new InvalidOperationException("Supply a separate ConnectionStrings__OpsBunker for this environment.");

        // Windows ConvertFrom-SecureString uses current-user DPAPI over UTF-16LE.
        var bytes = ProtectedData.Unprotect(Convert.FromHexString(password[prefix.Length..]), null,
            DataProtectionScope.CurrentUser);
        try
        {
            options.Password = Encoding.Unicode.GetString(bytes);
            return options.ConnectionString;
        }
        finally
        {
            CryptographicOperations.ZeroMemory(bytes);
        }
    }

    private static NpgsqlConnectionStringBuilder NeonUri(string value)
    {
        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) ||
            !uri.Host.EndsWith(".neon.tech", StringComparison.OrdinalIgnoreCase) ||
            uri.Fragment.Length > 0 || uri.Segments.Length != 2)
            throw new InvalidOperationException("Invalid Neon connection URI.");

        var credentials = uri.UserInfo.Split(':', 2);
        if (credentials.Length != 2 || credentials.Any(string.IsNullOrWhiteSpace))
            throw new InvalidOperationException("Missing Neon credentials.");

        var options = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.IsDefaultPort ? 5432 : uri.Port,
            Database = Uri.UnescapeDataString(uri.Segments[1]),
            Username = Uri.UnescapeDataString(credentials[0]),
            Password = Uri.UnescapeDataString(credentials[1]),
            SslMode = SslMode.VerifyFull,
            MaxPoolSize = 5
        };
        foreach (var (name, parameter) in QueryHelpers.ParseQuery(uri.Query))
        {
            // Upgrade Neon's usual sslmode=require to certificate and hostname verification.
            switch (name, parameter.ToString())
            {
                case ("sslmode", "require" or "verify-full"): break;
                case ("channel_binding", "require"): options.ChannelBinding = ChannelBinding.Require; break;
                case ("channel_binding", "prefer"): break;
                default: throw new InvalidOperationException("Unsupported Neon connection parameter.");
            }
        }
        return options;
    }
}
