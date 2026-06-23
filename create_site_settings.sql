-- Create site_settings table if it doesn't exist
CREATE TABLE IF NOT EXISTS site_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    support_email TEXT NOT NULL DEFAULT 'theluxuryaura.official@gmail.com',
    support_phone TEXT NOT NULL DEFAULT '+91 9566306011',
    address TEXT NOT NULL DEFAULT 'Hosur',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert initial record if not exists
INSERT INTO site_settings (support_email, support_phone, address)
SELECT 'theluxuryaura.official@gmail.com', '+91 9566306011', 'Hosur'
WHERE NOT EXISTS (SELECT 1 FROM site_settings);

-- Enable RLS
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;

-- Allow public read access
CREATE POLICY "Allow public read access" ON site_settings
    FOR SELECT USING (true);

-- Allow authenticated update access
CREATE POLICY "Allow authenticated update access" ON site_settings
    FOR UPDATE USING (auth.role() = 'authenticated');
