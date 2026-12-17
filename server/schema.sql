-- 1. USERS TABLE
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'employee' NOT NULL CHECK (role IN ('admin', 'employee')),
    annual_allowance INT DEFAULT 30,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. SHIFTS TABLE (Strictly Working Shifts)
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
    inspection_data JSONB,
    bemerkung TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. VACATIONS TABLE (Normalized Range Tracking)
CREATE TABLE IF NOT EXISTS vacations (
    id SERIAL PRIMARY KEY,
    employee_id INT REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    date DATE NOT NULL,
    start_date DATE,
    end_date DATE,
    approval_status VARCHAR(50) DEFAULT 'pending',
    bemerkung TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. SICK LEAVES TABLE (Normalized Range Tracking)
CREATE TABLE IF NOT EXISTS sick_leaves (
    id SERIAL PRIMARY KEY,
    employee_id INT REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    date DATE NOT NULL,
    start_date DATE,
    end_date DATE,
    approval_status VARCHAR(50) DEFAULT 'approved',
    bemerkung TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. FUEL LOGS TABLE (Normalized Refueling Records)
CREATE TABLE IF NOT EXISTS fuel_logs (
    id SERIAL PRIMARY KEY,
    shift_id INT REFERENCES shifts(id) ON DELETE CASCADE,
    employee_id INT REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    kfz VARCHAR(50) NOT NULL,
    date DATE NOT NULL,
    tanken_km INT DEFAULT 0,
    liters DECIMAL(6,2) DEFAULT 0.00,
    cost DECIMAL(8,2) DEFAULT 0.00,
    price_per_liter NUMERIC(10, 3) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. VEHICLE INSPECTIONS TABLE (Normalized Pre-Shift Checklist & Damage)
CREATE TABLE IF NOT EXISTS vehicle_inspections (
    id SERIAL PRIMARY KEY,
    shift_id INT REFERENCES shifts(id) ON DELETE CASCADE,
    employee_id INT REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    kfz VARCHAR(50) NOT NULL,
    date DATE NOT NULL,
    tires_ok BOOLEAN DEFAULT TRUE,
    lights_ok BOOLEAN DEFAULT TRUE,
    fluids_ok BOOLEAN DEFAULT TRUE,
    cleanliness_ok BOOLEAN DEFAULT TRUE,
    has_damage BOOLEAN DEFAULT FALSE,
    damage_notes TEXT,
    damage_photo_url TEXT,
    status VARCHAR(32) DEFAULT 'open',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 7. EMPLOYEE NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS employee_notifications (
    id SERIAL PRIMARY KEY,
    employee_id INT REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    category VARCHAR(40) DEFAULT 'info',
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);