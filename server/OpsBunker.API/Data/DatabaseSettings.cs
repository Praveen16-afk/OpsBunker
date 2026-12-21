using System.Security.Cryptography;
using System.Text;
using Npgsql;

namespace OpsBunker.API.Data;

internal static class DatabaseSettings
{
    public static string Connection(IConfiguration config, bool development)
    {
        var connection = config.GetConnectionString("OpsBunker");
        if (string.IsNullOrWhiteSpace(connection))
            throw new InvalidOperationException("Configure ConnectionStrings:OpsBunker.");

        var options = new NpgsqlConnectionStringBuilder(connection);
        const string prefix = "dpapi:";
        if (options.Password is not { } password || !password.StartsWith(prefix, StringComparison.Ordinal))
            return connection;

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
}
