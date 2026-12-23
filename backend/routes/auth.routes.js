const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const EndUser = require('../models/EndUser');
const ProcurementUser = require('../models/ProcurementUser');
const Office = require('../models/Office');
const Department = require('../models/Department');
const { officeHoursStatus } = require('../utils/officeHours');
const { usernameQuery } = require('../utils/username');
const { getJwtSecret, clientIp, createRateLimiter } = require('../utils/security');

const router = express.Router();

// Brute-force protection. Failed attempts only are counted; a successful login
// clears the counter for that account on that network.
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const TOO_MANY_LOGINS = 'Too many failed login attempts. Please wait 15 minutes and try again.';
// Per account + network: 10 wrong passwords per 15 minutes.
const accountLoginLimiter = createRateLimiter({
  windowMs: LOGIN_WINDOW_MS,
  max: 10,
  countOnly: true,
  message: TOO_MANY_LOGINS,
  key: (req) => `${clientIp(req)}|${String(req.body?.username || '').trim().toLowerCase()}`,
});
// Per network, any account (stops guessing many usernames): 100 failures per 15 minutes.
const networkLoginLimiter = createRateLimiter({
  windowMs: LOGIN_WINDOW_MS,
  max: 100,
  countOnly: true,
  message: TOO_MANY_LOGINS,
});

// POST /api/auth/login - Login user (checks both admin and end users)
router.post('/login', networkLoginLimiter, accountLoginLimiter, async (req, res) => {
  const loginFailed = (status, body) => {
    accountLoginLimiter.hit(req);
    networkLoginLimiter.hit(req);
    return res.status(status).json(body);
  };
  try {
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    // Validate input
    if (!username || !password) {
      return res.status(400).json({ message: 'Please provide username and password' });
    }

    // The same username can be in more than one list (accounts made before this was
    // refused). Use the account whose password matches, an active one first, and
    // Procurement before End User: checking End Users first sent procurement users
    // to the End User pages, which have no Dashboard.
    const filter = { username: usernameQuery(username) };
    const [adminUser, procurementUser, endUser] = await Promise.all([
      User.findOne(filter),
      ProcurementUser.findOne(filter),
      EndUser.findOne(filter),
    ]);
    // The System Administrator's "admin" username must not block an Admin Office
    // account with the same username, so every list is checked.
    const candidates = [
      { doc: adminUser, type: 'admin' },
      { doc: procurementUser, type: 'procurement' },
      { doc: endUser, type: 'enduser' },
    ].filter((c) => c.doc);
    const passwordMatches = await Promise.all(candidates.map((c) => c.doc.comparePassword(password)));
    const matched = candidates.filter((_, i) => passwordMatches[i]);
    const account = matched.find((c) => c.type === 'admin' || c.doc.status === 'active') || matched[0];
    const user = account?.doc || null;
    const userType = account?.type || null;

    // Check if user exists, then the password, BEFORE saying anything about the
    // account: otherwise anyone could find which usernames exist or are disabled.
    if (!user) {
      return loginFailed(401, { message: 'Invalid credentials' });
    }

    // If enduser or procurement user, ensure their Office or Department is not explicitly archived
    if (userType === 'enduser' || userType === 'procurement') {
      const officeName = String(user.office || '').trim();
      if (officeName) {
        const escaped = officeName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const [officeDoc, deptDoc] = await Promise.all([
          Office.findOne({ name: { $regex: `^${escaped}$`, $options: 'i' } }).select('status'),
          Department.findOne({ name: { $regex: `^${escaped}$`, $options: 'i' } }).select('status'),
        ]);

        const isOfficeArchived = officeDoc && officeDoc.status === 'archived';
        const isDeptArchived = deptDoc && deptDoc.status === 'archived';

        if (isOfficeArchived || isDeptArchived) {
          return res.status(401).json({ message: 'Your office or department is archived. Login is not allowed.' });
        }
      }
    }

    // Check if user is active
    if ((userType === 'enduser' || userType === 'procurement') && user.status !== 'active') {
      return res.status(401).json({ message: 'Account is disabled or archived' });
    }

    // Office hours (Settings → Default Schedule / Special Dates): end users and
    // procurement users cannot log in outside them. Admins are never limited.
    if (userType !== 'admin') {
      const hours = await officeHoursStatus(userType === 'procurement' ? 'procurement' : user.type);
      if (!hours.allowed) {
        return res.status(401).json({ message: hours.message, code: 'OUTSIDE_OFFICE_HOURS' });
      }
    }

    accountLoginLimiter.reset(req);

    // Generate JWT token
    const token = jwt.sign(
      {
        userId: user._id,
        username: user.username,
        role: userType === 'admin' ? user.role : userType === 'procurement' ? 'procurement' : user.type
      },
      getJwtSecret(),
      { expiresIn: process.env.JWT_EXPIRE || '7d' }
    );

    // Update last login
    user.updatedAt = Date.now();
    await user.save();

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        username: user.username,
        role: userType === 'admin' ? user.role : userType === 'procurement' ? 'procurement' : user.type,
        fullName: user.fullName,
        office: user.office
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

async function loadCurrentUserDoc(reqUser) {
  const role = String(reqUser?.role || '').trim().toLowerCase();
  const userId = String(reqUser?.userId || '').trim();
  if (!userId) return null;

  if (role === 'procurement') {
    return ProcurementUser.findById(userId);
  }

  if (role === 'viewer' || role === 'staff') {
    return EndUser.findById(userId);
  }

  return User.findById(userId);
}

// POST /api/auth/change-password - Change password for the logged-in user
router.post('/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current and new password are required.' });
    }

    if (String(newPassword).length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters.' });
    }

    if (confirmPassword && newPassword !== confirmPassword) {
      return res.status(400).json({ message: 'New passwords do not match.' });
    }

    const user = await loadCurrentUserDoc(req.user);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isMatch = await user.comparePassword(String(currentPassword));
    if (!isMatch) {
      return res.status(401).json({ message: 'Current password is incorrect.' });
    }

    user.password = String(newPassword);
    user.updatedAt = Date.now();
    await user.save();

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/auth/me - Get current user (protected route example)
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const userDoc = await loadCurrentUserDoc(req.user);
    if (!userDoc) {
      return res.status(404).json({ message: 'User not found' });
    }
    const userObj = userDoc.toObject ? userDoc.toObject() : userDoc;
    delete userObj.password;
    res.json({ user: userObj });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Middleware to verify JWT token
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ message: 'Access denied. No token provided.' });
  }

  jwt.verify(token, getJwtSecret(), (err, user) => {
    if (err) {
      // 401 (not 403): the login itself is no longer valid, so the browser logs out.
      return res.status(401).json({ message: 'Your login has expired. Please log in again.', code: 'SESSION_EXPIRED' });
    }
    req.user = user;
    // Outside office hours an end user / procurement session is ended: every
    // request is refused, so a still-open page cannot keep working after closing
    // time (or before opening time). Admins are never limited.
    officeHoursStatus(user?.role).then((hours) => {
      if (!hours.allowed) {
        return res.status(401).json({ message: hours.message, code: 'OUTSIDE_OFFICE_HOURS' });
      }
      next();
    }, next);
  });
}

