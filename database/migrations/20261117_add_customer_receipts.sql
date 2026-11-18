-- Proposed Migration: Finance Department -> Sales -> Receipts
-- Target Database: PostgreSQL (ZeroPixelErpDb)
-- Review before applying to production. Does NOT modify or delete existing tables/records.

CREATE TABLE IF NOT EXISTS customer_receipts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    receipt_number VARCHAR(50) NOT NULL UNIQUE,
    customer_id BIGINT NOT NULL REFERENCES clients(client_id) ON DELETE RESTRICT,
    receipt_date TIMESTAMPTZ NOT NULL,
    payment_method VARCHAR(30) NOT NULL, -- 'Cash' | 'Bank Transfer'
    receiving_account_id BIGINT NULL,     -- Nullable until Chart of Accounts / Bank Master is implemented
    payment_reference VARCHAR(150) NULL,
    amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
    remarks VARCHAR(1000) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'Recorded', -- 'Recorded' | 'Reversed'
    accounting_integration_status VARCHAR(40) NOT NULL DEFAULT 'Pending',
    idempotency_key VARCHAR(100) NULL UNIQUE,
    created_by VARCHAR(150) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ix_customer_receipts_customer_id ON customer_receipts(customer_id);
CREATE INDEX IF NOT EXISTS ix_customer_receipts_receipt_date ON customer_receipts(receipt_date DESC);
CREATE INDEX IF NOT EXISTS ix_customer_receipts_status ON customer_receipts(status);

CREATE TABLE IF NOT EXISTS customer_receipt_allocations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    receipt_id BIGINT NOT NULL REFERENCES customer_receipts(id) ON DELETE RESTRICT,
    invoice_id BIGINT NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
    allocated_amount NUMERIC(18,2) NOT NULL CHECK (allocated_amount > 0),
    outstanding_before NUMERIC(18,2) NOT NULL,
    outstanding_after NUMERIC(18,2) NOT NULL,
    CONSTRAINT uq_customer_receipt_allocations_receipt_invoice UNIQUE (receipt_id, invoice_id)
);

CREATE INDEX IF NOT EXISTS ix_customer_receipt_allocations_invoice_id ON customer_receipt_allocations(invoice_id);

CREATE TABLE IF NOT EXISTS customer_receipt_reversals (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    original_receipt_id BIGINT NOT NULL UNIQUE REFERENCES customer_receipts(id) ON DELETE RESTRICT,
    reversal_reference VARCHAR(50) NOT NULL UNIQUE,
    reversal_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reversal_reason VARCHAR(500) NOT NULL,
    reversed_by VARCHAR(150) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
