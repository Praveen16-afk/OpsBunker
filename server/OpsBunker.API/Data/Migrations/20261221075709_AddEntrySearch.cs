using System;
using Microsoft.EntityFrameworkCore.Migrations;
using NpgsqlTypes;

#nullable disable

namespace OpsBunker.API.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddEntrySearch : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "TagSearchText",
                table: "WorkEntries",
                type: "text",
                nullable: false,
                defaultValue: "");

            // Backfill existing links before PostgreSQL builds the stored search vector.
            migrationBuilder.Sql("""
                UPDATE "WorkEntries" AS e
                SET "TagSearchText" = names.labels
                FROM (
                    SELECT l."UserId", l."WorkEntryId", string_agg(t."Name", ' ' ORDER BY t."NormalizedName") AS labels
                    FROM "WorkEntryTags" AS l
                    JOIN "Tags" AS t ON t."UserId" = l."UserId" AND t."Id" = l."TagId"
                    GROUP BY l."UserId", l."WorkEntryId"
                ) AS names
                WHERE e."UserId" = names."UserId" AND e."Id" = names."WorkEntryId";
                """);

            migrationBuilder.AddColumn<NpgsqlTsVector>(
                name: "SearchVector",
                table: "WorkEntries",
                type: "tsvector",
                nullable: false,
                computedColumnSql: "to_tsvector('simple'::regconfig, replace(replace(\n  \"Title\" || ' ' || \"Description\" || ' ' || coalesce(\"Outcome\",'') || ' ' ||\n  coalesce(\"Impact\",'') || ' ' || coalesce(\"Learnings\",'') || ' ' || \"TagSearchText\",\n  '++','plusplus'),'#','sharp'))",
                stored: true);

            migrationBuilder.CreateTable(
                name: "EvidenceReferences",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    WorkEntryId = table.Column<Guid>(type: "uuid", nullable: false),
                    Type = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    Label = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Url = table.Column<string>(type: "character varying(2048)", maxLength: 2048, nullable: true),
                    ExternalReference = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    Description = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvidenceReferences", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EvidenceReferences_WorkEntries_UserId_WorkEntryId",
                        columns: x => new { x.UserId, x.WorkEntryId },
                        principalTable: "WorkEntries",
                        principalColumns: new[] { "UserId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WorkEntries_SearchVector",
                table: "WorkEntries",
                column: "SearchVector")
                .Annotation("Npgsql:IndexMethod", "GIN");

            migrationBuilder.CreateIndex(
                name: "IX_WorkEntries_UserId_Category_WorkDate_Id",
                table: "WorkEntries",
                columns: new[] { "UserId", "Category", "WorkDate", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_WorkEntries_UserId_MinutesSpent_WorkDate_Id",
                table: "WorkEntries",
                columns: new[] { "UserId", "MinutesSpent", "WorkDate", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_EvidenceReferences_UserId_WorkEntryId",
                table: "EvidenceReferences",
                columns: new[] { "UserId", "WorkEntryId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "EvidenceReferences");

            migrationBuilder.DropIndex(
                name: "IX_WorkEntries_SearchVector",
                table: "WorkEntries");

            migrationBuilder.DropIndex(
                name: "IX_WorkEntries_UserId_Category_WorkDate_Id",
                table: "WorkEntries");

            migrationBuilder.DropIndex(
                name: "IX_WorkEntries_UserId_MinutesSpent_WorkDate_Id",
                table: "WorkEntries");

            migrationBuilder.DropColumn(
                name: "SearchVector",
                table: "WorkEntries");

            migrationBuilder.DropColumn(
                name: "TagSearchText",
                table: "WorkEntries");
        }
    }
}
