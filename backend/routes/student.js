const express = require('express');
const { body, validationResult } = require('express-validator');
const { db } = require('../config/database');
const { authenticateToken, requireAdminOrFaculty } = require('../middleware/auth');

const router = express.Router();

// Get all students with optional filters
router.get('/', authenticateToken, (req, res) => {
  try {
    const { class: studentClass, section, search } = req.query;
    let query = 'SELECT * FROM students WHERE 1=1';
    const params = [];

    if (studentClass) {
      query += ' AND class = ?';
      params.push(studentClass);
    }

    if (section) {
      query += ' AND section = ?';
      params.push(section);
    }

    if (search) {
      query += ' AND (first_name LIKE ? OR last_name LIKE ? OR student_id LIKE ?)';
      const searchTerm = `%${search}%`;
      params.push(searchTerm, searchTerm, searchTerm);
    }

    query += ' ORDER BY created_at DESC';

    const students = db.prepare(query).all(...params);
    res.json({ students });
  } catch (error) {
    console.error('Get students error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get single student
router.get('/:id', authenticateToken, (req, res) => {
  try {
    const student = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
    
    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }
    
    res.json({ student });
  } catch (error) {
    console.error('Get student error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create new student
router.post('/', [
  authenticateToken,
  requireAdminOrFaculty,
  body('student_id').notEmpty().withMessage('Student ID is required'),
  body('first_name').notEmpty().withMessage('First name is required'),
  body('last_name').notEmpty().withMessage('Last name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('class').notEmpty().withMessage('Class is required'),
  body('section').notEmpty().withMessage('Section is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      student_id,
      first_name,
      last_name,
      email,
      phone,
      date_of_birth,
      gender,
      class: studentClass,
      section,
      admission_date,
      parent_name,
      parent_phone,
      address
    } = req.body;

    // Check if student_id or email already exists
    const existingStudent = db.prepare('SELECT id FROM students WHERE student_id = ? OR email = ?').get(student_id, email);
    if (existingStudent) {
      return res.status(400).json({ error: 'Student ID or email already exists' });
    }

    // Insert new student
    const result = db.prepare(`
      INSERT INTO students (
        student_id, first_name, last_name, email, phone, date_of_birth,
        gender, class, section, admission_date, parent_name, parent_phone, address
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      student_id, first_name, last_name, email, phone, date_of_birth,
      gender, studentClass, section, admission_date, parent_name, parent_phone, address
    );

    // Get the created student
    const newStudent = db.prepare('SELECT * FROM students WHERE id = ?').get(result.lastInsertRowid);

    res.status(201).json({
      message: 'Student created successfully',
      student: newStudent
    });

  } catch (error) {
    console.error('Create student error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update student
router.put('/:id', [
  authenticateToken,
  requireAdminOrFaculty,
  body('first_name').notEmpty().withMessage('First name is required'),
  body('last_name').notEmpty().withMessage('Last name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('class').notEmpty().withMessage('Class is required'),
  body('section').notEmpty().withMessage('Section is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const studentId = req.params.id;
    const {
      first_name,
      last_name,
      email,
      phone,
      date_of_birth,
      gender,
      class: studentClass,
      section,
      admission_date,
      parent_name,
      parent_phone,
      address
    } = req.body;

    // Check if student exists
    const existingStudent = db.prepare('SELECT id FROM students WHERE id = ?').get(studentId);
    if (!existingStudent) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Check if email already exists for another student
    const emailExists = db.prepare('SELECT id FROM students WHERE email = ? AND id != ?').get(email, studentId);
    if (emailExists) {
      return res.status(400).json({ error: 'Email already exists' });
    }

    // Update student
    db.prepare(`
      UPDATE students SET 
        first_name = ?, last_name = ?, email = ?, phone = ?, 
        date_of_birth = ?, gender = ?, class = ?, section = ?,
        admission_date = ?, parent_name = ?, parent_phone = ?, address = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      first_name, last_name, email, phone, date_of_birth, gender,
      studentClass, section, admission_date, parent_name, parent_phone, address, studentId
    );

    // Get the updated student
    const updatedStudent = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);

    res.json({
      message: 'Student updated successfully',
      student: updatedStudent
    });

  } catch (error) {
    console.error('Update student error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete student
router.delete('/:id', [authenticateToken, requireAdminOrFaculty], (req, res) => {
  try {
    const studentId = req.params.id;

    // Check if student exists
    const existingStudent = db.prepare('SELECT id FROM students WHERE id = ?').get(studentId);
    if (!existingStudent) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Delete student (cascade will handle related records)
    db.prepare('DELETE FROM students WHERE id = ?').run(studentId);

    res.json({ message: 'Student deleted successfully' });

  } catch (error) {
    console.error('Delete student error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Attendance routes
// Get attendance for a student
router.get('/:id/attendance', authenticateToken, (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    let query = 'SELECT * FROM attendance WHERE student_id = ?';
    const params = [req.params.id];

    if (start_date && end_date) {
      query += ' AND date BETWEEN ? AND ?';
      params.push(start_date, end_date);
    }

    query += ' ORDER BY date DESC';

    const attendance = db.prepare(query).all(...params);
    res.json({ attendance });
  } catch (error) {
    console.error('Get attendance error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Mark attendance
router.post('/:id/attendance', [
  authenticateToken,
  requireAdminOrFaculty,
  body('date').isDate().withMessage('Valid date is required'),
  body('status').isIn(['present', 'absent', 'late']).withMessage('Status must be present, absent, or late')
], (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const studentId = req.params.id;
    const { date, status, remarks } = req.body;

    // Check if student exists
    const existingStudent = db.prepare('SELECT id FROM students WHERE id = ?').get(studentId);
    if (!existingStudent) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Check if attendance already exists for this date
    const existingAttendance = db.prepare('SELECT id FROM attendance WHERE student_id = ? AND date = ?').get(studentId, date);
    if (existingAttendance) {
      return res.status(400).json({ error: 'Attendance already marked for this date' });
    }

    // Insert attendance
    const result = db.prepare(`
      INSERT INTO attendance (student_id, date, status, remarks)
      VALUES (?, ?, ?, ?)
    `).run(studentId, date, status, remarks);

    const newAttendance = db.prepare('SELECT * FROM attendance WHERE id = ?').get(result.lastInsertRowid);

    res.status(201).json({
      message: 'Attendance marked successfully',
      attendance: newAttendance
    });

  } catch (error) {
    console.error('Mark attendance error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update attendance
router.put('/:id/attendance/:attendanceId', [
  authenticateToken,
  requireAdminOrFaculty,
  body('status').isIn(['present', 'absent', 'late']).withMessage('Status must be present, absent, or late')
], (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { attendanceId } = req.params;
    const { status, remarks } = req.body;

    // Check if attendance exists
    const existingAttendance = db.prepare('SELECT id FROM attendance WHERE id = ?').get(attendanceId);
    if (!existingAttendance) {
      return res.status(404).json({ error: 'Attendance record not found' });
    }

    // Update attendance
    db.prepare('UPDATE attendance SET status = ?, remarks = ? WHERE id = ?').run(status, remarks, attendanceId);

    const updatedAttendance = db.prepare('SELECT * FROM attendance WHERE id = ?').get(attendanceId);

    res.json({
      message: 'Attendance updated successfully',
      attendance: updatedAttendance
    });

  } catch (error) {
    console.error('Update attendance error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Academic performance routes
// Get academic performance for a student
router.get('/:id/academic-performance', authenticateToken, (req, res) => {
  try {
    const { subject, exam_type } = req.query;
    let query = 'SELECT * FROM academic_performance WHERE student_id = ?';
    const params = [req.params.id];

    if (subject) {
      query += ' AND subject = ?';
      params.push(subject);
    }

    if (exam_type) {
      query += ' AND exam_type = ?';
      params.push(exam_type);
    }

    query += ' ORDER BY exam_date DESC';

    const performance = db.prepare(query).all(...params);
    res.json({ performance });
  } catch (error) {
    console.error('Get academic performance error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Add academic performance record
router.post('/:id/academic-performance', [
  authenticateToken,
  requireAdminOrFaculty,
  body('subject').notEmpty().withMessage('Subject is required'),
  body('exam_type').notEmpty().withMessage('Exam type is required'),
  body('marks_obtained').isFloat({ min: 0 }).withMessage('Valid marks obtained is required'),
  body('total_marks').isFloat({ min: 1 }).withMessage('Valid total marks is required')
], (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const studentId = req.params.id;
    const {
      subject,
      exam_type,
      marks_obtained,
      total_marks,
      exam_date,
      remarks
    } = req.body;

    // Check if student exists
    const existingStudent = db.prepare('SELECT id FROM students WHERE id = ?').get(studentId);
    if (!existingStudent) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Calculate percentage and grade
    const percentage = (marks_obtained / total_marks) * 100;
    let grade = 'F';
    if (percentage >= 90) grade = 'A+';
    else if (percentage >= 80) grade = 'A';
    else if (percentage >= 70) grade = 'B';
    else if (percentage >= 60) grade = 'C';
    else if (percentage >= 50) grade = 'D';

    // Insert academic performance
    const result = db.prepare(`
      INSERT INTO academic_performance (
        student_id, subject, exam_type, marks_obtained, total_marks,
        percentage, grade, exam_date, remarks
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      studentId, subject, exam_type, marks_obtained, total_marks,
      percentage, grade, exam_date, remarks
    );

    const newPerformance = db.prepare('SELECT * FROM academic_performance WHERE id = ?').get(result.lastInsertRowid);

    res.status(201).json({
      message: 'Academic performance recorded successfully',
      performance: newPerformance
    });

  } catch (error) {
    console.error('Add academic performance error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update academic performance
router.put('/:id/academic-performance/:performanceId', [
  authenticateToken,
  requireAdminOrFaculty,
  body('marks_obtained').isFloat({ min: 0 }).withMessage('Valid marks obtained is required'),
  body('total_marks').isFloat({ min: 1 }).withMessage('Valid total marks is required')
], (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { performanceId } = req.params;
    const {
      marks_obtained,
      total_marks,
      exam_date,
      remarks
    } = req.body;

    // Check if performance record exists
    const existingPerformance = db.prepare('SELECT id FROM academic_performance WHERE id = ?').get(performanceId);
    if (!existingPerformance) {
      return res.status(404).json({ error: 'Academic performance record not found' });
    }

    // Calculate percentage and grade
    const percentage = (marks_obtained / total_marks) * 100;
    let grade = 'F';
    if (percentage >= 90) grade = 'A+';
    else if (percentage >= 80) grade = 'A';
    else if (percentage >= 70) grade = 'B';
    else if (percentage >= 60) grade = 'C';
    else if (percentage >= 50) grade = 'D';

    // Update academic performance
    db.prepare(`
      UPDATE academic_performance SET 
        marks_obtained = ?, total_marks = ?, percentage = ?, grade = ?,
        exam_date = ?, remarks = ?
      WHERE id = ?
    `).run(marks_obtained, total_marks, percentage, grade, exam_date, remarks, performanceId);

    const updatedPerformance = db.prepare('SELECT * FROM academic_performance WHERE id = ?').get(performanceId);

    res.json({
      message: 'Academic performance updated successfully',
      performance: updatedPerformance
    });

  } catch (error) {
    console.error('Update academic performance error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
