from flask import Flask, request, jsonify, session, redirect
from flask_cors import CORS
from datetime import datetime, timedelta
import sqlite3
import bcrypt
import uuid

app = Flask(__name__, static_folder='Qatar', static_url_path='')
app.secret_key = 'qatar_foundation_secret_key_2024'
app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(days=30)
CORS(app, supports_credentials=True)

DB_PATH = 'qatar.db'

# ─────────────────────────────────────────────
# DATABASE SETUP
# ─────────────────────────────────────────────

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    c = conn.cursor()

    c.execute('''
        CREATE TABLE IF NOT EXISTS admins (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            name       TEXT    NOT NULL,
            email      TEXT    NOT NULL UNIQUE,
            password   TEXT    NOT NULL,
            created_at TEXT    DEFAULT (datetime('now'))
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS password_resets (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            admin_id   INTEGER NOT NULL,
            token      TEXT    NOT NULL UNIQUE,
            expires_at TEXT    NOT NULL,
            used       INTEGER DEFAULT 0,
            FOREIGN KEY (admin_id) REFERENCES admins(id)
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS opportunities (
            id                   INTEGER PRIMARY KEY AUTOINCREMENT,
            admin_id             INTEGER NOT NULL,
            name                 TEXT    NOT NULL,
            duration             TEXT    NOT NULL,
            start_date           TEXT    NOT NULL,
            description          TEXT    NOT NULL,
            skills               TEXT    NOT NULL,
            category             TEXT    NOT NULL,
            future_opportunities TEXT    NOT NULL,
            max_applicants       INTEGER,
            created_at           TEXT    DEFAULT (datetime('now')),
            FOREIGN KEY (admin_id) REFERENCES admins(id)
        )
    ''')

    conn.commit()
    conn.close()


# ─────────────────────────────────────────────
# SERVE FRONTEND PAGES
# ─────────────────────────────────────────────

@app.route('/')
def index():
    return app.send_static_file('login.html')

@app.route('/signup')
def signup_page():
    return app.send_static_file('signup.html')

@app.route('/forgot-password')
def forgot_password_page():
    return app.send_static_file('forgot-password.html')

@app.route('/reset-password')
def reset_password_page():
    return app.send_static_file('reset-password.html')

@app.route('/dashboard')
def dashboard_page():
    if 'admin_id' not in session:
        return redirect('/')
    return app.send_static_file('dashboard.html')


# ─────────────────────────────────────────────
# AUTH ROUTES
# ─────────────────────────────────────────────

@app.route('/api/signup', methods=['POST'])
def signup():
    data     = request.get_json()
    name     = (data.get('name') or '').strip()
    email    = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''
    confirm  = data.get('confirm_password') or ''

    if not name or not email or not password or not confirm:
        return jsonify({'error': 'All fields are required.'}), 400
    if '@' not in email or '.' not in email:
        return jsonify({'error': 'Invalid email format.'}), 400
    if len(password) < 8:
        return jsonify({'error': 'Password must be at least 8 characters.'}), 400
    if password != confirm:
        return jsonify({'error': 'Passwords do not match.'}), 400

    conn = get_db()
    try:
        existing = conn.execute('SELECT id FROM admins WHERE email = ?', (email,)).fetchone()
        if existing:
            return jsonify({'error': 'An account with this email already exists.'}), 409

        hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
        conn.execute('INSERT INTO admins (name, email, password) VALUES (?, ?, ?)',
                     (name, email, hashed))
        conn.commit()
        return jsonify({'message': 'Account created successfully.'}), 201
    finally:
        conn.close()


