const path = require('path');
const express = require('express');
const session = require('express-session');
const mysql = require('mysql2/promise');

const app = express();
const port =  process.env.PORT || 3000;

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  database: process.env.DB_NAME || 'bus_ticket',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
};

const pool = mysql.createPool(dbConfig);
let dbReady = false;
let dbErrorMessage = null;

const districts = [
      'Bagerhat','Barguna','Barishal','Bhola','Bogra','Brahmanbaria','Chandpur','Chattogram','Chuadanga','Comilla',"Cox's Bazar",'Dhaka','Dinajpur','Faridpur','Feni','Gaibandha','Gazipur','Gopalganj','Habiganj','Jamalpur','Jessore','Khulna','Jhalokati','Jhenaidah','Joypurhat','Kishoreganj','Kurigram','Kushtia','Lakshmipur','Lalmonirhat','Madaripur','Magura','Manikganj','Meherpur','Moulvibazar','Munshiganj','Mymensingh','Naogaon','Narail','Narayanganj','Narsingdi','Natore','Nawabganj','Netrokona','Nilphamari','Noakhali','Pabna','Panchagarh','Patuakhali','Pirojpur','Rajbari','Rajshahi','Rangamati','Rangpur','Satkhira','Shariatpur','Sherpur','Sirajganj','Sunamganj','Sylhet','Tangail','Thakurgaon'
];

const busNames = ['Sohagh','Ena','Soudia','Shyamoli','S Alam','Marsa'];
const departTimes = ['06:00 AM','07:30 AM','09:00 AM','10:30 AM','12:00 PM','02:00 PM','04:00 PM','06:30 PM'];

async function initializeBuses() {
  const [[{ count }]] = await pool.query('SELECT COUNT(*) AS count FROM buses');
  const expectedCount = districts.length * (districts.length - 1) * busNames.length;
  if (count === expectedCount) return;

  if (count > 0) {
    // TRUNCATE fails when child tables reference this table via foreign keys.
    // Use DELETE so ON DELETE CASCADE on bookings will remove dependent rows,
    // then reset the AUTO_INCREMENT value.
    await pool.query('DELETE FROM buses');
    await pool.query('ALTER TABLE buses AUTO_INCREMENT = 1');
  }

  const rows = [];
  for (let i = 0; i < districts.length; i++) {
    for (let j = 0; j < districts.length; j++) {
      if (i === j) continue;
      const from = districts[i];
      const to = districts[j];
      const route = `${from} → ${to}`;
      const distanceFactor = Math.abs(i - j) + 1;
      const baseFare = 700 + distanceFactor * 30;
      const fare = Math.ceil((baseFare + (Math.random() * 250)) / 50) * 50;
      const depart = departTimes[(i + j) % departTimes.length];

      for (const name of busNames) {
        const recommended = name === 'S Alam' ? 1 : 0;
        rows.push([name, route, depart, fare, recommended]);
      }
    }
  }

  const chunkSize = 1000;
  for (let offset = 0; offset < rows.length; offset += chunkSize) {
    const chunk = rows.slice(offset, offset + chunkSize);
    await pool.query('INSERT INTO buses (name, route, depart_time, fare, recommended) VALUES ?', [chunk]);
  }
}

async function testDatabaseConnection() {
  try {
    await pool.query('SELECT 1');
    dbReady = true;
  } catch (err) {
    dbReady = false;
    dbErrorMessage = err.message || 'Unable to connect to MySQL';
    console.error('Database connection error:', dbErrorMessage);
  }
}

