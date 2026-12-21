using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;
using OpsBunker.API.Data;
using OpsBunker.API.Features.Auth;
using OpsBunker.API.Features.Dashboard;
using OpsBunker.API.Features.Projects;
using OpsBunker.API.Features.Reports;
using OpsBunker.API.Features.Entries;
using OpsBunker.API.Features.Export;
using OpsBunker.API.Features.Tags;
using Microsoft.AspNetCore.Mvc;

var initializeOwner = args is ["owner", "init"];
var builder = WebApplication.CreateBuilder(initializeOwner ? [] : args);
var connection = DatabaseSettings.Connection(builder.Configuration, builder.Environment.IsDevelopment());
builder.Services.AddControllersWithViews(options =>
    options.Filters.Add(new AutoValidateAntiforgeryTokenAttribute()));
builder.AddOwnerAuthentication();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddScoped<DashboardService>();
builder.Services.AddScoped<ReportService>();
builder.Services.AddScoped<ExportService>();
builder.Services.AddScoped<ProjectService>();
builder.Services.AddOptions<EntryLimits>().BindConfiguration("EntryLimits")
    .ValidateDataAnnotations().ValidateOnStart();
builder.Services.AddScoped<EntryService>();
builder.Services.AddScoped<TagService>();
builder.Services.AddExceptionHandler<EntryExceptionHandler>();
builder.Services.AddExceptionHandler<ProjectExceptionHandler>();
builder.Services.AddOpenApi(options => options.AddSchemaTransformer<EntrySchemaTransformer>());
builder.Services.AddProblemDetails(options => options.CustomizeProblemDetails = context =>
    context.ProblemDetails.Extensions["traceId"] = context.HttpContext.TraceIdentifier);
builder.Services.AddDbContext<OpsBunkerDbContext>(options => options.UseNpgsql(connection));

var app = builder.Build();
if (initializeOwner)
{
    try
    {
        await using var scope = app.Services.CreateAsyncScope();
        Environment.ExitCode = await scope.ServiceProvider.GetRequiredService<OwnerCommand>().RunAsync();
    }
    catch (Exception)
    {
        Console.Error.WriteLine("Initialization aborted. Check input limits, database configuration and migrations.");
        Environment.ExitCode = 1;
    }
    return;
}

app.UseExceptionHandler(handler => handler.Run(context =>
    Results.Problem(statusCode: 500, title: "Unexpected server error").ExecuteAsync(context)));
app.UseStatusCodePages();
if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
    app.UseHttpsRedirection();
}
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
await app.RunAsync();

public partial class Program { }
