using System.Text.Json;
using Serilog.Events;
using Serilog.Formatting;

namespace OpsBunker.API.Configuration;

// Both sinks use the same allowlist. Framework messages, scopes and exceptions can
// contain URLs, SQL, authentication data and user input even at Warning or Error.
internal sealed class SafeLogFormatter : ITextFormatter
{
    public void Format(LogEvent entry, TextWriter output)
    {
        object? Value(string key) => (entry.Properties.GetValueOrDefault(key) as ScalarValue)?.Value;

        var source = Value("SourceContext") as string ?? "";
        var timestamp = entry.Timestamp.UtcDateTime;
        var level = entry.Level.ToString();
        var serverIp = Value("ServerIp") as string;
        var serverPort = Value("ServerPort") as int?;
        if (entry.MessageTemplate.Text == "Listening on {ServerIp} port {ServerPort}")
        {
            output.WriteLine(JsonSerializer.Serialize(new { timestamp, level, @event = "Listening", serverIp, serverPort }));
            return;
        }
        if (source == "Serilog.AspNetCore.RequestLoggingMiddleware")
        {
            output.WriteLine(JsonSerializer.Serialize(new
            {
                timestamp, level, @event = "HttpRequest", serverIp, serverPort,
                method = Value("RequestMethod"), route = Value("RouteTemplate"),
                status = Value("StatusCode"), elapsedMs = Value("ElapsedMs"),
                traceId = Value("TraceId"), outcome = Value("Outcome")
            }));
            return;
        }

        var category = source switch
        {
            "OpsBunker.API" or "Program" => "Application",
            _ when source.StartsWith("Microsoft.EntityFrameworkCore", StringComparison.Ordinal) => "EFCore",
            _ when source.StartsWith("Microsoft.AspNetCore", StringComparison.Ordinal) => "AspNetCore",
            _ when source.StartsWith("Npgsql", StringComparison.Ordinal) => "Npgsql",
            _ => "Diagnostic"
        };
        var name = entry.MessageTemplate.Text switch
        {
            "Application started" or "Application stopping" or "Application host failed" or "Owner initialization failed"
                => entry.MessageTemplate.Text,
            _ => category
        };
        var id = (entry.Properties.GetValueOrDefault("EventId") as StructureValue)?
            .Properties.FirstOrDefault(p => p.Name == "Id")?.Value as ScalarValue;
        output.WriteLine(JsonSerializer.Serialize(new { timestamp, level, @event = name, eventId = id?.Value as int? }));
    }
}
