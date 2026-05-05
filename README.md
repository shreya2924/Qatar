# Qatar Foundation Admin Portal — Backend Setup Guide

## Project Structure

Test1/
├── app.py
├── requirements.txt
├── README.md
└── Qatar/
    ├── backend.js
    ├── login.html
    ├── signup.html
    ├── forgot-password.html
    ├── reset-password.html
    └── dashboard.html

---

## Step 1 — Install Dependencies

pip install -r requirements.txt

---

## Step 2 — Copy backend.js into the Qatar/ folder

---

## Step 3 — Add this line before </body> in ALL 5 html files

<script src="backend.js"></script>

---

## Step 4 — Run the server

python app.py

---

## Step 5 — Open browser and go to

http://localhost:5000

---

## API Endpoints

POST   /api/signup
POST   /api/login
POST   /api/logout
POST   /api/forgot-password
POST   /api/reset-password
GET    /api/me
GET    /api/opportunities
POST   /api/opportunities
GET    /api/opportunities/<id>
PUT    /api/opportunities/<id>
DELETE /api/opportunities/<id>

---

## Notes

- Database (qatar.db) is created automatically on first run
- Password reset links are printed in the terminal
- Each admin only sees their own opportunities
- Session lasts 30 days if Remember Me is checked