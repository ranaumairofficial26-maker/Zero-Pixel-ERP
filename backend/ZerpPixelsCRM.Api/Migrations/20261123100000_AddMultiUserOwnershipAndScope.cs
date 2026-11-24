using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZerpPixelsCRM.Api.Data;

#nullable disable

namespace ZerpPixelsCRM.Api.Migrations
{
    [DbContext(typeof(AppDbContext))]
    [Migration("20261123100000_AddMultiUserOwnershipAndScope")]
    public partial class AddMultiUserOwnershipAndScope : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
ALTER TABLE admin_users
ADD COLUMN IF NOT EXISTS record_scope character varying(20) NOT NULL DEFAULT 'Own';

UPDATE admin_users
SET record_scope = 'All'
WHERE LOWER(role) = 'admin';

ALTER TABLE invoices
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_invoices_created_by_user_id"" ON invoices (created_by_user_id);
CREATE INDEX IF NOT EXISTS ""IX_invoices_assigned_to_user_id"" ON invoices (assigned_to_user_id);

ALTER TABLE quotations
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_quotations_created_by_user_id"" ON quotations (created_by_user_id);
CREATE INDEX IF NOT EXISTS ""IX_quotations_assigned_to_user_id"" ON quotations (assigned_to_user_id);

ALTER TABLE printing_orders
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_printing_orders_created_by_user_id"" ON printing_orders (created_by_user_id);
CREATE INDEX IF NOT EXISTS ""IX_printing_orders_assigned_to_user_id"" ON printing_orders (assigned_to_user_id);

ALTER TABLE production_jobs
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_production_jobs_created_by_user_id"" ON production_jobs (created_by_user_id);
CREATE INDEX IF NOT EXISTS ""IX_production_jobs_assigned_to_user_id"" ON production_jobs (assigned_to_user_id);

ALTER TABLE production_job_sheets
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_production_job_sheets_created_by_user_id"" ON production_job_sheets (created_by_user_id);
CREATE INDEX IF NOT EXISTS ""IX_production_job_sheets_assigned_to_user_id"" ON production_job_sheets (assigned_to_user_id);

ALTER TABLE supplier_quotes
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_supplier_quotes_created_by_user_id"" ON supplier_quotes (created_by_user_id);
CREATE INDEX IF NOT EXISTS ""IX_supplier_quotes_assigned_to_user_id"" ON supplier_quotes (assigned_to_user_id);

ALTER TABLE purchase_orders
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_purchase_orders_created_by_user_id"" ON purchase_orders (created_by_user_id);
CREATE INDEX IF NOT EXISTS ""IX_purchase_orders_assigned_to_user_id"" ON purchase_orders (assigned_to_user_id);

ALTER TABLE supplier_bills
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_supplier_bills_created_by_user_id"" ON supplier_bills (created_by_user_id);
CREATE INDEX IF NOT EXISTS ""IX_supplier_bills_assigned_to_user_id"" ON supplier_bills (assigned_to_user_id);

ALTER TABLE supplier_payments
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_supplier_payments_created_by_user_id"" ON supplier_payments (created_by_user_id);
CREATE INDEX IF NOT EXISTS ""IX_supplier_payments_assigned_to_user_id"" ON supplier_payments (assigned_to_user_id);

ALTER TABLE customer_receipts
ADD COLUMN IF NOT EXISTS created_by_user_id bigint NULL,
ADD COLUMN IF NOT EXISTS assigned_to_user_id bigint NULL;
CREATE INDEX IF NOT EXISTS ""IX_customer_receipts_created_by_user_id"" ON customer_receipts (created_by_user_id);
CREATE INDEX IF NOT EXISTS ""IX_customer_receipts_assigned_to_user_id"" ON customer_receipts (assigned_to_user_id);
");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
ALTER TABLE admin_users DROP COLUMN IF EXISTS record_scope;
ALTER TABLE invoices DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE quotations DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE printing_orders DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE production_jobs DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE production_job_sheets DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE supplier_quotes DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE purchase_orders DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE supplier_bills DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE supplier_payments DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
ALTER TABLE customer_receipts DROP COLUMN IF EXISTS created_by_user_id, DROP COLUMN IF EXISTS assigned_to_user_id;
");
        }
    }
}
