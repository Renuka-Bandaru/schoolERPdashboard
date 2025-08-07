const express = require('express');
const { body, validationResult } = require('express-validator');
const { db } = require('../config/database');
const { authenticateToken, requireAdmin, requireAdminOrFaculty } = require('../middleware/auth');

const router = express.Router();

// Get all faculty
router.get('/', authenticateToken, (req, res) => {
  try {
    const faculty = db.prepare(`
      SELECT f.*, u.username, u.role 
      FROM faculty f 
      LEFT JOIN users u ON f.user_id = u.id 
      ORDER BY f.created_at DESC
    `).all();
    
    res.json({ faculty });
  } catch (error) {
    console.error('Get faculty error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get single faculty member
router.get('/:id', authenticateToken, (req, res) => {
  try {
    const faculty = db.prepare(`
      SELECT f.*, u.username, u.role 
      FROM faculty f 
      LEFT JOIN users u ON f.user_id = u.id 
      WHERE f.id = ?
    `).get(req.params.id);
    
    if (!faculty) {
      return res.status(404).json({ error: 'Faculty member not found' });
    }
    
    res.json({ faculty });
  } catch (error) {
    console.error('Get faculty error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create new faculty member
router.post('/', [
  authenticateToken,
  requireAdmin,
  body('first_name').notEmpty().withMessage('First name is required'),
  body('last_name').notEmpty().withMessage('Last name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('department').notEmpty().withMessage('Department is required'),
  body('designation').notEmpty().withMessage('Designation is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      first_name,
      last_name,
      email,
      phone,
      department,
      designation,
      hire_date,
      salary,
      subjects,
      schedule
    } = req.body;

    // Check if email already exists
    const existingFaculty = db.prepare('SELECT id FROM faculty WHERE email = ?').get(email);
    if (existingFaculty) {
      return res.status(400).json({ error: 'Email already exists' });
    }

    // Insert new faculty member
    const result = db.prepare(`
      INSERT INTO faculty (
        first_name, last_name, email, phone, department, designation, 
        hire_date, salary, subjects, schedule
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      first_name, last_name, email, phone, department, designation,
      hire_date, salary, subjects ? JSON.stringify(subjects) : null,
      schedule ? JSON.stringify(schedule) : null
    );

    // Get the created faculty member
    const newFaculty = db.prepare('SELECT * FROM faculty WHERE id = ?').get(result.lastInsertRowid);

    res.status(201).json({
      message: 'Faculty member created successfully',
      faculty: newFaculty
    });

  } catch (error) {
    console.error('Create faculty error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update faculty member
router.put('/:id', [
  authenticateToken,
  requireAdmin,
  body('first_name').notEmpty().withMessage('First name is required'),
  body('last_name').notEmpty().withMessage('Last name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('department').notEmpty().withMessage('Department is required'),
  body('designation').notEmpty().withMessage('Designation is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const facultyId = req.params.id;
    const {
      first_name,
      last_name,
      email,
      phone,
      department,
      designation,
      hire_date,
      salary,
      subjects,
      schedule
    } = req.body;

    // Check if faculty exists
    const existingFaculty = db.prepare('SELECT id FROM faculty WHERE id = ?').get(facultyId);
    if (!existingFaculty) {
      return res.status(404).json({ error: 'Faculty member not found' });
    }

    // Check if email already exists for another faculty member
    const emailExists = db.prepare('SELECT id FROM faculty WHERE email = ? AND id != ?').get(email, facultyId);
    if (emailExists) {
      return res.status(400).json({ error: 'Email already exists' });
    }

    // Update faculty member
    db.prepare(`
      UPDATE faculty SET 
        first_name = ?, last_name = ?, email = ?, phone = ?, 
        department = ?, designation = ?, hire_date = ?, salary = ?,
        subjects = ?, schedule = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      first_name, last_name, email, phone, department, designation,
      hire_date, salary, subjects ? JSON.stringify(subjects) : null,
      schedule ? JSON.stringify(schedule) : null, facultyId
    );

    // Get the updated faculty member
    const updatedFaculty = db.prepare('SELECT * FROM faculty WHERE id = ?').get(facultyId);

    res.json({
      message: 'Faculty member updated successfully',
      faculty: updatedFaculty
    });

  } catch (error) {
    console.error('Update faculty error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete faculty member
router.delete('/:id', [authenticateToken, requireAdmin], (req, res) => {
  try {
    const facultyId = req.params.id;

    // Check if faculty exists
    const existingFaculty = db.prepare('SELECT id FROM faculty WHERE id = ?').get(facultyId);
    if (!existingFaculty) {
      return res.status(404).json({ error: 'Faculty member not found' });
    }

    // Delete faculty member
    db.prepare('DELETE FROM faculty WHERE id = ?').run(facultyId);

    res.json({ message: 'Faculty member deleted successfully' });

  } catch (error) {
    console.error('Delete faculty error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Assign subjects to faculty
router.put('/:id/subjects', [
  authenticateToken,
  requireAdmin,
  body('subjects').isArray().withMessage('Subjects must be an array')
], (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const facultyId = req.params.id;
    const { subjects } = req.body;

    // Check if faculty exists
    const existingFaculty = db.prepare('SELECT id FROM faculty WHERE id = ?').get(facultyId);
    if (!existingFaculty) {
      return res.status(404).json({ error: 'Faculty member not found' });
    }

    // Update subjects
    db.prepare('UPDATE faculty SET subjects = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(
      JSON.stringify(subjects), facultyId
    );

    res.json({ message: 'Subjects assigned successfully' });

  } catch (error) {
    console.error('Assign subjects error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Assign schedule to faculty
router.put('/:id/schedule', [
  authenticateToken,
  requireAdmin,
  body('schedule').isObject().withMessage('Schedule must be an object')
], (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const facultyId = req.params.id;
    const { schedule } = req.body;

    // Check if faculty exists
    const existingFaculty = db.prepare('SELECT id FROM faculty WHERE id = ?').get(facultyId);
    if (!existingFaculty) {
      return res.status(404).json({ error: 'Faculty member not found' });
    }

    // Update schedule
    db.prepare('UPDATE faculty SET schedule = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(
      JSON.stringify(schedule), facultyId
    );

    res.json({ message: 'Schedule assigned successfully' });

  } catch (error) {
    console.error('Assign schedule error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
