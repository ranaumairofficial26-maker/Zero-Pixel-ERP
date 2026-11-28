using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZerpPixelsCRM.Api.Data;

namespace ZerpPixelsCRM.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261126153000_FixStickerLocalSpacing")]
public class FixStickerLocalSpacing : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE printing_materials
            SET material_name = 'Sticker Local / SF', updated_at = CURRENT_TIMESTAMP
            WHERE material_name = 'Sticker Local/ SF';
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE printing_materials
            SET material_name = 'Sticker Local/ SF', updated_at = CURRENT_TIMESTAMP
            WHERE material_name = 'Sticker Local / SF';
            """);
    }
}
