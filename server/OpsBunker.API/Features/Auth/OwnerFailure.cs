using System.Net.Sockets;
using System.Security.Authentication;
using Npgsql;

namespace OpsBunker.API.Features.Auth;

// Never print exception text, server-provided fields or arbitrary SQLSTATE values.
internal readonly record struct OwnerFailure(string Message, bool RetryOpen = false)
{
    internal static OwnerFailure Describe(Exception error)
    {
        for (Exception? cause = error; cause != null; cause = cause.InnerException)
        {
            if (cause is PostgresException pg)
                return pg.SqlState switch
                {
                    "28P01" => new("28P01 PostgreSQL rejected the database role password. Verify the app role on this branch."),
                    "28000" => new("28000 PostgreSQL rejected the role or authentication policy."),
                    "3D000" => new("3D000 Database does not exist on this endpoint."),
                    "42501" => new("42501 Database permission denied. Check the restricted role grants."),
                    "42P01" => new("42P01 Database relation missing. Check migrations."),
                    "42703" => new("42703 Database column missing. Check migrations."),
                    "25006" => new("25006 Read-only database. Verify the primary endpoint."),
                    "53300" => new("53300 PostgreSQL connection limit reached.", true),
                    "57P03" => new("57P03 PostgreSQL is not accepting connections yet.", true),
                    "08001" => new("08001 Cannot establish PostgreSQL connection.", true),
                    "08006" => new("08006 PostgreSQL connection failed.", true),
                    "08004" => new("08004 Server rejected the connection. Check endpoint access."),
                    "XX000" => new("XX000 Internal database or proxy error. Check provider status."),
                    _ => new("DATABASE_ERROR PostgreSQL returned an unclassified error.")
                };
            if (cause is AuthenticationException)
                return new("TLS_FAILED TLS handshake or certificate verification failed. Check hostname, clock and trust store.");
            if (cause is SocketException socket)
                return socket.SocketErrorCode switch
                {
                    SocketError.HostNotFound or SocketError.NoData => new("DNS_FAILED Direct hostname did not resolve."),
                    SocketError.TryAgain => new("DNS_TEMPORARY Temporary name resolution failure.", true),
                    SocketError.ConnectionRefused => new("REFUSED Connection refused. Check endpoint and port."),
                    SocketError.TimedOut => new("TIMEOUT Network connection timed out.", true),
                    SocketError.ConnectionReset => new("RESET Connection reset by peer.", true),
                    SocketError.NetworkUnreachable or SocketError.HostUnreachable => new("UNREACHABLE Network or host unreachable."),
                    _ => new("SOCKET_ERROR Network connection failed.")
                };
            if (cause is TimeoutException) return new("TIMEOUT Database operation timed out.", true);
            if (cause is OperationCanceledException) return new("CANCELLED Operation cancelled.");
            if (cause is EndOfStreamException) return new("DISCONNECTED Connection closed unexpectedly.", true);
        }
        return error switch
        {
            NpgsqlException => new("DRIVER_ERROR Database driver failed. Check connection and TLS settings."),
            ArgumentException or FormatException => new("INVALID_INPUT Check input length and configuration syntax."),
            _ => new("UNCLASSIFIED Unable to determine the cause safely.")
        };
    }
}