function renderDbError(res, user) {
  return res.status(500).render('db-error', { user, message: dbErrorMessage || 'Database is unavailable.' });
}

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
// Simple request logger to help debug missing routes
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl}`);
  next();
});
app.use('/archive-static', express.static(path.join(__dirname, 'archive-static')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'bus-ticket-secret',
  resave: false,
  saveUninitialized: true,
  cookie: { maxAge: 1000 * 60 * 60 * 4 }
}));
app.use(express.static(path.join(__dirname, 'public')));

async function getBuses(from, to) {
  const normalize = (value) => {
    const aliases = {
      chittagong: 'chattogram',
      chattogram: 'chattogram',
    };
    const key = (value || '').trim().toLowerCase();
    return aliases[key] || key;
  };

  const fromLower = normalize(from);
  const toLower = normalize(to);
  const [rows] = await pool.query(
    `SELECT * FROM buses WHERE LOWER(route) LIKE ? AND LOWER(route) LIKE ?`,
    [`%${fromLower}%`, `%${toLower}%`]
  );
  // Convert DECIMAL string fields to numbers for templates
  rows.forEach(r => {
    if (r.fare != null) r.fare = Number(r.fare);
  });
  return rows;
}

async function getBusById(id) {
  const [rows] = await pool.query('SELECT * FROM buses WHERE id = ?', [id]);
  if (rows[0] && rows[0].fare != null) rows[0].fare = Number(rows[0].fare);
  return rows[0];
}

async function getBookingById(id) {
  const [rows] = await pool.query(
    `SELECT b.*, u.name AS user_name, u.email AS user_email, bs.name AS bus_name, bs.route, bs.depart_time, bs.fare AS bus_fare
     FROM bookings b
     LEFT JOIN users u ON b.user_id = u.id
     LEFT JOIN buses bs ON b.bus_id = bs.id
     WHERE b.id = ?`,
    [id]
  );
  if (rows[0] && rows[0].bus_fare != null) rows[0].bus_fare = Number(rows[0].bus_fare);
  return rows[0];
}

function requireAuth(req, res, next) {
  if (!req.session.user) {
    // If the request is not a simple GET (e.g. a POST to /book),
    // save the referring page so the user returns to the seat selection
    // page after login instead of trying to GET a POST-only endpoint.
    const returnTo = req.method === 'GET' ? req.originalUrl : (req.get('Referer') || req.originalUrl);
    req.session.returnTo = returnTo;
    if (req.method !== 'GET') {
      req.session.pendingPost = { url: req.originalUrl, body: req.body };
    }
    return res.redirect('/login');
  }
  next();
}

// Redirect accidental GET requests to the POST /book endpoint back to home
app.get('/book', (req, res) => {
  const redirectTo = req.get('Referer') || '/';
  res.redirect(redirectTo);
});

async function performBooking(userId, busId, seat) {
  const seatVal = (seat || '').trim();
  if (!seatVal) throw new Error('Please select a seat.');
  const [existing] = await pool.query('SELECT * FROM bookings WHERE bus_id = ? AND seat = ?', [busId, seatVal]);
  if (existing.length) throw new Error('Seat already booked. Please choose another seat.');
  const bus = await getBusById(busId);
  if (!bus) throw new Error('Bus not found.');
  const [result] = await pool.query(
    'INSERT INTO bookings (user_id, bus_id, seat, fare, booking_code, status) VALUES (?, ?, ?, ?, ?, ?)',
    [userId, busId, seatVal, bus.fare, `BK${Date.now()}`, 'booked']
  );
  return result.insertId;
}

app.get('/', (req, res) => {
  res.render('index', { user: req.session.user, message: null });
});

app.post('/search', async (req, res) => {
  if (!dbReady) return renderDbError(res, req.session.user);
  const from = (req.body.from || '').trim();
  const to = (req.body.to || '').trim();
  const date = req.body.date || new Date().toISOString().slice(0, 10);

  if (!from || !to) {
    return res.render('index', { user: req.session.user, message: 'Please enter both From and To locations.' });
  }

  const buses = await getBuses(from, to);
  res.render('search', { user: req.session.user, search: { from, to, date }, buses });
});

app.get('/login', (req, res) => {
  res.render('login', { user: req.session.user, error: null });
});

app.post('/login', async (req, res) => {
  if (!dbReady) return renderDbError(res, req.session.user);
  const email = (req.body.email || '').trim();
  const password = (req.body.password || '').trim();

  if (!email || !password) {
    return res.render('login', { user: null, error: 'Email and password are required.' });
  }

  const [rows] = await pool.query('SELECT * FROM users WHERE email = ? AND password = ?', [email, password]);
  const user = rows[0];
  if (!user) {
    return res.render('login', { user: null, error: 'Invalid credentials.' });
  }

  req.session.user = { id: user.id, name: user.name, email: user.email };
  // If there was a pending POST (e.g. booking) replay it now
  const pending = req.session.pendingPost;
  const redirectTo = req.session.returnTo || '/';
  delete req.session.returnTo;
  if (pending && pending.url === '/book') {
    try {
      const busId = pending.body.busId;
      const seat = pending.body.seat;
      const bookingId = await performBooking(req.session.user.id, busId, seat);
      req.session.bookingId = bookingId;
      delete req.session.pendingPost;
      return res.redirect('/ticket');
    } catch (err) {
      // Save an error to show on the seat page and return there
      req.session.flashError = err.message || 'Booking failed.';
      delete req.session.pendingPost;
      return res.redirect(redirectTo);
    }
  }

  return res.redirect(redirectTo);
});

app.get('/register', (req, res) => {
  res.render('register', { user: req.session.user, error: null });
});

app.post('/register', async (req, res) => {
  if (!dbReady) return renderDbError(res, req.session.user);
  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim();
  const password = (req.body.password || '').trim();
  const confirmPassword = (req.body.confirmPassword || '').trim();

  if (!name || !email || !password || !confirmPassword) {
    return res.render('register', { user: null, error: 'All fields are required.' });
  }
  if (password !== confirmPassword) {
    return res.render('register', { user: null, error: 'Passwords do not match.' });
  }

  try {
    await pool.query('INSERT INTO users (name, email, password) VALUES (?, ?, ?)', [name, email, password]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.render('register', { user: null, error: 'Email is already registered.' });
    }
    throw err;
  }

  res.redirect('/login');
});

app.get('/seat/:busId', async (req, res) => {
  if (!dbReady) return renderDbError(res, req.session.user);
  const busId = req.params.busId;
  const bus = await getBusById(busId);
  if (!bus) return res.status(404).send('Bus not found');

  const [bookings] = await pool.query('SELECT seat FROM bookings WHERE bus_id = ?', [busId]);
  const reservedSeats = bookings.map(r => r.seat);
  const seats = ['A1','A2','A3','A4','A5','A6','B1','B2','B3','B4','B5','B6','C1','C2','C3','C4','C5','C6','D1','D2','D3','D4','D5','D6'];

  const message = req.session.flashError || null;
  delete req.session.flashError;
  res.render('seat', { user: req.session.user, bus, seats, reservedSeats, message });
});

app.post('/book', requireAuth, async (req, res) => {
  if (!dbReady) return renderDbError(res, req.session.user);
  try {
    const busId = req.body.busId;
    const seat = req.body.seat;
    const bookingId = await performBooking(req.session.user.id, busId, seat);
    req.session.bookingId = bookingId;
    return res.redirect('/ticket');
  } catch (err) {
    // If booking failed, show error on seat page
    req.session.flashError = err.message || 'Booking failed.';
    return res.redirect(req.get('Referer') || '/');
  }
});

app.get('/ticket', requireAuth, async (req, res) => {
  if (!dbReady) return renderDbError(res, req.session.user);
  const bookingId = req.session.bookingId;
  if (!bookingId) return res.redirect('/');

  const booking = await getBookingById(bookingId);
  if (!booking) return res.status(404).send('Booking not found.');
  res.render('ticket', { user: req.session.user, booking });
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

app.use((req, res) => {
  console.warn(`404 Not Found: ${req.method} ${req.originalUrl}`);
  res.status(404).render('404', { user: req.session.user });
});

(async () => {
  try {
    await testDatabaseConnection();
    if (dbReady) {
      await initializeBuses();
    }
    app.listen(port, () => {
      console.log(`Server running at http://localhost:${port}`);
      if (!dbReady) {
        console.warn('Database is unavailable. The app will display an error page until MySQL is started.');
      }
    });
  } catch (error) {
    console.error('Server failed to start:', error);
    process.exit(1);
  }
})();
