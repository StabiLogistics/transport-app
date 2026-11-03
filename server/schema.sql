-- 1. USERS TABLE
-- Stores system access roles: 'admin' or 'employee'
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'employee' NOT NULL CHECK (role IN ('admin', 'employee')),
    annual_allowance INT DEFAULT 30,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. UNIFIED SHIFTS TABLE
-- Captures daily operational roles via role_played ('driver' or 'codriver')
CREATE TABLE IF NOT EXISTS shifts (
    id SERIAL PRIMARY KEY,
    employee_id INT REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    date DATE NOT NULL,
    role_played VARCHAR(50) NOT NULL, -- 'driver' or 'codriver'
    shift_type VARCHAR(50) DEFAULT 'regulär' NOT NULL,
    approval_status VARCHAR(20) DEFAULT 'approved' NOT NULL,
    shift_start TIME DEFAULT '00:00',
    shift_end TIME DEFAULT '00:00',
    total_hours DECIMAL(4,2) DEFAULT 0.00,
    tour VARCHAR(100) NOT NULL,
    kfz VARCHAR(50) NOT NULL,
    
    abfahrt_km INT DEFAULT 0,
    ankunft_km INT DEFAULT 0,
    drove_km INT GENERATED ALWAYS AS (ankunft_km - abfahrt_km) STORED,
    tanken_km INT DEFAULT 0,
    liters DECIMAL(6,2) DEFAULT 0.00,
    
    tires_ok BOOLEAN DEFAULT TRUE,
    lights_ok BOOLEAN DEFAULT TRUE,
    fluids_ok BOOLEAN DEFAULT TRUE,
    cleanliness_ok BOOLEAN DEFAULT TRUE,
    has_damage BOOLEAN DEFAULT FALSE,
    damage_notes TEXT,
    damage_photo_url TEXT,
    
    bemerkung TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);