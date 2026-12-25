using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using OpsBunker.API.Data;

namespace OpsBunker.API.Features.Auth;

public sealed class OwnerCommand(UserManager<ApplicationUser> users, OpsBunkerDbContext db,
    IHostEnvironment environment, IConfiguration configuration)
{
    public async Task<int> RunAsync()
    {
        if (environment.IsDevelopment())
        {
            var target = new NpgsqlConnectionStringBuilder(db.Database.GetConnectionString());
            if (target.Host != "127.0.0.1") return Fail("Unexpected development host.");
            if (target.Port is not (55434 or 5434)) return Fail("Unexpected development port.");
            if (target.Database != "opsbunker_db") return Fail("Unexpected development database.");
            if (target.Username != "opsbunker_app") return Fail("Unexpected development role.");
            await db.Database.OpenConnectionAsync();
            var verified = await db.Database.SqlQuery<bool>($"""
                SELECT current_database()='opsbunker_db' AND current_user='opsbunker_app'
                    AND (SELECT NOT rolsuper FROM pg_roles WHERE rolname=current_user)
                    AND (inet_server_port()={ (target.Port == 55434 ? 55434 : 5432) })
                    AND ({target.Port}=5434 OR current_setting('cluster_name')='opsbunker_db') AS "Value"
                """).SingleAsync();
            if (!verified) return Fail("OpsBunker database verification failed.");
        }
        else
        {
            var target = new NpgsqlConnectionStringBuilder(db.Database.GetConnectionString());
            var expected = configuration["OwnerInit:ExpectedHost"];
            if (!environment.IsProduction() || string.IsNullOrEmpty(expected) ||
                !expected.EndsWith(".neon.tech", StringComparison.OrdinalIgnoreCase) ||
                expected.Contains("-pooler.", StringComparison.OrdinalIgnoreCase) ||
                !string.Equals(target.Host, expected, StringComparison.OrdinalIgnoreCase) ||
                target.Database != "opsbunker_prod" || target.Username != "opsbunker_app" ||
                target.Port != 5432 || target.SslMode != SslMode.VerifyFull)
                return Fail("Verify the direct OpsBunker production host, role and database before initialization.");

            var verified = await db.Database.SqlQuery<bool>($"""
                SELECT current_database()='opsbunker_prod' AND current_user='opsbunker_app'
                    AND session_user=current_user AND current_schema()='public'
                    AND (SELECT NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
                         FROM pg_roles WHERE rolname=current_user)
                    AND to_regclass('public."DataProtectionKeys"') IS NOT NULL
                    AND EXISTS (SELECT FROM pg_constraint WHERE conrelid=to_regclass('public."AspNetUsers"')
                                AND conname='CK_OwnerSlot' AND convalidated) AS "Value"
                """).SingleAsync();
            if (!verified) return Fail("OpsBunker production database verification failed.");
        }
        if (await users.Users.AnyAsync())
            return Fail("An owner already exists.");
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
