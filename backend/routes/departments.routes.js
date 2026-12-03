const express = require('express');
const Department = require('../models/Department');
const EndUser = require('../models/EndUser');
const ProcurementUser = require('../models/ProcurementUser');
const { authenticateToken, requireAdmin } = require('./auth.routes');
const { renameOfficeReferences } = require('../utils/officeName');

const router = express.Router();

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Returns { value } for a valid (or empty) email, { error } otherwise, or null if not provided.
function parseEmail(email) {
  if (typeof email !== 'string') return null;
  const value = email.trim().toLowerCase();
  if (value && !EMAIL_RE.test(value)) return { error: 'Invalid email address.' };
  return { value };
}

// Keep end users' office email in sync with their department's email.
async function syncEndUserEmails(departmentName, email) {
  const name = String(departmentName || '').trim();
  if (!name) return;
  await EndUser.updateMany(
    { office: { $regex: `^${escapeRegex(name)}$`, $options: 'i' } },
    { $set: { officeEmail: email, updatedAt: Date.now() } }
  );
}

// GET /api/departments - list departments
router.get('/', authenticateToken, async (req, res) => {
  try {
    const departments = await Department.find({}).sort({ departmentId: 1 });
    res.json({ departments });
  } catch (error) {
    console.error('Get departments error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/departments - create department
router.post('/', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { name, description, email } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'name is required.' });
    }

    const parsedEmail = parseEmail(email);
    if (parsedEmail?.error) return res.status(400).json({ message: parsedEmail.error });

    const trimmedName = String(name).trim();
    const escaped = escapeRegex(trimmedName);
    const existing = await Department.findOne({ name: { $regex: `^${escaped}$`, $options: 'i' } }).select('_id');
    if (existing) {
      return res.status(409).json({ message: 'Department name already exists.' });
    }

    const last = await Department.findOne({}).sort({ departmentId: -1 }).select('departmentId');
    const nextDepartmentId = (last && typeof last.departmentId === 'number' ? last.departmentId : 0) + 1;

    const department = new Department({
      departmentId: nextDepartmentId,
      name: trimmedName,
      description: typeof description === 'string' ? description.trim() : '',
      email: parsedEmail ? parsedEmail.value : '',
      status: 'active',
    });

    await department.save();
    if (department.email) await syncEndUserEmails(department.name, department.email);
    res.status(201).json({ message: 'Department created successfully', department });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({ message: 'Department name already exists.' });
    }
    console.error('Create department error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/departments/:departmentId - update department fields
router.patch('/:departmentId', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const departmentId = Number(req.params.departmentId);
    if (!Number.isFinite(departmentId)) {
      return res.status(400).json({ message: 'Invalid departmentId' });
    }

    const { name, description, status, email } = req.body || {};

    const parsedEmail = parseEmail(email);
    if (parsedEmail?.error) return res.status(400).json({ message: parsedEmail.error });

    const update = {};
    if (typeof name === 'string') update.name = name.trim();
    if (typeof description === 'string') update.description = description.trim();
    if (parsedEmail) update.email = parsedEmail.value;
    if (status === 'active' || status === 'archived') update.status = status;

    if (typeof update.name === 'string' && update.name) {
      const escaped = escapeRegex(update.name);
      const existing = await Department.findOne({
        departmentId: { $ne: departmentId },
        name: { $regex: `^${escaped}$`, $options: 'i' },
      }).select('_id');
      if (existing) {
        return res.status(409).json({ message: 'Department name already exists.' });
      }
    }

    const previous = await Department.findOne({ departmentId }).select('name');
    const department = await Department.findOneAndUpdate({ departmentId }, update, { new: true });
    if (!department) return res.status(404).json({ message: 'Department not found' });

    // Users and documents refer to the office by name: carry them over on rename.
    if (previous) await renameOfficeReferences(previous.name, department.name);

    if (parsedEmail) await syncEndUserEmails(department.name, department.email);

    res.json({ message: 'Department updated successfully', department });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({ message: 'Department name already exists.' });
    }
    console.error('Update department error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/departments/:departmentId - permanently delete a department & cascade delete associated user accounts
router.delete('/:departmentId', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const departmentId = Number(req.params.departmentId);
    if (!Number.isFinite(departmentId)) {
      return res.status(400).json({ message: 'Invalid departmentId' });
    }

    const deleted = await Department.findOneAndDelete({ departmentId });
    if (!deleted) {
      return res.status(404).json({ message: 'Department not found' });
    }

    // Delete all user accounts (EndUser & ProcurementUser) under this department
    const deptNameRaw = String(deleted.name || '').trim();
    if (deptNameRaw) {
      const escaped = escapeRegex(deptNameRaw);
      const deptQuery = { $regex: `^${escaped}$`, $options: 'i' };
      await Promise.all([
        EndUser.deleteMany({ office: deptQuery }),
        ProcurementUser.deleteMany({ office: deptQuery }),
      ]);
    }

    res.json({ message: 'Department and associated user accounts deleted successfully' });
  } catch (error) {
    console.error('Delete department error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
