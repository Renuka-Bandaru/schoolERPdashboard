const express = require('express');
const { body, validationResult } = require('express-validator');
const { db } = require('../config/database');
const { authenticateToken, requireAdminOrFaculty } = require('../middleware/auth');

const router = express.Router();

// Get all fees with optional filters
router.get('/', authenticateToken, (req, res) => {
  try {
    const { student_id, class: studentClass, section, status, fee_type } = req.query;
    let query = `
      SELECT f.*, s.first_name, s.last_name, s.student_id as student_number, s.class, s.section
      FROM fees f
      JOIN students s ON f.student_id = s.id
      WHERE 1=1
    `;
    const params = [];

    if (student_id) {
      query += ' AND f.student_id = ?';
      params.push(student_id);
    }

    if (studentClass) {
      query += ' AND s.class = ?';
      params.push(studentClass);
    }

    if (section) {
      query += ' AND s.section = ?';
      params.push(section);
    }

    if (status) {
      query += ' AND f.status = ?';
      params.push(status);
    }

    if (fee_type) {
      query += ' AND f.fee_type = ?';
      params.push(fee_type);
    }

    query += ' ORDER BY f.due_date DESC';

    const fees = db.prepare(query).all(...params);
    res.json({ fees });
  } catch (error) {
    console.error('Get fees error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get single fee record
router.get('/:id', authenticateToken, (req, res) => {
  try {
    const fee = db.prepare(`
      SELECT f.*, s.first_name, s.last_name, s.student_id as student_number, s.class, s.section
      FROM fees f
      JOIN students s ON f.student_id = s.id
      WHERE f.id = ?
    `).get(req.params.id);
    
    if (!fee) {
      return res.status(404).json({ error: 'Fee record not found' });
    }
    
    res.json({ fee });
  } catch (error) {
    console.error('Get fee error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create new fee record
router.post('/', [
  authenticateToken,
  requireAdminOrFaculty,
  body('student_id').isInt().withMessage('Valid student ID is required'),
  body('fee_type').notEmpty().withMessage('Fee type is required'),
  body('amount').isFloat({ min: 0 }).withMessage('Valid amount is required'),
  body('due_date').isDate().withMessage('Valid due date is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      student_id,
      fee_type,
      amount,
      due_date,
      remarks
    } = req.body;

    // Check if student exists
    const existingStudent = db.prepare('SELECT id FROM students WHERE id = ?').get(student_id);
    if (!existingStudent) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Insert new fee record
    const result = db.prepare(`
      INSERT INTO fees (student_id, fee_type, amount, due_date, remarks)
      VALUES (?, ?, ?, ?, ?)
    `).run(student_id, fee_type, amount, due_date, remarks);

    // Get the created fee record
    const newFee = db.prepare(`
      SELECT f.*, s.first_name, s.last_name, s.student_id as student_number, s.class, s.section
      FROM fees f
      JOIN students s ON f.student_id = s.id
      WHERE f.id = ?
    `).get(result.lastInsertRowid);

    res.status(201).json({
      message: 'Fee record created successfully',
      fee: newFee
    });

  } catch (error) {
    console.error('Create fee error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update fee record
router.put('/:id', [
  authenticateToken,
  requireAdminOrFaculty,
  body('fee_type').notEmpty().withMessage('Fee type is required'),
  body('amount').isFloat({ min: 0 }).withMessage('Valid amount is required'),
  body('due_date').isDate().withMessage('Valid due date is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const feeId = req.params.id;
    const {
      fee_type,
      amount,
      due_date,
      remarks
    } = req.body;

    // Check if fee record exists
    const existingFee = db.prepare('SELECT id FROM fees WHERE id = ?').get(feeId);
    if (!existingFee) {
      return res.status(404).json({ error: 'Fee record not found' });
    }

    // Update fee record
    db.prepare(`
      UPDATE fees SET 
        fee_type = ?, amount = ?, due_date = ?, remarks = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(fee_type, amount, due_date, remarks, feeId);

    // Get the updated fee record
    const updatedFee = db.prepare(`
      SELECT f.*, s.first_name, s.last_name, s.student_id as student_number, s.class, s.section
      FROM fees f
      JOIN students s ON f.student_id = s.id
      WHERE f.id = ?
    `).get(feeId);

    res.json({
      message: 'Fee record updated successfully',
      fee: updatedFee
    });

  } catch (error) {
    console.error('Update fee error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Record payment
router.put('/:id/payment', [
  authenticateToken,
  requireAdminOrFaculty,
  body('paid_amount').isFloat({ min: 0 }).withMessage('Valid paid amount is required'),
  body('payment_method').notEmpty().withMessage('Payment method is required')
], (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const feeId = req.params.id;
    const {
      paid_amount,
      payment_method,
      receipt_number,
      remarks
    } = req.body;

    // Check if fee record exists
    const existingFee = db.prepare('SELECT * FROM fees WHERE id = ?').get(feeId);
    if (!existingFee) {
      return res.status(404).json({ error: 'Fee record not found' });
    }

    // Calculate new paid amount and status
    const newPaidAmount = (existingFee.paid_amount || 0) + paid_amount;
    let newStatus = 'partial';
    if (newPaidAmount >= existingFee.amount) {
      newStatus = 'paid';
    }

    // Update fee record with payment
    db.prepare(`
      UPDATE fees SET 
        paid_amount = ?, paid_date = CURRENT_DATE, status = ?,
        payment_method = ?, receipt_number = ?, remarks = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(newPaidAmount, newStatus, payment_method, receipt_number, remarks, feeId);

    // Get the updated fee record
    const updatedFee = db.prepare(`
      SELECT f.*, s.first_name, s.last_name, s.student_id as student_number, s.class, s.section
      FROM fees f
      JOIN students s ON f.student_id = s.id
      WHERE f.id = ?
    `).get(feeId);

    res.json({
      message: 'Payment recorded successfully',
      fee: updatedFee
    });

  } catch (error) {
    console.error('Record payment error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete fee record
router.delete('/:id', [authenticateToken, requireAdminOrFaculty], (req, res) => {
  try {
    const feeId = req.params.id;

    // Check if fee record exists
    const existingFee = db.prepare('SELECT id FROM fees WHERE id = ?').get(feeId);
    if (!existingFee) {
      return res.status(404).json({ error: 'Fee record not found' });
    }

    // Delete fee record
    db.prepare('DELETE FROM fees WHERE id = ?').run(feeId);

    res.json({ message: 'Fee record deleted successfully' });

  } catch (error) {
    console.error('Delete fee error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get fees summary/statistics
router.get('/summary/statistics', authenticateToken, (req, res) => {
  try {
    const { class: studentClass, section } = req.query;
    let whereClause = 'WHERE 1=1';
    const params = [];

    if (studentClass) {
      whereClause += ' AND s.class = ?';
      params.push(studentClass);
    }

    if (section) {
      whereClause += ' AND s.section = ?';
      params.push(section);
    }

    // Get total fees, paid fees, and pending fees
    const summary = db.prepare(`
      SELECT 
        COUNT(*) as total_records,
        SUM(f.amount) as total_amount,
        SUM(f.paid_amount) as total_paid,
        SUM(f.amount - COALESCE(f.paid_amount, 0)) as total_pending,
        COUNT(CASE WHEN f.status = 'paid' THEN 1 END) as paid_records,
        COUNT(CASE WHEN f.status = 'unpaid' THEN 1 END) as unpaid_records,
        COUNT(CASE WHEN f.status = 'partial' THEN 1 END) as partial_records
      FROM fees f
      JOIN students s ON f.student_id = s.id
      ${whereClause}
    `).get(...params);

    // Get fees by type
    const feesByType = db.prepare(`
      SELECT 
        f.fee_type,
        COUNT(*) as count,
        SUM(f.amount) as total_amount,
        SUM(f.paid_amount) as total_paid
      FROM fees f
      JOIN students s ON f.student_id = s.id
      ${whereClause}
      GROUP BY f.fee_type
    `).all(...params);

    // Get fees by status
    const feesByStatus = db.prepare(`
      SELECT 
        f.status,
        COUNT(*) as count,
        SUM(f.amount) as total_amount,
        SUM(f.paid_amount) as total_paid
      FROM fees f
      JOIN students s ON f.student_id = s.id
      ${whereClause}
      GROUP BY f.status
    `).all(...params);

    res.json({
      summary,
      feesByType,
      feesByStatus
    });

  } catch (error) {
    console.error('Get fees summary error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get overdue fees
router.get('/overdue', authenticateToken, (req, res) => {
  try {
    const { class: studentClass, section } = req.query;
    let query = `
      SELECT f.*, s.first_name, s.last_name, s.student_id as student_number, s.class, s.section,
             (f.amount - COALESCE(f.paid_amount, 0)) as pending_amount,
             JULIANDAY(CURRENT_DATE) - JULIANDAY(f.due_date) as days_overdue
      FROM fees f
      JOIN students s ON f.student_id = s.id
      WHERE f.due_date < CURRENT_DATE 
        AND f.status != 'paid'
    `;
    const params = [];

    if (studentClass) {
      query += ' AND s.class = ?';
      params.push(studentClass);
    }

    if (section) {
      query += ' AND s.section = ?';
      params.push(section);
    }

    query += ' ORDER BY f.due_date ASC';

    const overdueFees = db.prepare(query).all(...params);
    res.json({ overdueFees });

  } catch (error) {
    console.error('Get overdue fees error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get student fee history
router.get('/student/:studentId', authenticateToken, (req, res) => {
  try {
    const studentId = req.params.studentId;

    // Check if student exists
    const existingStudent = db.prepare('SELECT id FROM students WHERE id = ?').get(studentId);
    if (!existingStudent) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Get all fees for the student
    const fees = db.prepare(`
      SELECT f.*, s.first_name, s.last_name, s.student_id as student_number, s.class, s.section
      FROM fees f
      JOIN students s ON f.student_id = s.id
      WHERE f.student_id = ?
      ORDER BY f.due_date DESC
    `).all(studentId);

    // Calculate summary for the student
    const summary = db.prepare(`
      SELECT 
        COUNT(*) as total_records,
        SUM(f.amount) as total_amount,
        SUM(f.paid_amount) as total_paid,
        SUM(f.amount - COALESCE(f.paid_amount, 0)) as total_pending,
        COUNT(CASE WHEN f.status = 'paid' THEN 1 END) as paid_records,
        COUNT(CASE WHEN f.status = 'unpaid' THEN 1 END) as unpaid_records,
        COUNT(CASE WHEN f.status = 'partial' THEN 1 END) as partial_records
      FROM fees f
      WHERE f.student_id = ?
    `).get(studentId);

    res.json({
      fees,
      summary
    });

  } catch (error) {
    console.error('Get student fee history error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