@app.route('/api/login', methods=['POST'])
def login():
    data     = request.get_json()
    email    = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''
    remember = data.get('remember_me', False)

    if not email or not password:
        return jsonify({'error': 'Invalid email or password.'}), 401

    conn = get_db()
    try:
        admin = conn.execute('SELECT * FROM admins WHERE email = ?', (email,)).fetchone()
        if not admin or not bcrypt.checkpw(password.encode(), admin['password'].encode()):
            return jsonify({'error': 'Invalid email or password.'}), 401

        session.clear()
        session['admin_id']   = admin['id']
        session['admin_name'] = admin['name']
        if remember:
            session.permanent = True

        return jsonify({'message': 'Login successful.', 'name': admin['name']}), 200
    finally:
        conn.close()


@app.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'message': 'Logged out.'}), 200


@app.route('/api/forgot-password', methods=['POST'])
def forgot_password():
    data  = request.get_json()
    email = (data.get('email') or '').strip().lower()

    conn = get_db()
    try:
        admin = conn.execute('SELECT id FROM admins WHERE email = ?', (email,)).fetchone()
        if admin:
            token      = str(uuid.uuid4())
            expires_at = (datetime.utcnow() + timedelta(hours=1)).isoformat()
            conn.execute(
                'INSERT INTO password_resets (admin_id, token, expires_at) VALUES (?, ?, ?)',
                (admin['id'], token, expires_at)
            )
            conn.commit()
            reset_link = f"http://localhost:5000/reset-password?token={token}"
            print(f"\n[PASSWORD RESET LINK] {reset_link}\n")
    finally:
        conn.close()

    return jsonify({'message': 'If this email is registered, a reset link has been sent.'}), 200


@app.route('/api/reset-password', methods=['POST'])
def reset_password():
    data     = request.get_json()
    token    = data.get('token') or ''
    password = data.get('password') or ''
    confirm  = data.get('confirm_password') or ''

    if not token or not password or not confirm:
        return jsonify({'error': 'All fields are required.'}), 400
    if len(password) < 8:
        return jsonify({'error': 'Password must be at least 8 characters.'}), 400
    if password != confirm:
        return jsonify({'error': 'Passwords do not match.'}), 400

    conn = get_db()
    try:
        row = conn.execute(
            'SELECT * FROM password_resets WHERE token = ? AND used = 0', (token,)
        ).fetchone()

        if not row:
            return jsonify({'error': 'Invalid or already used reset link.'}), 400
        if datetime.utcnow() > datetime.fromisoformat(row['expires_at']):
            return jsonify({'error': 'This reset link has expired.'}), 400

        hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
        conn.execute('UPDATE admins SET password = ? WHERE id = ?', (hashed, row['admin_id']))
        conn.execute('UPDATE password_resets SET used = 1 WHERE id = ?', (row['id'],))
        conn.commit()
        return jsonify({'message': 'Password reset successfully.'}), 200
    finally:
        conn.close()


@app.route('/api/me', methods=['GET'])
def me():
    if 'admin_id' not in session:
        return jsonify({'error': 'Not authenticated.'}), 401
    return jsonify({'admin_id': session['admin_id'], 'name': session['admin_name']}), 200


# ─────────────────────────────────────────────
# OPPORTUNITY ROUTES
# ─────────────────────────────────────────────

def require_auth():
    if 'admin_id' not in session:
        return None
    return session['admin_id']


@app.route('/api/opportunities', methods=['GET'])
def get_opportunities():
    admin_id = require_auth()
    if not admin_id:
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db()
    try:
        rows = conn.execute(
            'SELECT * FROM opportunities WHERE admin_id = ? ORDER BY created_at DESC',
            (admin_id,)
        ).fetchall()
        return jsonify([dict(r) for r in rows]), 200
    finally:
        conn.close()


