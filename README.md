# DocBook – Doctor Appointment Booking System

Full-stack MERN capstone application with role-based workflows for **Patients**, **Doctors**, and **Admins**.

## Features by Role
- **Patients:** Search doctors by name or specialisation, view live available slots for a chosen date, book slots, reschedule or cancel existing bookings.
- **Doctors:** View Today's, Upcoming, and Past appointment queues, mark visits completed or cancelled, and manage specialisation, fee, bio, and weekly availability schedules.
- **Admins:** Inspect clinic-wide totals, browse doctors/patients/appointments directories, and generate monthly reports (appointments per doctor and cancellation rates) powered by a MongoDB aggregation pipeline.

## Tech Stack
- **Backend:** Node.js, Express, Mongoose, dotenv, bcrypt, jsonwebtoken (Access + Refresh tokens)
- **Frontend:** React, React Router (`react-router-dom`), native Fetch API with automatic token refresh, React Context API, CSS Glassmorphism UI
- **Database:** MongoDB with `User`, `DoctorProfile`, and `Appointment` models (including a partial unique compound index preventing double booking of active `booked` slots)

## Project Structure
```text
├── backend/
│   ├── config/         # MongoDB connection & index sync (db.js)
│   ├── controllers/    # Route handlers (auth, doctor, appointment, admin)
│   ├── middleware/     # JWT auth + RBAC (auth.js) & error handling (errorHandler.js)
│   ├── models/         # Mongoose schemas (User, DoctorProfile, Appointment)
│   ├── routes/         # Thin Express routers
│   ├── utils/          # Slot calculation, JWT helpers, asyncHandler, HttpError
│   ├── seed.js         # Sample clinic data & demo users
│   └── server.js       # Express entry point
├── frontend/
│   ├── src/
│   │   ├── api/        # Native Fetch client with 401 refresh-retry
│   │   ├── components/ # Navbar, ProtectedRoute, SlotPickerModal, Banner
│   │   ├── context/    # AuthContext
│   │   ├── pages/      # AuthPage, PatientDashboard, DoctorDashboard, AdminDashboard
│   │   └── utils/      # Role & date helpers
│   └── vercel.json     # SPA rewrite rules for Vercel
└── DocBook.postman_collection.json
```

## Local Setup

### 1. Environment Variables
Copy `backend/.env.example` to `backend/.env` and configure:
```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/docbook
JWT_ACCESS_SECRET=replace_with_a_long_random_string
JWT_REFRESH_SECRET=replace_with_a_different_long_random_string
CLIENT_ORIGIN=http://localhost:5173
```

For production frontend builds, copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_URL` (leave unset locally so Vite proxies `/api` to `http://127.0.0.1:5000`).

### 2. Install, Seed & Run Backend
```bash
cd backend
npm install
npm run seed
npm start
```

### 3. Install & Run Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

## Demo Credentials (Password: `123456`)
- **Admin:** `admin@docbook.com`
- **Doctors:** `aarav@docbook.com`, `priya@docbook.com`, `rohan@docbook.com`, `meera@docbook.com`
- **Patients:** `varun@docbook.com`, `neha@docbook.com`, `arjun@docbook.com`

## API Endpoints Summary
| Area | Method & Path | Access |
| --- | --- | --- |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout` | Public |
| Auth | `GET /api/auth/me` | Authenticated |
| Doctors | `GET /api/doctors`, `GET /api/doctors/specialisations`, `GET /api/doctors/:id`, `GET /api/doctors/:id/slots` | Public |
| Doctors | `GET /api/doctors/me`, `PUT /api/doctors/me`, `PUT /api/doctors/me/availability`, `GET /api/doctors/me/dashboard` | Doctor |
| Appointments | `POST /api/appointments`, `PATCH /api/appointments/:id/reschedule` | Patient |
| Appointments | `GET /api/appointments/my` | Patient, Doctor |
| Appointments | `PATCH /api/appointments/:id/cancel` | Patient, Doctor, Admin |
| Appointments | `PATCH /api/appointments/:id/status` | Doctor, Admin |
| Admin | `GET /api/admin/overview`, `GET /api/admin/doctors`, `GET /api/admin/patients`, `GET /api/admin/appointments`, `GET /api/admin/reports/monthly` | Admin |

## Postman Collection
Import `DocBook.postman_collection.json` into Postman. Collection test scripts automatically store `accessToken`, `refreshToken`, `doctorId`, `slotTime`, and `appointmentId` across requests.

## Deployment (MongoDB Atlas + Render + Vercel)
1. **MongoDB Atlas:** Create a cluster and copy the connection string into `MONGO_URI`.
2. **Render (Backend):** Deploy `backend/` with `npm install` (build) and `npm start` (start). Set `MONGO_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `CLIENT_ORIGIN=https://your-app.vercel.app`.
3. **Vercel (Frontend):** Deploy `frontend/` with `VITE_API_URL=https://your-backend.onrender.com/api`. `frontend/vercel.json` handles SPA route rewrites.
