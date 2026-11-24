using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZerpPixelsCRM.Api.Data;

#nullable disable

namespace ZerpPixelsCRM.Api.Migrations
{
    [DbContext(typeof(AppDbContext))]
    [Migration("20261123090000_AddAdminUserModulesAndActive")]
    public partial class AddAdminUserModulesAndActive : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
ALTER TABLE admin_users
ADD COLUMN IF NOT EXISTS allowed_modules text NULL;

ALTER TABLE admin_users
ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT TRUE;
");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
ALTER TABLE admin_users
DROP COLUMN IF EXISTS allowed_modules;

ALTER TABLE admin_users
DROP COLUMN IF EXISTS is_active;
");
        }
    }
}
