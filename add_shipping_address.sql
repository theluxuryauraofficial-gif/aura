-- SQL script to add missing 'shipping_address' column to 'orders' table
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipping_address TEXT;
