using System.Net;
using Microsoft.AspNetCore.Diagnostics;
using Serilog;
using Serilog.Events;

namespace OpsBunker.API.Configuration;

internal static class ApiLogging
{
    public static void AddApiLogging(this WebApplicationBuilder builder)
    {
        builder.Logging.ClearProviders();
        builder.Services.AddSerilog((_, logger) =>
        {
            var formatter = new SafeLogFormatter();
            logger.ReadFrom.Configuration(builder.Configuration)
                .WriteTo.Console(formatter);

            if (builder.Environment.IsDevelopment() &&
                builder.Configuration.GetValue<bool>("Serilog:LocalFileEnabled"))
            {
                logger.WriteTo.File(formatter,
                    Path.Combine(builder.Environment.ContentRootPath, "logs", "opsbunker-.log"),
                    rollingInterval: RollingInterval.Day,
                    retainedFileCountLimit: 7, retainedFileTimeLimit: TimeSpan.FromDays(7));
            }
        }, preserveStaticLogger: true);
    }

    public static void UseApiRequestLogging(this WebApplication app)
    {
        app.Lifetime.ApplicationStarted.Register(() =>
        {
            foreach (var address in app.Urls)
            {
                if (Uri.TryCreate(address, UriKind.Absolute, out var uri) &&
                    IPAddress.TryParse(uri.DnsSafeHost, out var ip))
                    app.Logger.LogInformation("Listening on {ServerIp} port {ServerPort}", ip.ToString(), uri.Port);
            }
        });

        app.UseSerilogRequestLogging(options =>
        {
            options.Logger = app.Services.GetRequiredService<Serilog.ILogger>();
            options.MessageTemplate = "HTTP {RequestMethod} {RouteTemplate} returned {StatusCode} in {ElapsedMs} ms";
            options.GetLevel = (context, _, error) => (error, context.Response.StatusCode) switch
            {
                (not null, _) or (_, >= 500) => LogEventLevel.Error,
                (_, >= 400) => LogEventLevel.Warning,
                _ => LogEventLevel.Information
            };
            // Replace Serilog's default RequestPath property, even for unmatched routes.
            options.GetMessageTemplateProperties = (context, _, elapsed, status) =>
            {
                var failure = context.Features.Get<IExceptionHandlerFeature>();
                var endpoint = (failure?.Endpoint ?? context.GetEndpoint()) as RouteEndpoint;
                var route = endpoint?.RoutePattern.RawText ?? "unmatched";
                var method = context.Request.Method switch
                {
                    "GET" or "POST" or "PUT" or "PATCH" or "DELETE" or "HEAD" or "OPTIONS" => context.Request.Method,
                    _ => "OTHER"
                };
                var outcome = status switch
                {
                    503 => "ServiceUnavailable",
                    >= 500 when failure != null => "UnhandledError",
                    >= 500 => "ServerError",
                    429 => "RateLimited",
                    401 when route == "api/auth/login" => "LoginRejected",
                    401 => "Unauthenticated",
                    403 => "Forbidden",
                    409 => "Conflict",
                    >= 400 => "RequestRejected",
                    _ => "Completed"
                };
                return [
                    new("RequestMethod", new ScalarValue(method)),
                    new("ServerIp", new ScalarValue(context.Connection.LocalIpAddress?.ToString())),
                    new("ServerPort", new ScalarValue(context.Connection.LocalPort)),
                    new("RouteTemplate", new ScalarValue(route)),
                    new("StatusCode", new ScalarValue(status)),
                    new("ElapsedMs", new ScalarValue(Math.Round(elapsed, 3))),
                    new("TraceId", new ScalarValue(context.TraceIdentifier)),
                    new("Outcome", new ScalarValue(outcome))
                ];
            };
        });
    }
}
