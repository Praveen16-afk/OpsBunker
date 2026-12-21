using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace OpsBunker.API.Features.Projects;

internal sealed class ProjectExceptionHandler : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        if (exception is not DbUpdateException failure ||
            !context.Request.Path.StartsWithSegments("/api/projects"))
            return false;

        var title = failure switch
        {
            DbUpdateConcurrencyException => "The project changed. Reload and try again.",
            { InnerException: PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } }
                => "A project with that name already exists.",
            { InnerException: PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation
                or PostgresErrorCodes.RestrictViolation } }
                when HttpMethods.IsDelete(context.Request.Method)
                => "This project has linked records. Archive it instead.",
            _ => null
        };
        if (title is null) return false;
        await Results.Problem(statusCode: 409, title: title).ExecuteAsync(context);
        return true;
    }
}
