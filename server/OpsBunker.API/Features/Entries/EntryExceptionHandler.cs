using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace OpsBunker.API.Features.Entries;

internal sealed class ArchivedProjectException : Exception;

internal sealed class EntryExceptionHandler : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        if (!context.Request.Path.StartsWithSegments("/api/entries")) return false;
        var title = exception switch
        {
            ArchivedProjectException => "Restore the archived project before adding entries.",
            DbUpdateConcurrencyException => "This entry changed. Reload and try again.",
            DbUpdateException { InnerException: PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation
                or PostgresErrorCodes.UniqueViolation } } => "A linked record changed. Reload and try again.",
            _ => null
        };
        if (title is null) return false;
        await Results.Problem(statusCode: 409, title: title).ExecuteAsync(context);
        return true;
    }
}
