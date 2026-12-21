using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace OpsBunker.API.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddWorkEntriesAndTags : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Tags",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    NormalizedName = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Tags", x => x.Id);
                    table.UniqueConstraint("AK_Tags_UserId_Id", x => new { x.UserId, x.Id });
                    table.CheckConstraint("CK_Tags_Names", "btrim(\"Name\") <> '' AND btrim(\"NormalizedName\") <> ''");
                    table.ForeignKey(
                        name: "FK_Tags_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "WorkEntries",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProjectId = table.Column<Guid>(type: "uuid", nullable: false),
                    WorkDate = table.Column<DateOnly>(type: "date", nullable: false),
                    Title = table.Column<string>(type: "character varying(512)", maxLength: 512, nullable: false),
                    Description = table.Column<string>(type: "character varying(20000)", maxLength: 20000, nullable: false),
                    Category = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    MinutesSpent = table.Column<int>(type: "integer", nullable: false),
                    Outcome = table.Column<string>(type: "character varying(10000)", maxLength: 10000, nullable: true),
                    Impact = table.Column<string>(type: "character varying(10000)", maxLength: 10000, nullable: true),
                    Blockers = table.Column<string>(type: "character varying(10000)", maxLength: 10000, nullable: true),
                    Learnings = table.Column<string>(type: "character varying(10000)", maxLength: 10000, nullable: true),
                    NextSteps = table.Column<string>(type: "character varying(10000)", maxLength: 10000, nullable: true),
                    Sensitivity = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false, defaultValue: "Private"),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkEntries", x => x.Id);
                    table.UniqueConstraint("AK_WorkEntries_UserId_Id", x => new { x.UserId, x.Id });
                    table.CheckConstraint("CK_WorkEntries_Category", "\"Category\" IN ('Development','BugFix','Testing','CodeReview','Research','Documentation','Meeting','Training','Deployment','Other')");
                    table.CheckConstraint("CK_WorkEntries_Date", "\"WorkDate\" BETWEEN DATE '0001-01-02' AND DATE '9999-12-30'");
                    table.CheckConstraint("CK_WorkEntries_Minutes", "\"MinutesSpent\" BETWEEN 1 AND 1440");
                    table.CheckConstraint("CK_WorkEntries_Sensitivity", "\"Sensitivity\" IN ('Private','ShareableSanitized')");
                    table.CheckConstraint("CK_WorkEntries_Text", "btrim(\"Title\") <> '' AND btrim(\"Description\") <> ''");
                    table.ForeignKey(
                        name: "FK_WorkEntries_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_WorkEntries_Projects_UserId_ProjectId",
                        columns: x => new { x.UserId, x.ProjectId },
                        principalTable: "Projects",
                        principalColumns: new[] { "UserId", "Id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "WorkEntryTags",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    WorkEntryId = table.Column<Guid>(type: "uuid", nullable: false),
                    TagId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkEntryTags", x => new { x.UserId, x.WorkEntryId, x.TagId });
                    table.ForeignKey(
                        name: "FK_WorkEntryTags_Tags_UserId_TagId",
                        columns: x => new { x.UserId, x.TagId },
                        principalTable: "Tags",
                        principalColumns: new[] { "UserId", "Id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_WorkEntryTags_WorkEntries_UserId_WorkEntryId",
                        columns: x => new { x.UserId, x.WorkEntryId },
                        principalTable: "WorkEntries",
                        principalColumns: new[] { "UserId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Tags_UserId_NormalizedName",
                table: "Tags",
                columns: new[] { "UserId", "NormalizedName" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WorkEntries_UserId_ProjectId_WorkDate_Id",
                table: "WorkEntries",
                columns: new[] { "UserId", "ProjectId", "WorkDate", "Id" },
                descending: new[] { false, false, true, true });

            migrationBuilder.CreateIndex(
                name: "IX_WorkEntries_UserId_Sensitivity",
                table: "WorkEntries",
                columns: new[] { "UserId", "Sensitivity" });

            migrationBuilder.CreateIndex(
                name: "IX_WorkEntries_UserId_WorkDate_Id",
                table: "WorkEntries",
                columns: new[] { "UserId", "WorkDate", "Id" },
                descending: new[] { false, true, true });

            migrationBuilder.CreateIndex(
                name: "IX_WorkEntryTags_UserId_TagId_WorkEntryId",
                table: "WorkEntryTags",
                columns: new[] { "UserId", "TagId", "WorkEntryId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WorkEntryTags");

            migrationBuilder.DropTable(
                name: "Tags");

            migrationBuilder.DropTable(
                name: "WorkEntries");
        }
    }
}
