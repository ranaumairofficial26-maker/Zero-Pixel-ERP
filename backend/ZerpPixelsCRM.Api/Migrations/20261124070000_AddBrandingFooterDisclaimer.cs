using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZerpPixelsCRM.Api.Data;

#nullable disable

namespace ZerpPixelsCRM.Api.Migrations
{
    [DbContext(typeof(AppDbContext))]
    [Migration("20261124070000_AddBrandingFooterDisclaimer")]
    public partial class AddBrandingFooterDisclaimer : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
ALTER TABLE company_branding_profiles
ADD COLUMN IF NOT EXISTS footer_disclaimer character varying(500) NULL,
ADD COLUMN IF NOT EXISTS show_footer_disclaimer boolean NOT NULL DEFAULT TRUE;
");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
ALTER TABLE company_branding_profiles
DROP COLUMN IF EXISTS footer_disclaimer,
DROP COLUMN IF EXISTS show_footer_disclaimer;
");
        }
    }
}
