-- MySQL schema for Bus Ticket Booking
CREATE DATABASE IF NOT EXISTS bus_ticket CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE bus_ticket;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS buses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  route VARCHAR(150) NOT NULL,
  depart_time VARCHAR(50) NOT NULL,
  fare DECIMAL(10,2) NOT NULL,
  recommended TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  bus_id INT NOT NULL,
  seat VARCHAR(20) NOT NULL,
  fare DECIMAL(10,2) NOT NULL,
  booking_code VARCHAR(50) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'booked',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (bus_id) REFERENCES buses(id) ON DELETE CASCADE
);

-- The bus table is populated dynamically by the server on startup if it is empty.
-- That means the 6 named buses will be available for every route between the 64 districts.
