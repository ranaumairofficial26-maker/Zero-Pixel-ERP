using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZerpPixelsCRM.Api.Data;

namespace ZerpPixelsCRM.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261126150000_ReplacePrintingMaterials")]
public class ReplacePrintingMaterials : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE printing_cost_estimates SET material_id = NULL WHERE material_id IS NOT NULL;
            DELETE FROM printing_materials;

            INSERT INTO printing_materials
                (material_name, default_length, default_width, default_gsm, default_rate_per_kg,
                 default_sheets_per_rim, default_conversion_factor, pricing_method, packet_price,
                 sheets_per_packet, is_active, created_at, updated_at)
            VALUES
                ('Art Card', 25, 36, 300, NULL, 500, 3100, 'PacketPrice', 8100, 100, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Bleach Board', NULL, NULL, NULL, NULL, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Art Paper', NULL, NULL, NULL, NULL, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Matt Paper', NULL, NULL, NULL, NULL, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Offset Paper', 23, 36, 100, 680, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Flying Paper', NULL, NULL, NULL, NULL, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Carbonless China', NULL, NULL, NULL, NULL, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Carbonless Indonesia', NULL, NULL, NULL, NULL, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Sticker China', NULL, NULL, NULL, NULL, 500, 3100, 'DirectSheetPrice', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Sticker Lyntec', NULL, NULL, NULL, NULL, 500, 3100, 'DirectSheetPrice', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Sticker Local/ SF', NULL, NULL, NULL, NULL, 500, 3100, 'DirectSheetPrice', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE printing_cost_estimates SET material_id = NULL WHERE material_id IS NOT NULL;
            DELETE FROM printing_materials;

            INSERT INTO printing_materials
                (material_name, default_length, default_width, default_gsm, default_rate_per_kg,
                 default_sheets_per_rim, default_conversion_factor, pricing_method, packet_price,
                 sheets_per_packet, is_active, created_at, updated_at)
            VALUES
                ('ART CARD', 25, 36, 300, NULL, 500, 3100, 'PacketPrice', 8100, 100, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('OFFSET PAPER', 23, 36, 100, 680, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('ART/MATT PAPER', NULL, NULL, NULL, NULL, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Carbonless Paper', NULL, NULL, NULL, NULL, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('FLYING PAPER', NULL, NULL, NULL, NULL, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Bleach Card', NULL, NULL, NULL, NULL, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Box Board', NULL, NULL, NULL, NULL, 500, 3100, 'RatePerKg', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                ('Sticker', NULL, NULL, NULL, NULL, 500, 3100, 'DirectSheetPrice', NULL, NULL, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
            """);
    }
}
