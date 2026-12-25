using System.Threading.RateLimiting;
using System.Security.Cryptography.X509Certificates;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using OpsBunker.API.Data;

namespace OpsBunker.API.Features.Auth;

public static class AuthConfiguration
{
    public static void AddOwnerAuthentication(this WebApplicationBuilder builder)
    {
        var services = builder.Services;
        var local = builder.Environment.IsDevelopment();
        var protection = services.AddDataProtection().SetApplicationName("OpsBunker-" + builder.Environment.EnvironmentName);
        if (builder.Environment.IsProduction() && builder.Configuration["RENDER"] == "true")
        {
            // Store only wrapped keys in PostgreSQL. Keep the wrapping certificate in Render secrets.
            var encoded = builder.Configuration.GetRequiredSection("DataProtection:Certificate").Value!;
            var certificate = X509CertificateLoader.LoadPkcs12(
                Convert.FromBase64String(encoded), null, X509KeyStorageFlags.EphemeralKeySet);
            if (!certificate.HasPrivateKey) throw new InvalidOperationException("Missing private key.");
            protection.PersistKeysToDbContext<OpsBunkerDbContext>()
                .ProtectKeysWithCertificate(certificate)
                .UnprotectKeysWithAnyCertificate(certificate);
        }
        services.AddScoped<OwnerCommand>();
        services.AddIdentity<ApplicationUser, IdentityRole<Guid>>()
            .AddEntityFrameworkStores<OpsBunkerDbContext>();
        services.AddOptions<IdentityOptions>()
            .Bind(builder.Configuration.GetRequiredSection("Identity"))
            .Configure(options => options.User.RequireUniqueEmail = true)
            .Validate(options => options.Password.RequiredLength is >= 6 and <= 128,
                "Identity password length must be between 6 and 128.")
            .Validate(options => options.Lockout.AllowedForNewUsers &&
                options.Lockout.MaxFailedAccessAttempts > 0 &&
                options.Lockout.DefaultLockoutTimeSpan > TimeSpan.Zero,
                "Identity lockout must be enabled with positive limits.")
            .ValidateOnStart();

        void ConfigureCookie(CookieBuilder cookie, string name)
        {
            cookie.Name = (local ? "" : "__Host-") + "OpsBunker." + name;
            cookie.Path = "/";
            cookie.HttpOnly = true;
            cookie.SameSite = SameSiteMode.Lax;
            cookie.SecurePolicy = local ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
        }

        services.ConfigureApplicationCookie(options =>
        {
            ConfigureCookie(options.Cookie, "Session");
            options.ExpireTimeSpan = TimeSpan.FromMinutes(30);
            options.SlidingExpiration = true;
            options.Events.OnRedirectToLogin = context =>
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return Task.CompletedTask;
            };
            options.Events.OnRedirectToAccessDenied = context =>
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return Task.CompletedTask;
            };
            // Check revocation without refreshing the ticket on every read.
            options.Events.OnValidatePrincipal = async context =>
            {
                var manager = context.HttpContext.RequestServices.GetRequiredService<SignInManager<ApplicationUser>>();
                if (await manager.ValidateSecurityStampAsync(context.Principal) is null)
                    context.RejectPrincipal();
            };
        });

        services.AddAntiforgery(options =>
        {
            ConfigureCookie(options.Cookie, "Csrf");
            options.HeaderName = "X-CSRF-TOKEN";
            options.SuppressReadingTokenFromFormBody = true;
        });
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy("login", context => Limit(context, 10));
            options.AddPolicy("password", context => Limit(context, 5));
            options.AddPolicy("auth", context => Limit(context, 120));
        });
    }

    private static RateLimitPartition<string> Limit(HttpContext context, int permits) =>
        RateLimitPartition.GetFixedWindowLimiter(context.Connection.RemoteIpAddress?.ToString() ?? "local",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = permits,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            });
}
