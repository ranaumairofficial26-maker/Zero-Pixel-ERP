using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZerpPixelsCRM.Api.Data;

#nullable disable

namespace ZerpPixelsCRM.Api.Migrations
{
    [DbContext(typeof(AppDbContext))]
    [Migration("20261121080000_AddAccountingCoreTables")]
    public partial class AddAccountingCoreTables : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS chart_of_accounts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code varchar(20) NOT NULL,
    name varchar(150) NOT NULL,
    category varchar(30) NOT NULL,
    normal_balance varchar(10) NOT NULL DEFAULT 'Debit',
    is_contra boolean NOT NULL DEFAULT FALSE,
    is_control boolean NOT NULL DEFAULT FALSE,
    description varchar(500) NULL,
    is_active boolean NOT NULL DEFAULT TRUE,
    display_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT NOW(),
    updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ix_chart_of_accounts_code ON chart_of_accounts (code);

CREATE TABLE IF NOT EXISTS journal_entries (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    journal_reference varchar(50) NOT NULL,
    posting_date timestamptz NOT NULL DEFAULT NOW(),
    transaction_date timestamptz NOT NULL DEFAULT NOW(),
    description varchar(1000) NOT NULL DEFAULT '',
    status varchar(20) NOT NULL DEFAULT 'Posted',
    source_module varchar(50) NOT NULL DEFAULT 'Manual',
    source_entity_type varchar(60) NULL,
    source_entity_id bigint NULL,
    source_document_reference varchar(120) NULL,
    posting_event_type varchar(60) NULL,
    posting_key varchar(160) NULL,
    reversed_entry_id bigint NULL REFERENCES journal_entries(id) ON DELETE RESTRICT,
    reversal_reason varchar(500) NULL,
    total_debit numeric(18,2) NOT NULL DEFAULT 0,
    total_credit numeric(18,2) NOT NULL DEFAULT 0,
    created_by varchar(150) NULL,
    created_at timestamptz NOT NULL DEFAULT NOW(),
    posted_by varchar(150) NULL,
    posted_at timestamptz NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ix_journal_entries_reference ON journal_entries (journal_reference);
CREATE UNIQUE INDEX IF NOT EXISTS ix_journal_entries_posting_key ON journal_entries (posting_key) WHERE posting_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_journal_entries_posting_date ON journal_entries (posting_date);
CREATE INDEX IF NOT EXISTS ix_journal_entries_source ON journal_entries (source_entity_type, source_entity_id);

CREATE TABLE IF NOT EXISTS journal_lines (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    journal_entry_id bigint NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    account_id bigint NOT NULL REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
    description varchar(500) NULL,
    debit numeric(18,2) NOT NULL DEFAULT 0,
    credit numeric(18,2) NOT NULL DEFAULT 0,
    line_order integer NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS ix_journal_lines_entry_id ON journal_lines (journal_entry_id);
CREATE INDEX IF NOT EXISTS ix_journal_lines_account_id ON journal_lines (account_id);
");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
DROP TABLE IF EXISTS journal_lines;
DROP TABLE IF EXISTS journal_entries;
DROP TABLE IF EXISTS chart_of_accounts;
");
        }
    }
}
