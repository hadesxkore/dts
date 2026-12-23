const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

// Load environment variables
dotenv.config();

const {
  getJwtSecret,
  createRateLimiter,
  securityHeaders,
  stripMongoOperators,
} = require('./utils/security');

const app = express();
app.disable('x-powered-by');
const server = http.createServer(app);

// ── CORS: which websites may call this API from a browser ──────────────────
// The system's own frontend is always allowed, so a missing or mistyped
// CLIENT_URL can never lock users out of logging in. CLIENT_URL adds more
// sites (comma-separated); "*" allows every site.
const BUILT_IN_ORIGINS = ['https://dts.bataan.gov.ph'];

// "https://Site.gov.ph/", '"https://site.gov.ph"' and " https://site.gov.ph "
// all mean the same site.
const normalizeOrigin = (value) =>
  String(value || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim()
    .replace(/\/+$/, '')
    .toLowerCase();

// An empty CLIENT_URL keeps the long-standing default: every site is allowed.
const clientUrlSetting = String(process.env.CLIENT_URL || '').trim() || '*';
const allowedOrigins = [...new Set([...BUILT_IN_ORIGINS, ...clientUrlSetting.split(',')].map(normalizeOrigin).filter(Boolean))];
const allowAllOrigins = allowedOrigins.includes('*') || process.env.NODE_ENV !== 'production';

console.log(
  allowAllOrigins
    ? `CORS: every site is allowed (${process.env.NODE_ENV !== 'production' ? 'NODE_ENV is not "production"' : 'CLIENT_URL is empty or contains *'}).`
    : `CORS allowed origins: ${allowedOrigins.join(', ')}`
);

const loggedBlockedOrigins = new Set();
const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const cleanOrigin = normalizeOrigin(origin);
    if (allowAllOrigins || allowedOrigins.includes(cleanOrigin)) {
      return callback(null, origin);
    }
    // Not on the allow-list: send no CORS headers, so the browser blocks it.
    // Logged once per site, so the server log shows what to add to CLIENT_URL.
    if (!loggedBlockedOrigins.has(cleanOrigin) && loggedBlockedOrigins.size < 100) {
      loggedBlockedOrigins.add(cleanOrigin);
      console.warn(`CORS blocked a request from ${origin}. If this is the system's frontend, add it to CLIENT_URL.`);
    }
    return callback(null, false);
  },
  methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept", "Origin"],
  credentials: true,
  optionsSuccessStatus: 200
};

// Socket.IO setup with CORS
const io = new Server(server, {
  cors: corsOptions
});

// Store io instance globally for use in routes
global.io = io;

// Only logged-in users may open a socket: document events carry full documents.
io.use((socket, next) => {
  const token = String(socket.handshake.auth?.token || '').trim();
  if (!token) return next(new Error('Authentication required'));
  jwt.verify(token, getJwtSecret(), (err, user) => {
    if (err) return next(new Error('Invalid or expired token'));
    socket.data.user = user;
    next();
  });
});

const cleanRoomName = (value) => {
  const text = String(value ?? '').trim();
  return text && text.length <= 200 ? text : '';
};

// Socket.IO connection handling
io.on('connection', (socket) => {
  const ownRole = String(socket.data.user?.role || '').trim().toLowerCase();
  console.log('Client connected:', socket.id);

  // Join room based on user office for targeted updates
  socket.on('join-office', (rawOffice) => {
    const office = cleanRoomName(rawOffice);
    if (office) {
      socket.join(`office:${office}`);
      // Notifications are sent to the office name in capital letters.
      socket.join(`office:${office.toUpperCase()}`);
      console.log(`Socket ${socket.id} joined office: ${office}`);
    }
  });

  // Join room based on user role
  socket.on('join-role', (rawRole) => {
    // A socket may only join its own role's room (not e.g. "admin").
    const role = cleanRoomName(rawRole);
    if (role && role.toLowerCase() === ownRole) {
      socket.join(`role:${role}`);
      console.log(`Socket ${socket.id} joined role: ${role}`);
    }
  });

  // Join personal room for user-specific updates
  socket.on('join-user', (rawUserId) => {
    const userId = cleanRoomName(rawUserId);
    if (userId) {
      socket.join(`user:${userId}`);
      console.log(`Socket ${socket.id} joined user: ${userId}`);
    }
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// Middleware
app.use(securityHeaders);
app.use(cors(corsOptions));
// Explicitly handle all OPTIONS preflight requests (required for credentialed cross-origin requests)
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));
app.use(stripMongoOperators);

// Stops floods/scripts. Generous on purpose: a whole office can share one public IP.
app.use(
  '/api',
  createRateLimiter({
    windowMs: 60 * 1000,
    max: 2000,
    message: 'Too many requests from your network. Please wait a minute and try again.',
  })
);

// Handle unhandled rejections globally without crashing node process immediately
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Mongoose event listeners
mongoose.connection.on('disconnected', () => {
  console.warn('MongoDB connection lost. Attempting to reconnect...');
});
mongoose.connection.on('error', (err) => {
  console.error('MongoDB connection error:', err.message);
});

// MongoDB Connection with auto-retry
const connectDB = async (retryCount = 0) => {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/dts_db';
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 10000,
    });
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    require('./utils/defaultHolidays').seedRecurrentHolidays()
      .then((seeded) => { if (seeded) console.log('Default holidays added to Special Dates → Recurrent.'); })
      .catch((err) => console.error('Could not add default holidays:', err.message));
  } catch (error) {
    console.error(`Error connecting to MongoDB: ${error.message}`);
    console.log(`Retrying MongoDB connection in 5 seconds (attempt ${retryCount + 1})...`);
    setTimeout(() => connectDB(retryCount + 1), 5000);
  }
};

// Connect to database
connectDB();

// Basic route
app.get('/', (req, res) => {
  res.json({ message: 'Document Tracking System API is running!' });
});

// Health check route
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    database: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected',
    socketConnections: io.engine.clientsCount
  });
});

// Routes
app.use('/api/auth', require('./routes/auth.routes').router);
app.use('/api/endusers', require('./routes/enduser.routes'));
app.use('/api/procurementusers', require('./routes/procurementuser.routes'));
app.use('/api/documents', require('./routes/documents.routes'));
app.use('/api/offices', require('./routes/offices.routes'));
app.use('/api/departments', require('./routes/departments.routes'));
app.use('/api/source-of-funds', require('./routes/sourceOfFunds.routes'));
app.use('/api/tasks', require('./routes/tasks.routes'));
app.use('/api/profile', require('./routes/profile.routes'));
app.use('/api/settings', require('./routes/settings.routes'));
app.use('/api/reports', require('./routes/reports.routes'));
// Public, read-only document tracking (QR code on PR/OBR forms). No login required.
app.use('/api/public', require('./routes/public.routes'));

// Error handling middleware
app.use((err, req, res, next) => {
  // Malformed JSON or a body over the size limit is the client's mistake, not a crash.
  if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) {
    return res.status(400).json({ message: 'Invalid request body.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Request is too large.' });
  }
  console.error(err.stack);
  res.status(500).json({
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

const PORT = process.env.PORT || 5000;

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Stop the other process or set PORT to a different value.`);
    process.exit(1);
  }
  console.error('Server error:', error);
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV}`);
  console.log(`Socket.IO ready for real-time updates`);
});
