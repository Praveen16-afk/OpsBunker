using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.HttpOverrides;
using Npgsql;
using OpsBunker.API.Configuration;
using Scalar.AspNetCore;
using OpsBunker.API.Data;
using OpsBunker.API.Features.Auth;
using OpsBunker.API.Features.Settings;
using OpsBunker.API.Features.Backup;
using OpsBunker.API.Features.Dashboard;
using OpsBunker.API.Features.Projects;
using OpsBunker.API.Features.Reports;
using OpsBunker.API.Features.Entries;
using OpsBunker.API.Features.Evidence;
using OpsBunker.API.Features.Export;
using OpsBunker.API.Features.Tags;
using OpsBunker.API.Features.Health;
using Microsoft.AspNetCore.Mvc;
using Serilog;

try
{
    await RunAsync(args);
}
catch (Exception error) when (error is not HostAbortedException)
{
    if (args is ["owner", ..])
    {
        Console.Error.WriteLine($"Owner [configuration] {OwnerFailure.Describe(error).Message}");
        Environment.ExitCode = 1;
        return;
    }
    // The configured logger may not exist yet. Never let the runtime print
    // configuration or connection details from an unhandled startup failure.
    using var fallback = new Serilog.LoggerConfiguration()
        .WriteTo.Console(new SafeLogFormatter()).CreateLogger();
    fallback.Fatal("Application host failed");
    Environment.ExitCode = 1;
}

