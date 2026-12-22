using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace OpsBunker.API.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddUserSettings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "UserSettings",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Theme = table.Column<string>(type: "character varying(6)", maxLength: 6, nullable: false),
                    TimeZone = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    WorkingDays = table.Column<int[]>(type: "integer[]", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserSettings", x => x.UserId);
                    table.CheckConstraint("CK_Settings_Days", "cardinality(\"WorkingDays\") BETWEEN 1 AND 7 AND \"WorkingDays\" <@ ARRAY[1,2,3,4,5,6,7]");
                    table.CheckConstraint("CK_Settings_Theme", "\"Theme\" IN ('dark','light','system')");
                    table.ForeignKey(
                        name: "FK_UserSettings_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });
            migrationBuilder.Sql("""
                INSERT INTO "UserSettings" ("UserId", "Theme", "TimeZone", "WorkingDays", "CreatedAt", "UpdatedAt")
                SELECT "Id", 'dark', "TimeZone", ARRAY[1,2,3,4,5], CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                FROM "AspNetUsers";
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "UserSettings");
        }
    }
}
