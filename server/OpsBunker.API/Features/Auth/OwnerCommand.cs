using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using OpsBunker.API.Data;

namespace OpsBunker.API.Features.Auth;

public sealed class OwnerCommand(UserManager<ApplicationUser> users, OpsBunkerDbContext db,
    IHostEnvironment environment, IConfiguration configuration)
{
    private static bool DirectHost(string? host) => host is not null &&
        Uri.CheckHostName(host) == UriHostNameType.Dns &&
        host.EndsWith(".neon.tech", StringComparison.OrdinalIgnoreCase) &&
        !host.Contains("-pooler.", StringComparison.OrdinalIgnoreCase);

    internal static bool PromptForProduction(WebApplicationBuilder builder)
    {
        if (!builder.Environment.IsProduction() || Console.IsInputRedirected || Console.IsOutputRedirected)
        {
            Console.Error.WriteLine("Owner [configuration] --prompt requires Production and an interactive terminal.");
            return false;
        }

        Console.WriteLine("Verify the OpsBunker Neon branch and direct endpoint. All inputs are hidden.");
        var host = ReadHidden("Direct hostname only", 253).Trim();
        var expected = builder.Configuration["OwnerInit:ExpectedHost"] ??
            ReadHidden("Confirm direct hostname from Neon", 253).Trim();
        if (!DirectHost(host) || !string.Equals(host, expected, StringComparison.OrdinalIgnoreCase))
        {
            Console.Error.WriteLine("Owner [configuration] Expected a matching direct Neon hostname without port or URI.");
            return false;
        }
        var password = ReadHidden("opsbunker_app database password", 1024);
        if (password.Length == 0)
        {
            Console.Error.WriteLine("Owner [configuration] Database password required.");
            return false;
        }
        var connection = new NpgsqlConnectionStringBuilder
        {
            Host = host, Port = 5432, Database = "opsbunker_prod", Username = "opsbunker_app",
            Password = password, SslMode = SslMode.VerifyFull, Timeout = 30
        };
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["OwnerInit:ExpectedHost"] = expected,
            ["ConnectionStrings:OpsBunker"] = connection.ConnectionString
        });
        return true;
    }

    public async Task<int> RunAsync(bool checkOnly = false)
    {
        var stage = "configuration";
        try
        {
            var target = new NpgsqlConnectionStringBuilder(db.Database.GetConnectionString());
            if (ValidateTarget(target) is { } error) return Fail($"Owner [{stage}] {error}");

            stage = "connection";
            await OpenAsync(() => db.Database.OpenConnectionAsync(), Console.Error);
            stage = "target";
            if (await VerifyTargetAsync(target) is { } failure) return Fail($"Owner [{stage}] {failure}");

            stage = "owner lookup";
            var exists = await users.Users.AnyAsync();
            if (checkOnly)
            {
                Console.WriteLine(exists ? "Owner [check] Verified. An owner already exists."
                    : "Owner [check] Verified. No owner exists. Ready for owner init.");
                return 0;
            }
            if (exists) return Fail("An owner already exists.");
            stage = "owner creation";
            return await InitializeAsync();
        }
        catch (Exception error)
        {
            return Fail($"Owner [{stage}] {OwnerFailure.Describe(error).Message}");
        }
    }

    // Retry only before target verification. Never replay an Identity write.
    internal static async Task OpenAsync(Func<Task> open, TextWriter output)
    {
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                await open();
                return;
            }
            catch (Exception error) when (attempt < 3 && OwnerFailure.Describe(error).RetryOpen)
            {
                output.WriteLine($"Owner [connection] {OwnerFailure.Describe(error).Message} Retrying ({attempt + 1}/3).");
                await Task.Delay(TimeSpan.FromSeconds(attempt * 2));
            }
        }
    }

    private string? ValidateTarget(NpgsqlConnectionStringBuilder target)
    {
        if (environment.IsDevelopment())
        {
            if (target.Host != "127.0.0.1") return "Unexpected development host.";
            if (target.Port is not (55434 or 5434)) return "Unexpected development port.";
            if (target.Database != "opsbunker_db") return "Unexpected development database.";
            if (target.Username != "opsbunker_app") return "Unexpected development role.";
            return null;
        }
        var expected = configuration["OwnerInit:ExpectedHost"];
        if (!environment.IsProduction() || !DirectHost(expected) ||
            !string.Equals(target.Host, expected, StringComparison.OrdinalIgnoreCase))
            return "Verify Production and OwnerInit__ExpectedHost against the direct Neon hostname.";
        if (target.Database != "opsbunker_prod" || target.Username != "opsbunker_app" ||
            target.Port != 5432 || target.SslMode != SslMode.VerifyFull)
            return "Expected opsbunker_prod, opsbunker_app, port 5432 and VerifyFull.";
        return null;
    }

    private async Task<string?> VerifyTargetAsync(NpgsqlConnectionStringBuilder target)
    {
        if (environment.IsDevelopment())
        {
            var verified = await db.Database.SqlQuery<bool>($"""
                SELECT current_database()='opsbunker_db' AND current_user='opsbunker_app'
                    AND (SELECT NOT rolsuper FROM pg_roles WHERE rolname=current_user)
                    AND (inet_server_port()={ (target.Port == 55434 ? 55434 : 5432) })
                    AND ({target.Port}=5434 OR current_setting('cluster_name')='opsbunker_db') AS "Value"
                """).SingleAsync();
            return verified ? null : "OpsBunker development database verification failed.";
        }
        var production = await db.Database.SqlQuery<bool>($"""
            SELECT current_database()='opsbunker_prod' AND current_user='opsbunker_app'
                AND session_user=current_user AND current_schema() IS NOT DISTINCT FROM 'public'
                AND EXISTS (SELECT FROM pg_roles WHERE rolname=current_user
                            AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole) AS "Value"
            """).SingleAsync();
        if (!production) return "Unexpected database, schema, session identity or elevated role.";
        return await CheckSchemaAsync(db);
    }

    internal static async Task<string?> CheckSchemaAsync(OpsBunkerDbContext db)
    {
        var result = await db.Database.SqlQuery<int>($"""
            SELECT CASE
                WHEN current_setting('transaction_read_only')='on' THEN 1
                WHEN to_regclass('public."DataProtectionKeys"') IS NULL
                  OR to_regclass('public."UserSettings"') IS NULL
                  OR NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid=to_regclass('public."AspNetUsers"')
                                 AND conname='CK_OwnerSlot' AND convalidated) THEN 2
                WHEN NOT has_table_privilege('public."AspNetUsers"', 'SELECT')
                  OR NOT has_table_privilege('public."AspNetUsers"', 'INSERT')
                  OR NOT has_table_privilege('public."UserSettings"', 'SELECT')
                  OR NOT has_table_privilege('public."UserSettings"', 'INSERT') THEN 3
                ELSE 0 END AS "Value"
            """).SingleAsync();
        return result switch
        {
            0 => null,
            1 => "Read-only database. Verify the primary endpoint.",
            2 => "Missing owner constraint or required tables. Verify the OpsBunker migrations.",
            _ => "Check SELECT and INSERT grants on AspNetUsers and UserSettings."
        };
    }

    private async Task<int> InitializeAsync()
    {
        if (Console.IsInputRedirected || Console.IsOutputRedirected)
            return Fail("Use an interactive terminal.");
        Console.WriteLine("Enter owner credentials. Input is hidden.");
        var email = ReadHidden("Email", 254).Trim();
        var minimum = users.Options.Password.RequiredLength;
        var password = ReadHidden($"Password ({minimum}–128 characters)", 128);
        if (password.Length < minimum)
            return Fail($"Password must contain at least {minimum} characters.");
        if (password != ReadHidden("Confirm password", 128))
            return Fail("Passwords do not match.");

        if (!await CreateAsync(email, password))
            return Fail("Owner not created. Check the email and passphrase, or whether an owner already exists.");
        Console.WriteLine("Owner created.");
        return 0;
    }

    public async Task<bool> CreateAsync(string email, string password)
    {
        if (email.Length > 254 || password.Length > 128 || string.IsNullOrWhiteSpace(password)
            || await db.Users.AnyAsync())
            return false;

        var owner = new ApplicationUser { Id = Guid.NewGuid(), Email = email, UserName = email, Settings = new() };
        try
        {
            return (await users.CreateAsync(owner, password)).Succeeded;
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException
            { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Concurrent initializers can both pass AnyAsync. PostgreSQL decides the winner.
            return false;
        }
    }

    private static string ReadHidden(string label, int maxLength)
    {
        Console.Write($"{label}: ");
        var input = new StringBuilder();
        while (true)
        {
            var key = Console.ReadKey(intercept: true);
            if (key.Key == ConsoleKey.Enter)
            {
                Console.WriteLine();
                return input.ToString();
            }
            if (key.Key == ConsoleKey.Escape) throw new OperationCanceledException();
            if (key.Key == ConsoleKey.Backspace && input.Length > 0) input.Length--;
            if (char.IsControl(key.KeyChar)) continue;
            if (input.Length == maxLength) throw new ArgumentException();
            input.Append(key.KeyChar);
        }
    }

    private static int Fail(string message)
    {
        Console.Error.WriteLine(message);
        return 1;
    }
}