static async Task RunAsync(string[] args)
{
    var owner = args is ["owner", ..];
    if (owner && args is not (["owner", "init" or "check"] or ["owner", "init" or "check", "--prompt"]))
    {
        Console.Error.WriteLine("Usage: owner check [--prompt] or owner init [--prompt]");
        Environment.ExitCode = 1;
        return;
    }
    var restore = args is ["restore", ..];
    var builder = WebApplication.CreateBuilder(owner || restore ? [] : args);
    if (owner && args.Length == 3 && !OwnerCommand.PromptForProduction(builder))
    {
        Environment.ExitCode = 1;
        return;
    }
    var render = builder.Environment.IsProduction() && builder.Configuration["RENDER"] == "true";
    var freeIngress = render && builder.Configuration.GetValue<bool>("ReverseProxy:RenderFreeIngress");
    if (builder.Environment.IsProduction() && (render || builder.Configuration["PORT"] != null))
    {
        var port = builder.Configuration.GetValue("PORT", 10000);
        if (port is < 1 or > 65535) throw new InvalidOperationException("Invalid Render port.");
        builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
    }
    if (render && !freeIngress)
    {
        var networks = builder.Configuration["ReverseProxy:TrustedNetworks"]?
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(System.Net.IPNetwork.Parse).ToArray() ?? [];
        if (networks.Length == 0 || networks.Any(n => n.PrefixLength == 0))
            throw new InvalidOperationException("Configure the trusted Render ingress CIDRs.");
        builder.Services.Configure<ForwardedHeadersOptions>(options =>
        {
            // Only trust the nearest internal load balancer, never arbitrary public senders.
            options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            options.ForwardLimit = 1;
            options.KnownIPNetworks.Clear();
            options.KnownProxies.Clear();
            foreach (var network in networks) options.KnownIPNetworks.Add(network);
        });
    }
    // The CLI reports only allowlisted diagnostics, including during connection retries.
    if (owner) builder.Logging.ClearProviders();
    else builder.AddApiLogging();
    if (owner && string.IsNullOrWhiteSpace(builder.Configuration.GetConnectionString("OpsBunker")))
    {
        Console.Error.WriteLine("Owner [configuration] Missing database connection. For Production use --prompt.");
        Environment.ExitCode = 1;
        return;
    }
    string connection;
    try
    {
        connection = DatabaseSettings.Connection(builder.Configuration, builder.Environment.IsDevelopment());
    }
    catch (Exception error) when (owner && error is InvalidOperationException or ArgumentException or FormatException)
    {
        Console.Error.WriteLine("Owner [configuration] Invalid database settings. Check syntax, VerifyFull and credential source.");
        Environment.ExitCode = 1;
        return;
    }
    builder.Services.AddControllersWithViews(options =>
        options.Filters.Add(new AutoValidateAntiforgeryTokenAttribute()));
    builder.AddOwnerAuthentication();
    builder.Services.AddScoped<SettingsService>();
    builder.Services.AddSingleton(TimeProvider.System);
    builder.Services.AddScoped<DashboardService>();
    builder.Services.AddScoped<ReportService>();
    builder.Services.AddScoped<ExportService>();
    builder.Services.AddScoped<ProjectService>();
    builder.Services.AddOptions<EntryLimits>().BindConfiguration("EntryLimits")
        .ValidateDataAnnotations().ValidateOnStart();
    builder.Services.AddScoped<EntryService>();
    builder.Services.AddScoped<EvidenceService>();
    builder.Services.AddScoped<TagService>();
    builder.Services.AddExceptionHandler<EntryExceptionHandler>();
    builder.Services.AddExceptionHandler<ProjectExceptionHandler>();
    builder.Services.AddOpenApi(options => options.AddSchemaTransformer<EntrySchemaTransformer>());
    builder.Services.AddProblemDetails(options => options.CustomizeProblemDetails = context =>
        context.ProblemDetails.Extensions["traceId"] = context.HttpContext.TraceIdentifier);
    builder.Services.AddDbContext<OpsBunkerDbContext>(options => options.UseNpgsql(connection));
    if (restore) builder.Services.AddScoped<RestoreCommand>();

    var app = builder.Build();
    if (restore)
    {
        await using var host = app;
        await using var scope = host.Services.CreateAsyncScope();
        var terminal = Console.IsInputRedirected || Console.IsOutputRedirected ? null : Console.In;
        Environment.ExitCode = await scope.ServiceProvider.GetRequiredService<RestoreCommand>()
            .RunAsync(args, terminal, Console.Out, CancellationToken.None);
        return;
    }
    if (owner)
    {
        await using var host = app;
        await using var scope = host.Services.CreateAsyncScope();
        Environment.ExitCode = await scope.ServiceProvider.GetRequiredService<OwnerCommand>()
            .RunAsync(checkOnly: args[1] == "check");
        return;
    }

    app.Lifetime.ApplicationStarted.Register(() => app.Logger.LogInformation("Application started"));
    app.Lifetime.ApplicationStopping.Register(() => app.Logger.LogInformation("Application stopping"));
    if (render && !freeIngress) app.UseForwardedHeaders();
    app.UseApiRequestLogging();
    app.Use(async (context, next) =>
    {
        if (context.Request.Path.StartsWithSegments("/api"))
        {
            context.Response.OnStarting(() =>
            {
                var headers = context.Response.Headers;
                headers.CacheControl = "private, no-store";
                headers.XContentTypeOptions = "nosniff";
                headers["Referrer-Policy"] = "no-referrer";
                headers.ContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'";
                return Task.CompletedTask;
            });
        }
        await next();
    });
    app.UseExceptionHandler(new ExceptionHandlerOptions
    {
        // The outer request logger records the final status and trace once, including handled conflicts.
        SuppressDiagnosticsCallback = _ => true,
        ExceptionHandler = context =>
        {
            // EF can wrap a transient PostgreSQL connection failure in an InvalidOperationException.
            var failure = context.Features.Get<IExceptionHandlerFeature>()?.Error;
            for (var error = failure; error != null; error = error.InnerException)
            {
                if (error is NpgsqlException { IsTransient: true } and not PostgresException
                    or PostgresException { SqlState: PostgresErrorCodes.CannotConnectNow or PostgresErrorCodes.TooManyConnections })
                    return Results.Problem(statusCode: 503, title: "Service temporarily unavailable").ExecuteAsync(context);
            }
            return Results.Problem(statusCode: 500, title: "Unexpected server error").ExecuteAsync(context);
        }
    });
    app.UseStatusCodePages();
    // Render's internal HTTP probe must never query PostgreSQL or authenticate a cookie.
    app.MapWhen(ctx => HttpMethods.IsGet(ctx.Request.Method) && ctx.Request.Path == "/api/health/live",
        branch => branch.Run(ctx => Results.Ok(new HealthResponse("alive")).ExecuteAsync(ctx)));
    if (freeIngress) app.UseRenderFreeIngress();
    if (!app.Environment.IsDevelopment())
    {
        app.UseHsts();
        app.UseHttpsRedirection();
        // A host without an HTTPS redirect port must never serve the API in cleartext.
        app.Use(async (context, next) =>
        {
            if (!context.Request.IsHttps)
            {
                await Results.Problem(statusCode: 400, title: "HTTPS required.").ExecuteAsync(context);
                return;
            }
            await next();
        });
    }
    var serveClient = app.Environment.IsProduction() &&
        app.Environment.WebRootFileProvider.GetFileInfo("index.html").Exists;
    if (freeIngress && !serveClient)
        throw new InvalidOperationException("Missing compiled OpsBunker frontend.");
    if (serveClient) app.UseClientFiles();
    app.UseRouting();
    app.UseRateLimiter();
    app.UseAuthentication();
    app.UseAuthorization();
    if (app.Environment.IsDevelopment())
    {
        app.MapOpenApi();
        app.MapScalarApiReference(options => options.DisableAgent());
    }
    app.MapControllers().RequireAuthorization();
    if (serveClient) app.MapClientRoutes();
    await app.RunAsync();
}

public partial class Program { }
