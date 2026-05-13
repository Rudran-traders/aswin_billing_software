-- Migration: Add bill_date column to invoices and stock_ledger tables
-- Run this in Supabase SQL Editor

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS bill_date TEXT;

ALTER TABLE stock_ledger
  ADD COLUMN IF NOT EXISTS bill_date TEXT;
