using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZerpPixelsCRM.Api.Data;

#nullable disable

namespace ZerpPixelsCRM.Api.Migrations
{
    [DbContext(typeof(AppDbContext))]
    [Migration("20261123103000_AddFullEntityIsolation")]
    public partial class AddFullEntityIsolation : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
ALTER TABLE clients
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_clients_created_by_user_id"" ON clients (created_by_user_id);

ALTER TABLE suppliers
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_suppliers_created_by_user_id"" ON suppliers (created_by_user_id);

ALTER TABLE journal_entries
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_journal_entries_created_by_user_id"" ON journal_entries (created_by_user_id);

ALTER TABLE deleted_invoices
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;

ALTER TABLE deleted_receipts
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;

ALTER TABLE printing_cost_estimates
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_printing_cost_estimates_created_by_user_id"" ON printing_cost_estimates (created_by_user_id);
");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
ALTER TABLE clients DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE suppliers DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE journal_entries DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE deleted_invoices DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE deleted_receipts DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE printing_cost_estimates DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
");
        }
    }
}