@app.route('/api/opportunities', methods=['POST'])
def create_opportunity():
    admin_id = require_auth()
    if not admin_id:
        return jsonify({'error': 'Unauthorized'}), 401

    data = request.get_json()

    required = ['name', 'duration', 'start_date', 'description', 'skills', 'category', 'future_opportunities']
    for field in required:
        if not (data.get(field) or '').strip():
            return jsonify({'error': f'Field "{field}" is required.'}), 400

    max_applicants = data.get('max_applicants')
    if max_applicants is not None and max_applicants != '':
        try:
            max_applicants = int(max_applicants)
        except ValueError:
            return jsonify({'error': 'Max applicants must be a number.'}), 400
    else:
        max_applicants = None

    conn = get_db()
    try:
        cursor = conn.execute(
            '''INSERT INTO opportunities
               (admin_id, name, duration, start_date, description, skills,
                category, future_opportunities, max_applicants)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)''',
            (admin_id, data['name'].strip(), data['duration'].strip(),
             data['start_date'].strip(), data['description'].strip(),
             data['skills'].strip(), data['category'].strip(),
             data['future_opportunities'].strip(), max_applicants)
        )
        conn.commit()
        opp = conn.execute('SELECT * FROM opportunities WHERE id = ?', (cursor.lastrowid,)).fetchone()
        return jsonify(dict(opp)), 201
    finally:
        conn.close()


@app.route('/api/opportunities/<int:opp_id>', methods=['GET'])
def get_opportunity(opp_id):
    admin_id = require_auth()
    if not admin_id:
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db()
    try:
        opp = conn.execute(
            'SELECT * FROM opportunities WHERE id = ? AND admin_id = ?', (opp_id, admin_id)
        ).fetchone()
        if not opp:
            return jsonify({'error': 'Not found.'}), 404
        return jsonify(dict(opp)), 200
    finally:
        conn.close()


@app.route('/api/opportunities/<int:opp_id>', methods=['PUT'])
def update_opportunity(opp_id):
    admin_id = require_auth()
    if not admin_id:
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db()
    try:
        opp = conn.execute(
            'SELECT id FROM opportunities WHERE id = ? AND admin_id = ?', (opp_id, admin_id)
        ).fetchone()
        if not opp:
            return jsonify({'error': 'Not found or access denied.'}), 404

        data = request.get_json()
        required = ['name', 'duration', 'start_date', 'description', 'skills', 'category', 'future_opportunities']
        for field in required:
            if not (data.get(field) or '').strip():
                return jsonify({'error': f'Field "{field}" is required.'}), 400

        max_applicants = data.get('max_applicants')
        if max_applicants is not None and max_applicants != '':
            try:
                max_applicants = int(max_applicants)
            except ValueError:
                return jsonify({'error': 'Max applicants must be a number.'}), 400
        else:
            max_applicants = None

        conn.execute(
            '''UPDATE opportunities
               SET name=?, duration=?, start_date=?, description=?, skills=?,
                   category=?, future_opportunities=?, max_applicants=?
               WHERE id=? AND admin_id=?''',
            (data['name'].strip(), data['duration'].strip(), data['start_date'].strip(),
             data['description'].strip(), data['skills'].strip(), data['category'].strip(),
             data['future_opportunities'].strip(), max_applicants, opp_id, admin_id)
        )
        conn.commit()
        updated = conn.execute('SELECT * FROM opportunities WHERE id = ?', (opp_id,)).fetchone()
        return jsonify(dict(updated)), 200
    finally:
        conn.close()


@app.route('/api/opportunities/<int:opp_id>', methods=['DELETE'])
def delete_opportunity(opp_id):
    admin_id = require_auth()
    if not admin_id:
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db()
    try:
        opp = conn.execute(
            'SELECT id FROM opportunities WHERE id = ? AND admin_id = ?', (opp_id, admin_id)
        ).fetchone()
        if not opp:
            return jsonify({'error': 'Not found or access denied.'}), 404

        conn.execute('DELETE FROM opportunities WHERE id = ? AND admin_id = ?', (opp_id, admin_id))
        conn.commit()
        return jsonify({'message': 'Deleted successfully.'}), 200
    finally:
        conn.close()


# ─────────────────────────────────────────────
# START
# ─────────────────────────────────────────────

if __name__ == '__main__':
    init_db()
    app.run(debug=True, port=5000)