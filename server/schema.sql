-- USERS TABLE (Handles Admin, Fahrer, and CoDriver roles)
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) CHECK (role IN ('admin', 'fahrer', 'coDriver', 'co_driver', 'beifahrer', 'codriver')) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- DRIVER SHIFTS TABLE (Includes bemerkung & auto-calculated drove_km)
CREATE TABLE IF NOT EXISTS driver_shifts (
    id SERIAL PRIMARY KEY,
    driver_id INT REFERENCES users(id) NOT NULL,
    date DATE NOT NULL,
    shift_start TIME NOT NULL,
    shift_end TIME NOT NULL,
    tour VARCHAR(100) NOT NULL,
    kfz VARCHAR(50) NOT NULL,
    abfahrt_km INT NOT NULL,
    ankunft_km INT NOT NULL,
    drove_km INT GENERATED ALWAYS AS (ankunft_km - abfahrt_km) STORED,
    tanken_km INT NOT NULL,
    liters DECIMAL(6,2) NOT NULL,
    bemerkung TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- CO-DRIVER SHIFTS TABLE (Includes bemerkung)
CREATE TABLE IF NOT EXISTS codriver_shifts (
    id SERIAL PRIMARY KEY,
    codriver_id INT REFERENCES users(id) NOT NULL,
    date DATE NOT NULL,
    shift_start TIME NOT NULL,
    shift_end TIME NOT NULL,
    tour VARCHAR(100) NOT NULL,
    kfz VARCHAR(50) NOT NULL,
    bemerkung TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Fuel Logs Table (Benzin/Diesel)
CREATE TABLE IF NOT EXISTS fuel_logs (
    id SERIAL PRIMARY KEY,
    shift_id INT REFERENCES driver_shifts(id),
    driver_id INT REFERENCES users(id),
    liters DECIMAL(6, 2) NOT NULL,
    total_cost DECIMAL(8, 2) NOT NULL,
    receipt_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);