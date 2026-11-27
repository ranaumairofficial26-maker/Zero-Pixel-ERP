using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZerpPixelsCRM.Api.Data;

namespace ZerpPixelsCRM.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261127070000_SetCorePaperRates")]
public class SetCorePaperRates : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE printing_materials
            SET material_name = 'Offset Paper', updated_at = CURRENT_TIMESTAMP
            WHERE material_name = 'OFFSET PAPER'
              AND NOT EXISTS (SELECT 1 FROM printing_materials WHERE material_name = 'Offset Paper');

            UPDATE printing_materials
            SET material_name = 'Art Paper', updated_at = CURRENT_TIMESTAMP
            WHERE material_name = 'ART/MATT PAPER'
              AND NOT EXISTS (SELECT 1 FROM printing_materials WHERE material_name = 'Art Paper');

            INSERT INTO printing_materials
                (material_name, default_rate_per_kg, default_sheets_per_rim,
                 default_conversion_factor, pricing_method, is_active, created_at, updated_at)
            SELECT 'Matt Paper', 410, 500, 3100, 'RatePerKg', TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
            WHERE NOT EXISTS (SELECT 1 FROM printing_materials WHERE material_name = 'Matt Paper');

            UPDATE printing_materials
            SET default_rate_per_kg = 410, pricing_method = 'RatePerKg', updated_at = CURRENT_TIMESTAMP
            WHERE material_name IN ('Art Paper', 'Matt Paper', 'Offset Paper');
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE printing_materials
            SET default_rate_per_kg = CASE
                    WHEN material_name = 'Offset Paper' THEN 680
                    ELSE NULL
                END,
                updated_at = CURRENT_TIMESTAMP
            WHERE material_name IN ('Art Paper', 'Matt Paper', 'Offset Paper');
            """);
    }
}
