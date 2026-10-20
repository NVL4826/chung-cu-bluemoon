-- Initial schema for apartment-manager (mirrors the JPA entities).
-- Kept for reference/manual provisioning; the application currently
-- creates tables via Hibernate ddl-auto (no Flyway dependency yet).

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    username VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    reset_code VARCHAR(255),
    created_at DATETIME(6),
    updated_at DATETIME(6),
    last_login_at DATETIME(6)
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id VARCHAR(255) NOT NULL,
    role VARCHAR(255),
    CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS households (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    household_code VARCHAR(255) NOT NULL UNIQUE,
    apartment_number VARCHAR(255) NOT NULL,
    area_m2 DOUBLE NOT NULL,
    address VARCHAR(255) NOT NULL,
    owner_name VARCHAR(255) NOT NULL,
    phone_number VARCHAR(255) NOT NULL,
    registration_date DATETIME(6) NOT NULL,
    created_by VARCHAR(255),
    created_at DATETIME(6)
);

CREATE TABLE IF NOT EXISTS residents (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    household_id INT NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    date_of_birth DATE NOT NULL,
    gender VARCHAR(255) NOT NULL,
    id_card_number VARCHAR(255) NOT NULL UNIQUE,
    relationship_with_owner VARCHAR(255) NOT NULL,
    is_owner BIT NOT NULL,
    created_by VARCHAR(255),
    created_at DATETIME(6),
    CONSTRAINT fk_residents_household FOREIGN KEY (household_id) REFERENCES households (id)
);

CREATE TABLE IF NOT EXISTS population_changes (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    resident_id INT NOT NULL,
    household_id INT NOT NULL,
    change_type VARCHAR(255) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE,
    reason VARCHAR(255),
    destination_address VARCHAR(255),
    source_address VARCHAR(255),
    is_approved BIT NOT NULL,
    created_by VARCHAR(255),
    created_at DATETIME(6),
    CONSTRAINT fk_pop_changes_resident FOREIGN KEY (resident_id) REFERENCES residents (id),
    CONSTRAINT fk_pop_changes_household FOREIGN KEY (household_id) REFERENCES households (id)
);

CREATE TABLE IF NOT EXISTS fee_types (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE,
    description VARCHAR(255) NOT NULL,
    price_per_m2 DOUBLE NOT NULL,
    is_per_m2 BIT NOT NULL,
    is_required BIT NOT NULL,
    created_by VARCHAR(255),
    created_at DATETIME(6)
);

CREATE TABLE IF NOT EXISTS fee_collections (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    household_id INT NOT NULL,
    fee_type_id INT NOT NULL,
    month_year VARCHAR(7) NOT NULL,
    amount DOUBLE NOT NULL,
    is_paid BIT NOT NULL,
    paid_date DATE,
    paid_by VARCHAR(255),
    collected_by VARCHAR(255),
    created_by VARCHAR(255) NOT NULL,
    created_at DATETIME(6),
    CONSTRAINT uk_fee_collections_household_type_month UNIQUE (household_id, fee_type_id, month_year),
    CONSTRAINT fk_fee_collections_household FOREIGN KEY (household_id) REFERENCES households (id),
    CONSTRAINT fk_fee_collections_fee_type FOREIGN KEY (fee_type_id) REFERENCES fee_types (id)
);

CREATE TABLE IF NOT EXISTS utility_bills (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    household_id INT NOT NULL,
    month_year VARCHAR(7) NOT NULL,
    type VARCHAR(255) NOT NULL,
    amount DOUBLE NOT NULL,
    is_paid BIT NOT NULL,
    paid_date DATE,
    paid_by VARCHAR(255),
    collected_by VARCHAR(255),
    created_by VARCHAR(255),
    created_at DATETIME(6),
    CONSTRAINT fk_utility_bills_household FOREIGN KEY (household_id) REFERENCES households (id)
);

CREATE TABLE IF NOT EXISTS vehicles (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    household_id INT NOT NULL,
    license_plate VARCHAR(255) NOT NULL UNIQUE,
    type VARCHAR(255) NOT NULL,
    registered_date DATE,
    is_active BIT NOT NULL,
    created_by VARCHAR(255),
    created_at DATETIME(6),
    CONSTRAINT fk_vehicles_household FOREIGN KEY (household_id) REFERENCES households (id)
);

CREATE TABLE IF NOT EXISTS vehicle_fees (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    vehicle_id INT NOT NULL,
    month_year VARCHAR(7) NOT NULL,
    amount DOUBLE NOT NULL,
    is_paid BIT NOT NULL,
    paid_date DATE,
    paid_by VARCHAR(255),
    collected_by VARCHAR(255),
    created_by VARCHAR(255),
    created_at DATETIME(6),
    ticket_type VARCHAR(255) NOT NULL,
    valid_from DATE,
    valid_to DATE,
    day DATE,
    CONSTRAINT fk_vehicle_fees_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id)
);

CREATE TABLE IF NOT EXISTS vehicle_fee_configs (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    vehicleType VARCHAR(255),
    ticketType VARCHAR(255) NOT NULL,
    price DOUBLE NOT NULL,
    CONSTRAINT uk_vehicle_fee_configs_type_ticket UNIQUE (vehicleType, ticketType)
);

CREATE TABLE IF NOT EXISTS donation_campaigns (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description VARCHAR(1000) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE,
    target_amount DOUBLE,
    created_by VARCHAR(255),
    created_at DATETIME(6)
);

CREATE TABLE IF NOT EXISTS donations (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    household_id INT NOT NULL,
    donation_campaign_id INT NOT NULL,
    amount DOUBLE NOT NULL,
    donation_date DATE,
    created_by VARCHAR(255),
    created_at DATETIME(6),
    CONSTRAINT fk_donations_household FOREIGN KEY (household_id) REFERENCES households (id),
    CONSTRAINT fk_donations_campaign FOREIGN KEY (donation_campaign_id) REFERENCES donation_campaigns (id)
);

CREATE TABLE IF NOT EXISTS history_records (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    entity_type VARCHAR(255) NOT NULL,
    entity_id INT NOT NULL,
    action_type VARCHAR(255) NOT NULL,
    timestamp DATETIME(6)
);
