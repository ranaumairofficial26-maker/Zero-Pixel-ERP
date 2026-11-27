using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZerpPixelsCRM.Api.Data;

namespace ZerpPixelsCRM.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261127083000_UpdateMachineAndColorRates")]
public class UpdateMachineAndColorRates : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE printing_machine_rates
            SET machine_name = 'ROTA GTO 46', print_per_plate = 280, print_per_set = 1120,
                is_active = TRUE, updated_at = CURRENT_TIMESTAMP
            WHERE lower(machine_name) IN ('gto 46', 'rota gto 46');

            UPDATE printing_machine_rates
            SET machine_name = 'ROTA GTO 52', print_per_plate = 280, print_per_set = 1120,
                is_active = TRUE, updated_at = CURRENT_TIMESTAMP
            WHERE lower(machine_name) IN ('gto 52', 'rota gto 52');

            UPDATE printing_machine_rates
            SET print_per_plate = 550, print_per_set = 2200,
                is_active = TRUE, updated_at = CURRENT_TIMESTAMP
            WHERE lower(machine_name) = 'solna 125';

            UPDATE printing_machine_rates
            SET print_per_plate = 1000, print_per_set = 4000,
                is_active = TRUE, updated_at = CURRENT_TIMESTAMP
            WHERE lower(machine_name) = 'heidelberg';

            UPDATE printing_machine_rates
            SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP
            WHERE lower(machine_name) = 'solna';

            UPDATE production_process_rates
            SET price = CASE option_key
                    WHEN '1 Color' THEN 500
                    WHEN '2 Colors' THEN 1000
                    WHEN '3 Colors' THEN 1500
                    WHEN '4 Colors' THEN 2000
                    WHEN '5 Colors' THEN 2500
                    WHEN '6 Colors' THEN 3000
                    WHEN '7 Colors' THEN 3500
                    WHEN '8 Colors' THEN 4000
                    WHEN '9 Colors' THEN 4500
                    WHEN '10 Colors' THEN 5000
                    ELSE price
                END,
                last_updated = CURRENT_TIMESTAMP,
                rate_source = 'Admin Confirmed'
            WHERE process = 'PrintingColor'
              AND option_key IN ('1 Color', '2 Colors', '3 Colors', '4 Colors', '5 Colors',
                                 '6 Colors', '7 Colors', '8 Colors', '9 Colors', '10 Colors');
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE printing_machine_rates
            SET machine_name = 'GTO 46', print_per_plate = 350, print_per_set = 1400,
                updated_at = CURRENT_TIMESTAMP
            WHERE lower(machine_name) = 'rota gto 46';

            UPDATE printing_machine_rates
            SET machine_name = 'GTO 52', print_per_plate = 375, print_per_set = 1600,
                updated_at = CURRENT_TIMESTAMP
            WHERE lower(machine_name) = 'rota gto 52';

            UPDATE production_process_rates
            SET price = CASE option_key
                    WHEN '1 Color' THEN 350
                    WHEN '2 Colors' THEN 700
                    WHEN '3 Colors' THEN 1050
                    WHEN '4 Colors' THEN 1400
                    WHEN '5 Colors' THEN 1750
                    WHEN '6 Colors' THEN 2100
                    WHEN '7 Colors' THEN 2450
                    WHEN '8 Colors' THEN 2800
                    WHEN '9 Colors' THEN 3150
                    WHEN '10 Colors' THEN 3500
                    ELSE price
                END,
                last_updated = CURRENT_TIMESTAMP
            WHERE process = 'PrintingColor';
            """);
    }
}
