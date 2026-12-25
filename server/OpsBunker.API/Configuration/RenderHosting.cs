using System.Net;

namespace OpsBunker.API.Configuration;

internal static class RenderHosting
{
    // Only for a Render Free web service: the edge enforces HTTPS and the service
    // cannot receive private-network traffic. Other plans use explicit trusted CIDRs.
    public static void UseRenderFreeIngress(this WebApplication app)
    {
        var host = app.Configuration["RENDER_EXTERNAL_HOSTNAME"];
        if (string.IsNullOrEmpty(host) || !host.EndsWith(".onrender.com", StringComparison.OrdinalIgnoreCase) ||
            Uri.CheckHostName(host) != UriHostNameType.Dns)
            throw new InvalidOperationException("Missing Render public hostname.");

        app.Use(async (context, next) =>
        {
            var request = context.Request;
            if (!string.Equals(request.Host.Host, host, StringComparison.OrdinalIgnoreCase))
            {
                context.Response.StatusCode = StatusCodes.Status400BadRequest;
                return;
            }
            // Ignore caller-controlled forwarded host and scheme. Render appends
            // the visitor address to the right of any supplied forwarding chain.
            request.Scheme = Uri.UriSchemeHttps;
            var forwarded = request.Headers["X-Forwarded-For"].ToString();
            var last = forwarded.AsSpan(forwarded.LastIndexOf(',') + 1).Trim();
            if (IPAddress.TryParse(last, out var address))
                context.Connection.RemoteIpAddress = address.IsIPv4MappedToIPv6 ? address.MapToIPv4() : address;
            await next();
        });
    }

    private static readonly StaticFileOptions ClientFiles = new()
    {
        OnPrepareResponse = file =>
        {
            var headers = file.Context.Response.Headers;
            headers.CacheControl = file.Context.Request.Path.StartsWithSegments("/assets")
                ? "public, max-age=31536000, immutable" : "no-cache";
            headers.XContentTypeOptions = "nosniff";
            headers.XFrameOptions = "DENY";
            headers["Referrer-Policy"] = "no-referrer";
            headers.ContentSecurityPolicy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
                "img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
        }
    };

    public static void UseClientFiles(this WebApplication app) =>
        app.UseWhen(ctx => ctx.Request.Path.StartsWithSegments("/assets") ||
            ctx.Request.Path == "/favicon.ico" || ctx.Request.Path == "/index.html",
            branch => branch.UseStaticFiles(ClientFiles));

    public static void MapClientRoutes(this WebApplication app)
    {
        // Limit HTML fallbacks to React Router. Missing API endpoints, docs and files stay 404.
        string[] routes = ["/", "/login", "/dashboard", "/reports", "/settings",
            "/entries/{*path:nonfile}", "/projects/{*path:nonfile}"];
        foreach (var route in routes)
            app.MapFallbackToFile(route, "index.html", ClientFiles).AllowAnonymous();
    }
}
