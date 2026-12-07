const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const EndUser = require('../models/EndUser');
const ProcurementUser = require('../models/ProcurementUser');
const Office = require('../models/Office');
const Department = require('../models/Department');
const { officeHoursStatus } = require('../utils/officeHours');

const router = express.Router();

// POST /api/auth/login - Login user (checks both admin and end users)
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    const escapedUsername = String(username || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const usernameQuery = { $regex: `^${escapedUsername}$`, $options: 'i' };

    // Validate input
    if (!username || !password) {
      return res.status(400).json({ message: 'Please provide username and password' });
    }

    let user = null;
    let userType = null;
    let isMatch = false;

    // Try to find in User collection (admin/superadmin)
    user = await User.findOne({ username: usernameQuery });
    if (user) {
      userType = 'admin';
      isMatch = await user.comparePassword(password);
    }

    // If not found in User, try EndUser collection
    if (!user) {
      user = await EndUser.findOne({ username: usernameQuery });
      if (user) {
        userType = 'enduser';
        isMatch = await user.comparePassword(password);
      }
    }

    // If not found in EndUser, try ProcurementUser collection
    if (!user) {
      user = await ProcurementUser.findOne({ username: usernameQuery });
      if (user) {
        userType = 'procurement';
        isMatch = await user.comparePassword(password);
      }
    }

    // Check if user exists
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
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

    // Check password
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Office hours (Settings → Default Schedule / Special Dates): end users and
    // procurement users cannot log in outside them. Admins are never limited.
    if (userType !== 'admin') {
      const hours = await officeHoursStatus(userType === 'procurement' ? 'procurement' : user.type);
      if (!hours.allowed) {
        return res.status(401).json({ message: hours.message, code: 'OUTSIDE_OFFICE_HOURS' });
      }
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        userId: user._id,
        username: user.username,
        role: userType === 'admin' ? user.role : userType === 'procurement' ? 'procurement' : user.type
      },
      process.env.JWT_SECRET || 'dts_jwt_secret_dev_fallback_key',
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

  jwt.verify(token, process.env.JWT_SECRET || 'dts_jwt_secret_dev_fallback_key', (err, user) => {
    if (err) {
      return res.status(403).json({ message: 'Invalid or expired token' });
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
  const hours = await officeHoursStatus(req.user?.role);
  res.json(hours);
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
      return res.status(403).json({ message: 'Forbidden: insufficient permissions' });
    }
    next();
  };
}

const requireAdmin = requireRole(...ADMIN_ROLES);

module.exports = { router, authenticateToken, requireRole, requireAdmin, ADMIN_ROLES };
