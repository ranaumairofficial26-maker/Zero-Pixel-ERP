using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZerpPixelsCRM.Api.Data;

#nullable disable

namespace ZerpPixelsCRM.Api.Migrations
{
    [DbContext(typeof(AppDbContext))]
    [Migration("20261121050000_AddProductionProcessRatesAndCostSnapshot")]
    public partial class AddProductionProcessRatesAndCostSnapshot : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS production_process_rates (
    rate_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    process varchar(60) NOT NULL,
    option_key varchar(80) NOT NULL,
    option_label varchar(120) NOT NULL,
    price numeric(18,2) NOT NULL DEFAULT 0,
    currency varchar(10) NOT NULL DEFAULT 'PKR',
    pricing_unit varchar(60) NOT NULL DEFAULT '',
    minimum_charge numeric(18,2) NOT NULL DEFAULT 0,
    effective_date timestamptz NOT NULL DEFAULT NOW(),
    rate_source varchar(120) NOT NULL DEFAULT 'Default ERP Estimate (Editable)',
    last_updated timestamptz NOT NULL DEFAULT NOW(),
    is_active boolean NOT NULL DEFAULT TRUE,
    display_order integer NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS ix_production_process_rates_process_option_key
    ON production_process_rates (process, option_key);

ALTER TABLE production_job_sheets
    ADD COLUMN IF NOT EXISTS cost_snapshot_json text NULL;
");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
ALTER TABLE production_job_sheets DROP COLUMN IF EXISTS cost_snapshot_json;
DROP TABLE IF EXISTS production_process_rates;
");
        }
    }
}
