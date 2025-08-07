# School ERP Dashboard

A comprehensive School Management System with a RESTful API backend and ReactJS frontend. The system provides secure authentication, role-based access control, and complete management of faculty, students, attendance, academic performance, and fees.

## Features

### 🔐 Authentication & Authorization
- JWT-based authentication
- Role-based access control (Admin & Faculty)
- Secure password encryption with bcryptjs
- Protected routes and API endpoints

### 👨‍🏫 Faculty Management
- Complete CRUD operations for faculty profiles
- Subject and schedule assignment
- Department and designation management
- Salary and hire date tracking

### 👨‍🎓 Student Management
- Student registration and profile management
- Class and section organization
- Parent contact information
- Student ID generation

### 📊 Attendance Tracking
- Daily attendance marking (Present/Absent/Late)
- Date-wise attendance records
- Attendance history and reports
- Remarks and notes support

### 📈 Academic Performance
- Exam results recording
- Subject-wise performance tracking
- Automatic grade calculation (A+, A, B, C, D, F)
- Performance history and analytics

### 💰 Fees Management
- Multiple fee types support
- Payment tracking and history
- Due date management
- Overdue fees identification
- Payment status (Paid/Unpaid/Partial)
- Financial reports and summaries

### 🎨 Frontend Features
- Modern, responsive UI design
- Redux Toolkit for state management
- Role-based UI rendering
- Real-time data updates
- Mobile-friendly interface

## Technology Stack

### Backend
- **Node.js** - Runtime environment
- **Express.js** - Web framework
- **SQLite** - Database (better-sqlite3)
- **JWT** - Authentication
- **bcryptjs** - Password hashing
- **express-validator** - Input validation
- **helmet** - Security middleware
- **cors** - Cross-origin resource sharing

### Frontend
- **React 18** - UI library
- **Redux Toolkit** - State management
- **React Router** - Navigation
- **Axios** - HTTP client
- **React Toastify** - Notifications
- **Recharts** - Data visualization

## Project Structure

```
schoolERPdashboard/
├── backend/
│   ├── config/
│   │   └── database.js          # Database configuration
│   ├── middleware/
│   │   └── auth.js              # Authentication middleware
│   ├── routes/
│   │   ├── auth.js              # Authentication routes
│   │   ├── faculty.js           # Faculty management routes
│   │   ├── student.js           # Student management routes
│   │   └── fees.js              # Fees management routes
│   ├── database/
│   │   └── school_erp.db        # SQLite database
│   ├── package.json
│   └── server.js                # Main server file
├── frontend/
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── components/
│   │   │   ├── auth/
│   │   │   ├── common/
│   │   │   ├── dashboard/
│   │   │   ├── faculty/
│   │   │   ├── fees/
│   │   │   ├── layout/
│   │   │   └── students/
│   │   ├── store/
│   │   │   ├── slices/
│   │   │   └── index.js
│   │   ├── App.js
│   │   └── index.js
│   └── package.json
└── README.md
```

## Installation & Setup

### Prerequisites
- Node.js (v14 or higher)
- npm or yarn

### Backend Setup

1. Navigate to the backend directory:
```bash
cd schoolERPdashboard/backend
```

2. Install dependencies:
```bash
npm install
```

3. Create environment file (optional):
```bash
# Create .env file with the following variables
NODE_ENV=development
PORT=5000
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_EXPIRES_IN=24h
FRONTEND_URL=http://localhost:3000
```

4. Start the server:
```bash
# Development mode
npm run dev

# Production mode
npm start
```

The backend will be running on `http://localhost:5000`

