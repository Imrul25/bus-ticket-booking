# Bus Ticket Booking - Node + MySQL Server

This project adds a Node.js + Express backend with MySQL-based server-side rendering for the bus ticket booking app.

## Setup

1. Install dependencies:

```bash
cd "c:/projects/bus ticket"
npm install
```

2. Create the MySQL database and seed sample data:

```sql
-- Run in MySQL or MySQL Workbench
SOURCE db.sql;
```

3. Configure database credentials (optional):

Create a `.env` file or set environment variables before running the server:

- `DB_HOST` (default: `localhost`)
- `DB_USER` (default: `root`)
- `DB_PASS` (default: empty)
- `DB_NAME` (default: `bus_ticket`)
- `SESSION_SECRET` (default: `bus-ticket-secret`)

4. Run the server:

```bash
npm start
```

5. Open in browser:

```
http://localhost:3000
```

## Notes

- The new server renders `index`, `search`, `seat`, `login`, `register`, and `ticket` pages using EJS templates.
- It dynamically populates `buses` for all routes between Bangladesh's 64 districts using the bus names Sohagh, Ena, Soudia, Shyamoli, S Alam, and Marsa.
- When a seat is booked, the selected ticket is saved in MySQL and marked with a `status = booked`.
- Static assets are served from `public/`.
- Legacy static files have been moved to `archive-static/` and are no longer used by the server.
- The MySQL schema is in `db.sql`.

## Supported Features

- Search buses by `From` and `To`
- Login and register users
- Seat selection with reserved seat detection
- Booking stored in MySQL
- Ticket rendering from server data
