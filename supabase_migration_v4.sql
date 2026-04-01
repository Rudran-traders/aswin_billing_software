-- BuildStock Database Schema V4: Product Dimensions + Customer Delivery Address
-- Run this in Supabase SQL Editor after deploying the updated code.

-- 1. Add delivery_address column to partners table (for customer address storage)
ALTER TABLE partners ADD COLUMN IF NOT EXISTS delivery_address TEXT;

-- 2. Add dimensions column to products table (for steel specs like "8mm", "10mm x 12m")
ALTER TABLE products ADD COLUMN IF NOT EXISTS dimensions TEXT;
