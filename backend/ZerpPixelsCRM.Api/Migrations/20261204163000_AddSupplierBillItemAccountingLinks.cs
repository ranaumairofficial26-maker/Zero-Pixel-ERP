using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZerpPixelsCRM.Api.Data;

#nullable disable

namespace ZerpPixelsCRM.Api.Migrations
{
    [DbContext(typeof(AppDbContext))]
    [Migration("20261204163000_AddSupplierBillItemAccountingLinks")]
    public partial class AddSupplierBillItemAccountingLinks : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<long>(
                name: "account_id",
                table: "supplier_bill_items",
                type: "bigint",
                nullable: true);

            migrationBuilder.AddColumn<long>(
                name: "production_job_sheet_id",
                table: "supplier_bill_items",
                type: "bigint",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_supplier_bill_items_account_id",
                table: "supplier_bill_items",
                column: "account_id");

            migrationBuilder.CreateIndex(
                name: "IX_supplier_bill_items_production_job_sheet_id",
                table: "supplier_bill_items",
                column: "production_job_sheet_id");

            migrationBuilder.AddForeignKey(
                name: "FK_supplier_bill_items_chart_of_accounts_account_id",
                table: "supplier_bill_items",
                column: "account_id",
                principalTable: "chart_of_accounts",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_supplier_bill_items_production_job_sheets_production_job_sheet_id",
                table: "supplier_bill_items",
                column: "production_job_sheet_id",
                principalTable: "production_job_sheets",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_supplier_bill_items_chart_of_accounts_account_id",
                table: "supplier_bill_items");

            migrationBuilder.DropForeignKey(
                name: "FK_supplier_bill_items_production_job_sheets_production_job_sheet_id",
                table: "supplier_bill_items");

            migrationBuilder.DropIndex(
                name: "IX_supplier_bill_items_account_id",
                table: "supplier_bill_items");

            migrationBuilder.DropIndex(
                name: "IX_supplier_bill_items_production_job_sheet_id",
                table: "supplier_bill_items");

            migrationBuilder.DropColumn(name: "account_id", table: "supplier_bill_items");
            migrationBuilder.DropColumn(name: "production_job_sheet_id", table: "supplier_bill_items");
        }
    }
}