// GET /api/auth/office-hours - Whether the logged-in account may use the system
// now, and how long until closing time (server clock, Philippine time). The
// browser uses this to log the user out exactly at closing time.
router.get('/office-hours', authenticateToken, async (req, res) => {
  try {
    // An account moved to the other user list (or deleted) while signed in must log
    // in again: the open page still belongs to the old list.
    if (!(await loadCurrentUserDoc(req.user))) {
      return res.status(401).json({
        message: 'Your account was changed by the admin. Please log in again.',
        code: 'SESSION_EXPIRED',
      });
    }
    res.json(await officeHoursStatus(req.user?.role));
  } catch (error) {
    console.error('Office hours status error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Roles stored in the User (admin) collection. End users ('viewer'/'staff') and
// 'procurement' users are not admins.
const ADMIN_ROLES = ['superadmin', 'admin', 'user'];

// Middleware factory: allow only the given roles. Use after authenticateToken.
function requireRole(...roles) {
  const allowed = roles.map((r) => String(r).toLowerCase());
  return (req, res, next) => {
    const role = String(req.user?.role || '').trim().toLowerCase();
    if (!allowed.includes(role)) {
      return res.status(403).json({ message: "You don't have permission to do this. Ask your admin if you think this is wrong." });
    }
    next();
  };
}

const requireAdmin = requireRole(...ADMIN_ROLES);

module.exports = { router, authenticateToken, requireRole, requireAdmin, ADMIN_ROLES };
