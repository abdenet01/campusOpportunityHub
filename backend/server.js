const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
require('express-async-errors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = String(process.env.JWT_SECRET || '').trim();
if (JWT_SECRET.length < 32 || ['campushub-development-secret', 'change-this-secret-before-production'].includes(JWT_SECRET)) {
  throw new Error('JWT_SECRET is missing or too weak. Set a random secret of at least 32 characters in backend/.env.');
}
const frontendRoot = path.join(__dirname, '..', 'frontend');
const profileUploadDir = path.join(frontendRoot, 'uploads', 'profile-pictures');
const opportunityLogoDir = path.join(frontendRoot, 'uploads', 'opportunity-logos');
const privateDocumentDir = path.join(__dirname, 'private-uploads', 'student-documents');

fs.mkdirSync(profileUploadDir, { recursive: true });
fs.mkdirSync(opportunityLogoDir, { recursive: true });
fs.mkdirSync(privateDocumentDir, { recursive: true });
const allowedProfileImages = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};
const allowedOpportunityLogos = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const opportunityLogoUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, opportunityLogoDir),
    filename: (req, file, cb) => {
      const extension = allowedOpportunityLogos[file.mimetype];
      cb(null, `opportunity-${crypto.randomBytes(16).toString('hex')}${extension}`);
    },
  }),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    if (!allowedOpportunityLogos[file.mimetype]) {
      return cb(new Error('Choose a JPG, PNG, or WebP logo image.'));
    }
    cb(null, true);
  },
});
const profileImageUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, profileUploadDir),
    filename: (req, file, cb) => cb(null, `${req.user.id}-${crypto.randomBytes(16).toString('hex')}${allowedProfileImages[file.mimetype] || '.img'}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!allowedProfileImages[file.mimetype]) return cb(new Error('Choose a JPG, PNG, or WebP image.'));
    cb(null, true);
  },
});

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb', parameterLimit: 100 }));

// Small in-memory protection for local deployments. Use a reverse-proxy/WAF for production.
const requestBuckets = new Map();
function limitRequests({ windowMs = 15 * 60 * 1000, max = 10 } = {}) {
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    let bucket = requestBuckets.get(key);
    if (!bucket || now - bucket.startedAt >= windowMs) bucket = { startedAt: now, count: 0 };
    bucket.count += 1;
    requestBuckets.set(key, bucket);
    if (requestBuckets.size > 5000) {
      for (const [bucketKey, value] of requestBuckets) {
        if (now - value.startedAt >= windowMs) requestBuckets.delete(bucketKey);
      }
    }
    res.set('RateLimit-Limit', String(max));
    res.set('RateLimit-Remaining', String(Math.max(0, max - bucket.count)));
    if (bucket.count > max) return sendError(res, 429, 'Too many requests. Please wait and try again.');
    next();
  };
}
const authRequestLimit = limitRequests({ max: 10 });
const contactRequestLimit = limitRequests({ max: 5 });

function sendError(res, status, message, details) {
  const body = { ok: false, error: message };
  if (details) body.details = details;
  return res.status(status).json(body);
}

function cleanText(value, max) {
  if (value === undefined || value === null) return '';
  return String(value).trim().slice(0, max);
}

function parseJson(value, fallback) {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    status: row.status,
    bio: row.bio || '',
    skills: row.skills || '',
    university: row.university || '',
    major: row.major || '',
    profile_image_url: row.profile_image_url || '',
    telegram_username: row.telegram_username || '', academic_year: row.academic_year || '', gpa: row.gpa == null ? '' : String(row.gpa),
    experience: row.experience || '', career_interests: row.career_interests || '', github_url: row.github_url || '',
    linkedin_url: row.linkedin_url || '', portfolio_url: row.portfolio_url || '',
  };
}

async function optionalAuthenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return next();
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return next();
  }
  try {
    const rows = await db.query(
      'SELECT id, full_name, email, role, status, bio, skills, university, major, profile_image_url, telegram_username, academic_year, gpa, experience, career_interests, github_url, linkedin_url, portfolio_url FROM users WHERE id = ? LIMIT 1',
      [payload.sub]
    );
    if (rows.length && rows[0].status === 'active') req.user = rows[0];
  } catch (error) {
    return next(error);
  }
  next();
}

function tokenFor(user) {
  return jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
}

async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return sendError(res, 401, 'Authentication required.');

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return sendError(res, 401, 'Your session is invalid or expired.');
  }
  try {
    const rows = await db.query(
      'SELECT id, full_name, email, role, status, bio, skills, university, major, profile_image_url, telegram_username, academic_year, gpa, experience, career_interests, github_url, linkedin_url, portfolio_url FROM users WHERE id = ? LIMIT 1',
      [payload.sub]
    );
    if (!rows.length || rows[0].status !== 'active') {
      return sendError(res, 401, 'Your account is unavailable. Sign in again.');
    }
    req.user = rows[0];
    next();
  } catch (error) {
    return next(error);
  }
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') return sendError(res, 403, 'Administrator access required.');
  next();
}


function normalizeOpportunity(row) {
  if (!row) return null;

  const questions = parseJson(row.questions_json, []).map((question) => ({
    ...question,
    options: parseJson(question.options, []),
  }));

  return {
    id: row.id,
    category_id: row.category_id,
    category_name: row.category_name || '',
    title: row.title,
    organization: row.organization,
    location: row.location || '',
    work_mode: row.work_mode || '',
    opportunity_type: row.opportunity_type || '',
    deadline: row.deadline,
    stipend: row.stipend || '',
    description: row.description || '',
    benefits: row.benefits || '',
    eligibility: row.eligibility || '',
    academic_requirements: row.academic_requirements || '',
    restrictions: row.restrictions || '',
    skills: row.skills || '',
    instructions: row.instructions || '',
    cv_requirement: row.cv_requirement || '',
    certificates_requirement: row.certificates_requirement || '',
    portfolio_requirement: row.portfolio_requirement || '',
    supporting_documents_requirement: row.supporting_documents_requirement || '',
    logo_url: row.logo_url || '',
    apply_url: row.apply_url || '',
    source_url: row.source_url || '',
    status: row.status,
    created_at: row.created_at,
    questions,
  };
}


async function getOpportunityById(id) {
  const rows = await db.query(
    `SELECT o.*, c.name AS category_name,
       COALESCE((SELECT JSON_ARRAYAGG(JSON_OBJECT(
         'id', q.id, 'label', q.label, 'type', q.type, 'required', q.required,
         'options', q.options_json, 'ruleNote', q.rule_note
       )) FROM opportunity_questions q WHERE q.opportunity_id = o.id), JSON_ARRAY()) AS questions_json
     FROM opportunities o LEFT JOIN categories c ON c.id = o.category_id
     WHERE o.id = ? LIMIT 1`,
    [id]
  );
  return rows[0] ? normalizeOpportunity(rows[0]) : null;
}

function opportunitySelect(where, params, limit) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  return db.query(
    `SELECT o.*, c.name AS category_name,
       COALESCE((SELECT JSON_ARRAYAGG(JSON_OBJECT(
         'id', q.id, 'label', q.label, 'type', q.type, 'required', q.required,
         'options', q.options_json, 'ruleNote', q.rule_note
       )) FROM opportunity_questions q WHERE q.opportunity_id = o.id), JSON_ARRAY()) AS questions_json
     FROM opportunities o LEFT JOIN categories c ON c.id = o.category_id
     ${where} ORDER BY o.created_at DESC LIMIT ${safeLimit}`,
    params
  );
}

function isHttpUrl(value) {
  if (!value) return true;
  try {
    const parsed = new URL(String(value));
    return ['http:', 'https:'].includes(parsed.protocol) && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function isValidDateOrEmpty(value) {
  if (value === undefined || value === null || value === '') return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateOpportunity(payload, requireFull) {
  const title = cleanText(payload.title, 190);
  const organization = cleanText(payload.organization, 190);
  if (requireFull && (!title || !organization)) return 'Title and organization are required.';
  if (payload.title !== undefined && !title) return 'Opportunity title cannot be empty.';
  if (payload.organization !== undefined && !organization) return 'Organization cannot be empty.';
  if (!isHttpUrl(payload.apply_url)) return 'Application URL must be a valid http:// or https:// address.';
 if ((payload.status === 'published' || payload.apply_url) && !isHttpUrl(payload.apply_url)) {
  return 'Application URL must be a valid http:// or https:// address.';
}

if (payload.source_url && !isHttpUrl(payload.source_url)) {
  return 'Source URL must be a valid http:// or https:// address.';
}
if (payload.questions !== undefined && (!Array.isArray(payload.questions) || payload.questions.length > 30)) return 'Questions must be a list containing no more than 30 items.';
  return null;
}

function mapQuestion(q, index) {
  const type = cleanText(q.type, 40);
  let frontendType = 'text';
  if (type === 'Multiple choice' || type === 'Dropdown') frontendType = 'radio';
  if (type === 'Checkbox') frontendType = 'checkbox';
  let options = [];
  if (frontendType === 'radio') options = ['Yes', 'No'];
  return {
    label: cleanText(q.prompt || q.label, 255) || `Question ${index + 1}`,
    type: frontendType,
    required: Boolean(q.required),
    options,
    ruleNote: cleanText(q.ruleNote, 500),
  };
}

async function replaceQuestions(connection, opportunityId, questions) {
  await connection.execute('DELETE FROM opportunity_questions WHERE opportunity_id = ?', [opportunityId]);
  for (let i = 0; i < (questions || []).length; i += 1) {
    const q = mapQuestion(questions[i], i);
    await connection.execute(
      `INSERT INTO opportunity_questions
       (opportunity_id, sort_order, label, type, required, options_json, rule_note)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [opportunityId, i, q.label, q.type, q.required, JSON.stringify(q.options), q.ruleNote]
    );
  }
}

app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ ok: true, status: 'healthy', database: 'connected' });
  } catch (error) {
    sendError(res, 503, 'Database unavailable. Check that MySQL is running.');
  }
});

app.post('/api/auth/register', authRequestLimit, async (req, res) => {
  const fullName = cleanText(req.body.full_name, 120);
  const email = cleanText(req.body.email, 190).toLowerCase();
  const password = String(req.body.password || '');
  if (!fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 72) {
    return sendError(res, 400, 'Enter a valid email, full name, and a password between 8 and 72 characters.');
  }
  try {
    const hash = await bcrypt.hash(password, 12);
    const result = await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, status)
       VALUES (?, ?, ?, 'student', 'active')`,
      [fullName, email, hash]
    );
    const user = publicUser({
      id: result.insertId, full_name: fullName, email, role: 'student', status: 'active',
    });
    res.status(201).json({ ok: true, token: tokenFor(user), user });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return sendError(res, 409, 'An account with that email already exists.');
    throw error;
  }
});

app.post('/api/auth/login', authRequestLimit, async (req, res) => {
  const email = cleanText(req.body.email, 190).toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password || password.length > 72) return sendError(res, 400, 'Email and password are required.');
  const rows = await db.query(
    'SELECT id, full_name, email, password_hash, role, status, bio, skills, university, major, profile_image_url FROM users WHERE email = ? LIMIT 1',
    [email]
  );
  if (!rows.length || rows[0].status !== 'active' || !(await bcrypt.compare(password, rows[0].password_hash))) {
    return sendError(res, 401, 'Email or password is incorrect.');
  }
  const user = publicUser(rows[0]);
  res.json({ ok: true, token: tokenFor(user), user });
});

app.post('/api/auth/logout', authenticate, (req, res) => {
  res.json({ ok: true, message: 'Signed out.' });
});

app.get('/api/auth/me', authenticate, (req, res) => {
  res.json({ ok: true, user: publicUser(req.user) });
});

app.get('/api/categories', async (req, res) => {
  const rows = await db.query(
    `SELECT c.id, c.name, c.status,
       (SELECT COUNT(*) FROM opportunities o WHERE o.category_id = c.id) AS opportunity_count
     FROM categories c ORDER BY c.name`
  );
  res.json({ ok: true, data: rows });
});

app.post('/api/categories', authenticate, requireAdmin, async (req, res) => {
  const name = cleanText(req.body.name, 120);
  if (!name) return sendError(res, 400, 'Category name is required.');
  try {
    const result = await db.query('INSERT INTO categories (name, status) VALUES (?, ?)', [name, 'active']);
    res.status(201).json({ ok: true, id: result.insertId, data: { id: result.insertId, name, status: 'active' } });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return sendError(res, 409, 'That category already exists.');
    throw error;
  }
});

app.put('/api/categories/:id', authenticate, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return sendError(res, 400, 'A valid category ID is required.');
  const updates = {};
  if (req.body.name !== undefined) updates.name = cleanText(req.body.name, 120);
  if (req.body.status !== undefined) updates.status = ['active', 'inactive'].includes(req.body.status) ? req.body.status : '';
  if (!updates.name && !updates.status) return sendError(res, 400, 'A valid name or status is required.');
  try {
    const result = await db.query(
      'UPDATE categories SET name = COALESCE(?, name), status = COALESCE(?, status) WHERE id = ?',
      [updates.name || null, updates.status || null, id]
    );
    if (!result.affectedRows) {
      const exists = await db.query('SELECT id FROM categories WHERE id = ? LIMIT 1', [id]);
      if (!exists.length) return sendError(res, 404, 'Category not found.');
    }
    res.json({ ok: true, message: 'Category updated.' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return sendError(res, 409, 'That category already exists.');
    throw error;
  }
});

app.delete('/api/categories/:id', authenticate, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return sendError(res, 400, 'A valid category ID is required.');
  const used = await db.query('SELECT COUNT(*) AS total FROM opportunities WHERE category_id = ?', [id]);
  if (Number(used[0] && used[0].total || 0) > 0) {
    return sendError(res, 409, 'This category is assigned to one or more opportunities. Reassign or remove those opportunities before deleting it.');
  }
  const result = await db.query('DELETE FROM categories WHERE id = ?', [id]);
  if (!result.affectedRows) return sendError(res, 404, 'Category not found.');
  res.json({ ok: true, message: 'Category deleted.' });
});

app.get('/api/opportunities', optionalAuthenticate, async (req, res) => {
  const all = req.user && req.user.role === 'admin' && req.query.all === 'true';
  const where = all ? 'WHERE 1=1' : "WHERE o.status = 'published'";
  const rows = await opportunitySelect(where, [], req.query.limit);
  res.json({ ok: true, data: rows.map(normalizeOpportunity) });
});

app.get('/api/opportunities/:id', optionalAuthenticate, async (req, res) => {
  const opportunity = await getOpportunityById(req.params.id);
  if (!opportunity || (opportunity.status !== 'published' && (!req.user || req.user.role !== 'admin'))) {
    return sendError(res, 404, 'Opportunity not found.');
  }
  res.json({ ok: true, data: opportunity });
});



app.post('/api/opportunities', authenticate, requireAdmin, (req, res, next) => {
  opportunityLogoUpload.single('logo')(req, res, async (uploadError) => {
    if (uploadError) {
      return sendError(res, 400, uploadError.message || 'Opportunity logo upload failed.');
    }

    try {
      // Multipart form data sends questions as a JSON string.
      let questions = [];

      try {
        questions = req.body.questions
          ? JSON.parse(req.body.questions)
          : [];
      } catch (error) {
        return sendError(res, 400, 'Invalid questions data.');
      }

      if (!Array.isArray(questions) || questions.length > 30) {
        return sendError(res, 400, 'Questions must be a list containing no more than 30 items.');
      }

      req.body.questions = questions;

      // Verify the actual image file contents.
      if (req.file) {
        const image = fs.readFileSync(req.file.path);
        const mime = req.file.mimetype;

        const isJpeg =
          mime === 'image/jpeg' &&
          image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;

        const isPng =
          mime === 'image/png' &&
          image.subarray(0, 8).equals(
            Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
          );

        const isWebp =
          mime === 'image/webp' &&
          image.toString('ascii', 0, 4) === 'RIFF' &&
          image.toString('ascii', 8, 12) === 'WEBP';

        if (!isJpeg && !isPng && !isWebp) {
          fs.unlinkSync(req.file.path);
          return sendError(res, 400, 'The uploaded logo is not a valid JPG, PNG, or WebP image.');
        }
      }

      const error = validateOpportunity(req.body, true);
      if (error) return sendError(res, 400, error);

      const status = ['draft', 'published'].includes(req.body.status)
        ? req.body.status
        : 'draft';

      const categoryId = req.body.category_id
        ? Number(req.body.category_id)
        : null;

      if (categoryId !== null && (!Number.isInteger(categoryId) || categoryId < 1)) {
        return sendError(res, 400, 'Choose a valid category.');
      }

      if (categoryId !== null) {
        const category = await db.query(
          "SELECT id FROM categories WHERE id = ? AND status = 'active' LIMIT 1",
          [categoryId]
        );

        if (!category.length) {
          return sendError(res, 400, 'The selected category is unavailable.');
        }
      }

      const logoUrl = req.file
        ? `/uploads/opportunity-logos/${req.file.filename}`
        : cleanText(req.body.logo_url, 500);

      const result = await db.transaction(async (connection) => {
        const insert = await connection.execute(
          `INSERT INTO opportunities
           (
             category_id, title, organization, location,
             opportunity_type, deadline, description, benefits,
             eligibility, academic_requirements, restrictions,
             skills, instructions, cv_requirement,
             certificates_requirement, portfolio_requirement,
             supporting_documents_requirement, logo_url,
             apply_url, source_url, status, created_by
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            categoryId,
            cleanText(req.body.title, 190),
            cleanText(req.body.organization, 190),
            cleanText(req.body.location, 190),
            cleanText(req.body.opportunity_type, 80),
            req.body.deadline || null,
            cleanText(req.body.description, 5000),
            cleanText(req.body.benefits, 5000),
            cleanText(req.body.eligibility, 3000),
            cleanText(req.body.academic_requirements, 3000),
            cleanText(req.body.restrictions, 3000),
            cleanText(req.body.skills, 1000),
            cleanText(req.body.instructions, 5000),
            cleanText(req.body.cv_requirement, 30),
            cleanText(req.body.certificates_requirement, 30),
            cleanText(req.body.portfolio_requirement, 30),
            cleanText(req.body.supporting_documents_requirement, 30),
            logoUrl,
            cleanText(req.body.apply_url, 500),
            cleanText(req.body.source_url, 500),
            status,
            req.user.id
          ]
        );
       if (status === 'published') {
  const students = await connection.execute(
    `SELECT id FROM users
     WHERE role = 'student' AND status = 'active'`
  );

  for (const student of students[0]) {
    await connection.execute(
      `INSERT INTO notifications (user_id, title, message)
       VALUES (?, ?, ?)`,
      [
        student.id,
        'New opportunity published',
        `A new opportunity "${cleanText(req.body.title, 190)}" from ${cleanText(req.body.organization, 190)} has been published.`
      ]
    );
  }
}
        await replaceQuestions(
          connection,
          insert[0].insertId,
          questions
        );

        return insert[0].insertId;
      });

      res.status(201).json({
        ok: true,
        id: result,
        data: await getOpportunityById(result)
      });

    } catch (error) {
      next(error);
    }
  });
});




app.put('/api/opportunities/:id', authenticate, requireAdmin, (req, res, next) => {
  opportunityLogoUpload.single('logo')(req, res, async (uploadError) => {
    if (uploadError) {
      return sendError(res, 400, uploadError.message || 'Opportunity logo upload failed.');
    }

    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id < 1) {
        return sendError(res, 400, 'A valid opportunity ID is required.');
      }

      const currentRows = await db.query(
        'SELECT * FROM opportunities WHERE id = ? LIMIT 1',
        [id]
      );

      if (!currentRows.length) {
        return sendError(res, 404, 'Opportunity not found.');
      }

      const current = currentRows[0];

      if (typeof req.body.questions === 'string') {
        try {
          req.body.questions = JSON.parse(req.body.questions);
        } catch (error) {
          return sendError(res, 400, 'Invalid questions data.');
        }
      }

      if (
        req.body.questions !== undefined &&
        (!Array.isArray(req.body.questions) || req.body.questions.length > 30)
      ) {
        return sendError(res, 400, 'Questions must be a list containing no more than 30 items.');
      }

      if (req.file) {
        const image = fs.readFileSync(req.file.path);
        const mime = req.file.mimetype;

        const isJpeg =
          mime === 'image/jpeg' &&
          image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;

        const isPng =
          mime === 'image/png' &&
          image.subarray(0, 8).equals(
            Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
          );

        const isWebp =
          mime === 'image/webp' &&
          image.toString('ascii', 0, 4) === 'RIFF' &&
          image.toString('ascii', 8, 12) === 'WEBP';

        if (!isJpeg && !isPng && !isWebp) {
          fs.unlinkSync(req.file.path);
          return sendError(res, 400, 'The uploaded logo is not a valid JPG, PNG, or WebP image.');
        }
      }

      const error = validateOpportunity(req.body, false);
      if (error) return sendError(res, 400, error);

      const nextCategoryId = req.body.category_id !== undefined
        ? (req.body.category_id ? Number(req.body.category_id) : null)
        : current.category_id;

      if (
        nextCategoryId !== null &&
        (!Number.isInteger(nextCategoryId) || nextCategoryId < 1)
      ) {
        return sendError(res, 400, 'Choose a valid category.');
      }

      if (nextCategoryId !== null && req.body.category_id !== undefined) {
        const category = await db.query(
          "SELECT id FROM categories WHERE id = ? AND status = 'active' LIMIT 1",
          [nextCategoryId]
        );

        if (!category.length) {
          return sendError(res, 400, 'The selected category is unavailable.');
        }
      }

      const values = {
        category_id: nextCategoryId,
        title: req.body.title !== undefined ? cleanText(req.body.title, 190) : current.title,
        organization: req.body.organization !== undefined ? cleanText(req.body.organization, 190) : current.organization,
        location: req.body.location !== undefined ? cleanText(req.body.location, 190) : current.location,
        opportunity_type: req.body.opportunity_type !== undefined ? cleanText(req.body.opportunity_type, 80) : current.opportunity_type,
        deadline: req.body.deadline !== undefined ? (req.body.deadline || null) : current.deadline,
        stipend: req.body.stipend !== undefined ? cleanText(req.body.stipend, 120) : current.stipend,
        description: req.body.description !== undefined ? cleanText(req.body.description, 5000) : current.description,
        benefits: req.body.benefits !== undefined ? cleanText(req.body.benefits, 5000) : current.benefits,
        eligibility: req.body.eligibility !== undefined ? cleanText(req.body.eligibility, 3000) : current.eligibility,
        academic_requirements: req.body.academic_requirements !== undefined ? cleanText(req.body.academic_requirements, 3000) : current.academic_requirements,
        restrictions: req.body.restrictions !== undefined ? cleanText(req.body.restrictions, 3000) : current.restrictions,
        skills: req.body.skills !== undefined ? cleanText(req.body.skills, 1000) : current.skills,
        instructions: req.body.instructions !== undefined ? cleanText(req.body.instructions, 5000) : current.instructions,
        cv_requirement: req.body.cv_requirement !== undefined ? cleanText(req.body.cv_requirement, 30) : current.cv_requirement,
        certificates_requirement: req.body.certificates_requirement !== undefined ? cleanText(req.body.certificates_requirement, 30) : current.certificates_requirement,
        portfolio_requirement: req.body.portfolio_requirement !== undefined ? cleanText(req.body.portfolio_requirement, 30) : current.portfolio_requirement,
        supporting_documents_requirement: req.body.supporting_documents_requirement !== undefined ? cleanText(req.body.supporting_documents_requirement, 30) : current.supporting_documents_requirement,
        logo_url: req.file
          ? `/uploads/opportunity-logos/${req.file.filename}`
          : current.logo_url,
        apply_url: req.body.apply_url !== undefined ? cleanText(req.body.apply_url, 500) : current.apply_url,
        source_url: req.body.source_url !== undefined ? cleanText(req.body.source_url, 500) : current.source_url,
        status: req.body.status !== undefined &&
          ['draft', 'published', 'closed', 'expired'].includes(req.body.status)
          ? req.body.status
          : current.status,
      };

      await db.transaction(async (connection) => {
        await connection.execute(
          `UPDATE opportunities SET
            category_id=?, title=?, organization=?, location=?,
            opportunity_type=?, deadline=?, stipend=?, description=?,
            benefits=?, eligibility=?, academic_requirements=?,
            restrictions=?, skills=?, instructions=?,
            cv_requirement=?, certificates_requirement=?,
            portfolio_requirement=?, supporting_documents_requirement=?,
            logo_url=?, apply_url=?, source_url=?, status=?
           WHERE id=?`,
          [
            values.category_id,
            values.title,
            values.organization,
            values.location,
            values.opportunity_type,
            values.deadline,
            values.stipend,
            values.description,
            values.benefits,
            values.eligibility,
            values.academic_requirements,
            values.restrictions,
            values.skills,
            values.instructions,
            values.cv_requirement,
            values.certificates_requirement,
            values.portfolio_requirement,
            values.supporting_documents_requirement,
            values.logo_url,
            values.apply_url,
            values.source_url,
            values.status,
            id
          ]
        );

        if (Array.isArray(req.body.questions)) {
          await replaceQuestions(connection, id, req.body.questions);
        }
        // Notify active students only when an opportunity becomes published.
if (current.status !== 'published' && values.status === 'published') {
  const students = await connection.execute(
    `SELECT id FROM users
     WHERE role = 'student' AND status = 'active'`
  );

  for (const student of students[0]) {
    await connection.execute(
      `INSERT INTO notifications (user_id, title, message)
       VALUES (?, ?, ?)`,
      [
        student.id,
        'New opportunity published',
        `A new opportunity "${values.title}" from ${values.organization} has been published.`
      ]
    );
  }
}
      });

      res.json({
        ok: true,
        data: await getOpportunityById(id)
      });

    } catch (error) {
      next(error);
    }
  });
});


app.delete('/api/opportunities/:id', authenticate, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return sendError(res, 400, 'A valid opportunity ID is required.');
  const result = await db.query('DELETE FROM opportunities WHERE id = ?', [id]);
  if (!result.affectedRows) return sendError(res, 404, 'Opportunity not found.');
  res.json({ ok: true, message: 'Opportunity deleted.' });
});

app.get('/api/student/profile', authenticate, (req, res) => {
  res.json({ ok: true, data: publicUser(req.user) });
});

app.post('/api/student/profile/photo', authenticate, (req, res, next) => {
  profileImageUpload.single('profile_picture')(req, res, async (error) => {
    if (error) {
      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        return sendError(res, 413, 'The image must be 5 MB or smaller.');
      }
      return sendError(res, 400, error.message || 'The selected image could not be uploaded.');
    }
    if (!req.file) return sendError(res, 400, 'Choose a JPG, PNG, or WebP image.');
    try {
      const header = Buffer.alloc(12);
      const handle = await fs.promises.open(req.file.path, 'r');
      try { await handle.read(header, 0, 12, 0); } finally { await handle.close(); }
      const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
      const isPng = header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      const isWebp = header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP';
      if (!isJpeg && !isPng && !isWebp) {
        await fs.promises.unlink(req.file.path);
        return sendError(res, 400, 'The uploaded file is not a valid JPG, PNG, or WebP image.');
      }
      const imageUrl = `/uploads/profile-pictures/${req.file.filename}`;
      await db.query('UPDATE users SET profile_image_url = ? WHERE id = ?', [imageUrl, req.user.id]);
      return res.json({ ok: true, profile_image_url: imageUrl, user: publicUser({ ...req.user, profile_image_url: imageUrl }) });
    } catch (dbError) {
      fs.unlink(req.file.path, () => {});
      return next(dbError);
    }
  });
});

app.put('/api/student/profile', authenticate, async (req, res) => {
  const fullName = cleanText(req.body.full_name, 120);
  if (!fullName) return sendError(res, 400, 'Full name is required.');
  const gpaText = cleanText(req.body.gpa, 10);
  const gpa = gpaText === '' ? null : Number(gpaText);
  if (gpa !== null && (!Number.isFinite(gpa) || gpa < 0 || gpa > 4)) return sendError(res, 400, 'GPA must be between 0.00 and 4.00.');
  for (const field of ['github_url','linkedin_url','portfolio_url']) { const value=cleanText(req.body[field],500); if(value && !/^https?:\/\//i.test(value)) return sendError(res,400, `${field} must start with http:// or https://`); }
  await db.query(`UPDATE users SET full_name=?, bio=?, skills=?, university=?, major=?, telegram_username=?, academic_year=?, gpa=?, experience=?, career_interests=?, github_url=?, linkedin_url=?, portfolio_url=? WHERE id=?`,
    [fullName, cleanText(req.body.bio,3000), cleanText(req.body.skills,1000), cleanText(req.body.university,190), cleanText(req.body.major,190),
    cleanText(req.body.telegram_username,120), cleanText(req.body.academic_year,40), gpa, cleanText(req.body.experience,3000), cleanText(req.body.career_interests,1000),
    cleanText(req.body.github_url,500), cleanText(req.body.linkedin_url,500), cleanText(req.body.portfolio_url,500), req.user.id]);
  const rows = await db.query('SELECT id, full_name, email, role, status, bio, skills, university, major, profile_image_url, telegram_username, academic_year, gpa, experience, career_interests, github_url, linkedin_url, portfolio_url FROM users WHERE id=?',[req.user.id]);
  res.json({ ok: true, user: publicUser(rows[0]) });
});

const documentStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, privateDocumentDir),
  filename: (req, file, cb) => cb(null, `${req.user.id}-${Date.now()}-${crypto.randomBytes(12).toString('hex')}`),
});
const documentUpload = multer({ storage: documentStorage, limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const allowed = ['application/pdf','image/jpeg','image/png','image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/zip'];
    if (!allowed.includes(file.mimetype)) return cb(new Error('Use PDF, JPG, PNG, WebP, DOCX, PPTX, or ZIP files.'));
    cb(null, true);
  }
});
app.get('/api/student/documents', authenticate, async (req,res) => {
  const rows = await db.query('SELECT id, document_type, original_name, mime_type, file_size, created_at FROM student_documents WHERE user_id=? ORDER BY created_at DESC', [req.user.id]);
  res.json({ok:true,data:rows});
});
app.post('/api/student/documents/:type', authenticate, (req,res,next) => {
  const type = req.params.type;
  if (!['cv','certificate','portfolio'].includes(type)) return sendError(res,400,'Unknown document type.');
  documentUpload.single('document')(req,res,async error => {
    if(error) return sendError(res, error instanceof multer.MulterError && error.code==='LIMIT_FILE_SIZE' ? 413 : 400, error.message || 'Upload failed.');
    if(!req.file) return sendError(res,400,'Choose a document first.');
    try {
      if(type==='cv') await db.query('DELETE FROM student_documents WHERE user_id=? AND document_type=?',[req.user.id,'cv']);
      const result = await db.query('INSERT INTO student_documents (user_id,document_type,original_name,stored_name,mime_type,file_size) VALUES (?,?,?,?,?,?)',[req.user.id,type,req.file.originalname.slice(0,255),req.file.filename,req.file.mimetype,req.file.size]);
      res.json({ok:true,message:'Document uploaded.',id:result.insertId});
    } catch(e) { fs.unlink(req.file.path,()=>{}); next(e); }
  });
});
app.get('/api/student/documents/:id/download', authenticate, async (req,res) => {
  const rows=await db.query('SELECT original_name,stored_name,mime_type FROM student_documents WHERE id=? AND user_id=?',[Number(req.params.id),req.user.id]);
  if(!rows.length) return sendError(res,404,'Document not found.');
  const row=rows[0], file=path.join(privateDocumentDir,row.stored_name);
  if(!fs.existsSync(file)) return sendError(res,404,'The stored file is missing.');
  res.setHeader('Content-Type',row.mime_type); res.setHeader('Content-Disposition',`attachment; filename="${row.original_name.replace(/["\\r\\n]/g,'_')}"`); res.setHeader('X-Content-Type-Options','nosniff'); res.sendFile(file);
});
app.delete('/api/student/documents/:id', authenticate, async (req,res) => {
  const rows=await db.query('SELECT stored_name FROM student_documents WHERE id=? AND user_id=?',[Number(req.params.id),req.user.id]);
  if(!rows.length) return sendError(res,404,'Document not found.');
  await db.query('DELETE FROM student_documents WHERE id=? AND user_id=?',[Number(req.params.id),req.user.id]);
  fs.unlink(path.join(privateDocumentDir,rows[0].stored_name),()=>{}); res.json({ok:true});
});
app.get('/api/student/settings', authenticate, async (req,res) => {
  const rows=await db.query('SELECT email_notifications,deadline_alerts,theme FROM student_settings WHERE user_id=?',[req.user.id]);
  res.json({ok:true,data:rows[0] || {email_notifications:1,deadline_alerts:1,theme:'system'}});
});
app.put('/api/student/settings', authenticate, async (req,res) => {
  const theme=['light','dark','system'].includes(req.body.theme) ? req.body.theme : 'system';
  const email=req.body.email_notifications ? 1 : 0, deadlines=req.body.deadline_alerts ? 1 : 0;
  await db.query(`INSERT INTO student_settings(user_id,email_notifications,deadline_alerts,theme) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE email_notifications=VALUES(email_notifications),deadline_alerts=VALUES(deadline_alerts),theme=VALUES(theme)`,[req.user.id,email,deadlines,theme]);
  res.json({ok:true,data:{email_notifications:email,deadline_alerts:deadlines,theme}});
});

app.get('/api/student/saved', authenticate, async (req, res) => {
  const rows = await db.query(
    `SELECT o.*, c.name AS category_name FROM saved_opportunities s
     JOIN opportunities o ON o.id=s.opportunity_id
     LEFT JOIN categories c ON c.id=o.category_id
     WHERE s.user_id=? ORDER BY s.saved_at DESC`,
    [req.user.id]
  );
  res.json({ ok: true, data: rows.map(normalizeOpportunity) });
});

app.post('/api/student/saved', authenticate, async (req, res) => {
  const opportunityId = Number(req.body.opportunity_id);
  if (!opportunityId) return sendError(res, 400, 'Opportunity ID is required.');
  const opportunity = await getOpportunityById(opportunityId);
  if (!opportunity) return sendError(res, 404, 'Opportunity not found.');
  await db.query(
    'INSERT IGNORE INTO saved_opportunities (user_id, opportunity_id) VALUES (?, ?)',
    [req.user.id, opportunityId]
  );
  res.status(201).json({ ok: true, message: 'Opportunity saved.' });
});

app.delete('/api/student/saved/:opportunityId', authenticate, async (req, res) => {
  await db.query('DELETE FROM saved_opportunities WHERE user_id=? AND opportunity_id=?',
    [req.user.id, req.params.opportunityId]);
  res.json({ ok: true, message: 'Opportunity removed.' });
});

app.get('/api/student/applications', authenticate, async (req, res) => {
  const rows = await db.query(
    `SELECT a.*, o.title, o.organization, c.name AS category_name
     FROM applications a JOIN opportunities o ON o.id=a.opportunity_id
     LEFT JOIN categories c ON c.id=o.category_id
     WHERE a.user_id=? ORDER BY a.updated_at DESC`,
    [req.user.id]
  );
  res.json({ ok: true, data: rows.map((row) => ({
    ...row,
    answers_json: typeof row.answers_json === 'string' ? row.answers_json : JSON.stringify(row.answers_json || {}),
  })) });
});

app.post('/api/student/applications', authenticate, async (req, res) => {
  const opportunityId = Number(req.body.opportunity_id);
  if (!opportunityId) return sendError(res, 400, 'Opportunity ID is required.');
  const opportunity = await getOpportunityById(opportunityId);
  if (!opportunity || opportunity.status !== 'published') return sendError(res, 404, 'This opportunity is not available for applications.');
  const status = ['draft', 'ready_to_apply', 'applied', 'not_applied', 'withdrawn'].includes(req.body.status)
    ? req.body.status : 'draft';
  const existing = await db.query(
    'SELECT id, status FROM applications WHERE user_id=? AND opportunity_id=? LIMIT 1',
    [req.user.id, opportunityId]
  );
  if (existing.length && existing[0].status !== 'draft' && status !== 'applied' && status !== 'not_applied' && status !== 'withdrawn') {
    return sendError(res, 409, 'This opportunity has already been submitted.');
  }
  const answers = req.body.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
  const eligibility = cleanText(req.body.eligibility_result, 255) || (status === 'ready_to_apply' ? 'Review required' : '');
  const notes = cleanText(req.body.notes, 3000);
  await db.query(
    `INSERT INTO applications (user_id, opportunity_id, answers_json, eligibility_result, notes, status)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE answers_json=VALUES(answers_json), eligibility_result=VALUES(eligibility_result),
       notes=VALUES(notes), status=VALUES(status)`,
    [req.user.id, opportunityId, JSON.stringify(answers), eligibility, notes, status]
  );
  const rows = await db.query(
    'SELECT * FROM applications WHERE user_id=? AND opportunity_id=? LIMIT 1',
    [req.user.id, opportunityId]
  );
  res.status(existing.length ? 200 : 201).json({
    ok: true,
    data: { ...rows[0], eligibility_result: eligibility },
  });
});

app.get('/api/student/notifications', authenticate, async (req, res) => {
  const rows = await db.query(
    'SELECT id, title, message, read_at, created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC',
    [req.user.id]
  );
  res.json({ ok: true, data: rows });
});


app.get('/api/admin/notifications', authenticate, requireAdmin, async (req, res) => {
  const rows = await db.query(
    `SELECT id, title, message, read_at, created_at
     FROM notifications
     WHERE user_id = ?
     ORDER BY created_at DESC`,
    [req.user.id]
  );

  res.json({ ok: true, data: rows });
});


app.put('/api/admin/notifications/read-all', authenticate, requireAdmin, async (req, res) => {
  await db.query(
    `UPDATE notifications
     SET read_at = CURRENT_TIMESTAMP
     WHERE user_id = ? AND read_at IS NULL`,
    [req.user.id]
  );

  res.json({
    ok: true,
    message: 'Notifications marked read.'
  });
});


app.put('/api/student/notifications/read-all', authenticate, async (req, res) => {
  await db.query('UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE user_id=? AND read_at IS NULL', [req.user.id]);
  res.json({ ok: true, message: 'Notifications marked read.' });
});


app.post('/api/student/submissions', authenticate, async (req, res) => {
  const title = cleanText(req.body.title, 190);
  const organization = cleanText(req.body.organization, 190);

  if (!title || !organization) {
    return sendError(res, 400, 'Title and organization are required.');
  }

  if (!isValidDateOrEmpty(req.body.deadline)) {
    return sendError(res, 400, 'Deadline must be a valid date in YYYY-MM-DD format.');
  }

  if (!isHttpUrl(req.body.apply_url) || !isHttpUrl(req.body.source_url)) {
    return sendError(res, 400, 'URLs must be valid http:// or https:// addresses.');
  }

  const result = await db.query(
    `INSERT INTO opportunity_submissions
     (submitted_by, category_name, title, organization, location, deadline, description, eligibility, skills, apply_url, source_url, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [
      req.user.id,
      cleanText(req.body.category_name, 120),
      title,
      organization,
      cleanText(req.body.location, 190),
      req.body.deadline || null,
      cleanText(req.body.description, 5000),
      cleanText(req.body.eligibility, 3000),
      cleanText(req.body.skills, 1000),
      cleanText(req.body.apply_url, 500),
      cleanText(req.body.source_url, 500)
    ]
  );

  // Notify all active administrators about the new submission.
  const admins = await db.query(
    `SELECT id FROM users
     WHERE role = 'admin' AND status = 'active'`
  );

  for (const admin of admins) {
    await db.query(
      `INSERT INTO notifications (user_id, title, message)
       VALUES (?, ?, ?)`,
      [
        admin.id,
        'New opportunity submission',
        `A student has submitted "${title}" from ${organization}. It is waiting for your review.`
      ]
    );
  }

  res.status(201).json({
    ok: true,
    id: result.insertId,
    message: 'Opportunity submitted successfully.'
  });
});


// Get submissions made by the currently logged-in student
app.get('/api/student/submissions', authenticate, async (req, res) => {
  try {
    const rows = await db.query(
      `SELECT
        id,
        title,
        organization,
        status,
        reviewer_note,
        created_at,
        reviewed_at
       FROM opportunity_submissions
       WHERE submitted_by = ?
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    res.json({
      ok: true,
      data: rows
    });
  } catch (error) {
    console.error('Student submissions error:', error);
    sendError(res, 500, 'Could not load your submitted opportunities.');
  }
});

app.post('/api/contact', contactRequestLimit, async (req, res) => {
  const name = cleanText(req.body.name, 120);
  const email = cleanText(req.body.email, 190);
  const message = cleanText(req.body.message, 5000);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) return sendError(res, 400, 'Enter a valid name, email, and message.');
  await db.query(
    'INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)',
    [name, email, cleanText(req.body.subject, 190), message]
  );
  res.status(201).json({ ok: true, message: 'Your message has been received.' });
});


app.get('/api/admin/analytics', authenticate, requireAdmin, async (req, res) => {
  try {
    const rows = await db.query(`
      SELECT
        (SELECT COUNT(*)
         FROM users
         WHERE role = 'student') AS students,

        (SELECT COUNT(*)
         FROM opportunities) AS total_opportunities,

        (SELECT COUNT(*)
         FROM opportunities
         WHERE status = 'published') AS published_opportunities,

        (SELECT COUNT(*)
         FROM opportunities
         WHERE status = 'published'
           AND (deadline IS NULL OR deadline >= CURDATE())
        ) AS active_opportunities,

        (SELECT COUNT(*)
         FROM opportunities
         WHERE status = 'expired'
            OR (deadline IS NOT NULL AND deadline < CURDATE())
        ) AS expired_opportunities,

        (SELECT COUNT(*)
         FROM applications) AS applications,

        (SELECT COUNT(*)
         FROM opportunity_submissions
         WHERE status = 'pending') AS pending_submissions
    `);

    res.json({
      ok: true,
      data: rows[0]
    });
  } catch (error) {
    console.error('Admin analytics error:', error);
    res.status(500).json({
      ok: false,
      error: 'Unable to load dashboard statistics.'
    });
  }
});


// ==========================================
// ADMIN: STUDENT REGISTRATION TRENDS
// ==========================================

app.get('/api/admin/analytics/registrations', authenticate, requireAdmin, async (req, res) => {
  try {
    const rows = await db.query(`
      SELECT
        DATE_FORMAT(created_at, '%Y-%m') AS month_key,
        COUNT(*) AS registrations
      FROM users
      WHERE role = 'student'
        AND created_at >= DATE_FORMAT(
          DATE_SUB(CURDATE(), INTERVAL 5 MONTH),
          '%Y-%m-01'
        )
        AND created_at < DATE_ADD(LAST_DAY(CURDATE()), INTERVAL 1 DAY)
      GROUP BY DATE_FORMAT(created_at, '%Y-%m')
      ORDER BY month_key ASC
    `);

    res.json({
      ok: true,
      data: rows
    });

  } catch (error) {
    console.error('Student registration analytics error:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to load student registration trends.'
    });
  }
 });


// ==========================================
// ADMIN: OPPORTUNITY PUBLISHING ACTIVITY
// ==========================================

app.get('/api/admin/analytics/publishing', authenticate, requireAdmin, async (req, res) => {
  try {
    const rows = await db.query(`
      SELECT
        DATE_FORMAT(created_at, '%Y-%m') AS month_key,

        SUM(
          CASE WHEN source_submission_id IS NULL
          THEN 1 ELSE 0 END
        ) AS admin_published,

        SUM(
          CASE WHEN source_submission_id IS NOT NULL
          THEN 1 ELSE 0 END
        ) AS student_approved

      FROM opportunities

      WHERE status = 'published'
        AND created_at >= DATE_FORMAT(
          DATE_SUB(CURDATE(), INTERVAL 5 MONTH),
          '%Y-%m-01'
        )
        AND created_at < DATE_ADD(
          LAST_DAY(CURDATE()),
          INTERVAL 1 DAY
        )

      GROUP BY DATE_FORMAT(created_at, '%Y-%m')
      ORDER BY month_key ASC
    `);

    res.json({
      ok: true,
      data: rows
    });

  } catch (error) {
    console.error('Publishing analytics error:', error);

    res.status(500).json({
      ok: false,
      error: 'Unable to load publishing activity.'
    });
  }
});


app.get('/api/admin/analytics/categories', authenticate, requireAdmin, async (req, res) => {
  try {
    const rows = await db.query(`
      SELECT
        c.id,
        c.name AS category_name,
        COUNT(o.id) AS opportunity_count
      FROM categories c
      LEFT JOIN opportunities o
        ON o.category_id = c.id
        AND o.status = 'published'
      GROUP BY c.id, c.name
      ORDER BY opportunity_count DESC, c.name ASC
    `);

    res.json({
      ok: true,
      data: rows
    });
  } catch (error) {
    console.error('Category analytics error:', error);
    res.status(500).json({
      ok: false,
      error: 'Unable to load category statistics.'
    });
  }
});

app.get('/api/admin/students', authenticate, requireAdmin, async (req, res) => {
  const rows = await db.query(
    'SELECT id, full_name, email, role, status, created_at FROM users WHERE role=? ORDER BY created_at DESC',
    ['student']
  );
  res.json({ ok: true, data: rows });
});

app.put('/api/admin/students/:id/status', authenticate, requireAdmin, async (req, res) => {
  const status = ['active', 'inactive'].includes(req.body.status) ? req.body.status : '';
  if (!status) return sendError(res, 400, 'Status must be active or inactive.');
  await db.query('UPDATE users SET status=? WHERE id=? AND role=?', [status, req.params.id, 'student']);
  res.json({ ok: true, message: 'Student status updated.' });
});

app.get('/api/admin/submissions', authenticate, requireAdmin, async (req, res) => {
  const rows = await db.query(
    `SELECT s.*, u.full_name AS submitted_by_name FROM opportunity_submissions s
     JOIN users u ON u.id=s.submitted_by WHERE s.status='pending' ORDER BY s.created_at DESC`
  );
  res.json({ ok: true, data: rows });
});


app.put('/api/admin/submissions/:id/decision', authenticate, requireAdmin, async (req, res) => {
  const decision = ['approved', 'rejected'].includes(req.body.decision) ? req.body.decision : '';

  if (!decision) {
    return sendError(res, 400, 'Decision must be approved or rejected.');
  }

  const rows = await db.query(
    'SELECT * FROM opportunity_submissions WHERE id=? AND status=? LIMIT 1',
    [req.params.id, 'pending']
  );

  if (!rows.length) {
    return sendError(res, 404, 'Pending submission not found.');
  }

  const submission = rows[0];

  await db.transaction(async (connection) => {
    await connection.execute(
      'UPDATE opportunity_submissions SET status=?, reviewer_note=?, reviewed_at=CURRENT_TIMESTAMP WHERE id=?',
      [decision, cleanText(req.body.reviewer_note, 3000), req.params.id]
    );

    if (decision === 'approved') {
      let category = await connection.execute(
        'SELECT id FROM categories WHERE name=? LIMIT 1',
        [submission.category_name]
      );

      let categoryId = category[0][0] ? category[0][0].id : null;

      if (!categoryId) {
        const created = await connection.execute(
          'INSERT INTO categories (name, status) VALUES (?, ?)',
          [submission.category_name || 'General', 'active']
        );

        categoryId = created[0].insertId;
      }

      await connection.execute(
        `INSERT INTO opportunities
         (category_id, title, organization, location, deadline, description, eligibility, skills, apply_url, source_url, status, created_by, source_submission_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?)`,
        [
          categoryId,
          submission.title,
          submission.organization,
          submission.location,
          submission.deadline,
          submission.description,
          submission.eligibility,
          submission.skills,
          submission.apply_url,
          submission.source_url,
          req.user.id,
          submission.id
        ]
      );
    }

    // Notify the student about the administrator's decision.
    const notificationTitle = decision === 'approved'
      ? 'Opportunity submission approved'
      : 'Opportunity submission rejected';

    const notificationMessage = decision === 'approved'
      ? `Your opportunity "${submission.title}" has been approved and published.`
      : `Your opportunity "${submission.title}" was rejected. Review the administrator's feedback for more information.`;

    await connection.execute(
      `INSERT INTO notifications (user_id, title, message)
       VALUES (?, ?, ?)`,
      [submission.submitted_by, notificationTitle, notificationMessage]
    );
  });

  res.json({
    ok: true,
    message: decision === 'approved'
      ? 'Submission approved and published.'
      : 'Submission rejected.'
  });
});


app.get('/api/admin/settings', authenticate, requireAdmin, async (req, res) => {
  const rows = await db.query('SELECT setting_key, setting_value FROM site_settings');
  const settings = {};
  rows.forEach((row) => { settings[row.setting_key] = parseJson(row.setting_value, {}); });
  res.json({ ok: true, data: settings });
});

app.put('/api/admin/settings', authenticate, requireAdmin, async (req, res) => {
  const settings = req.body.settings && typeof req.body.settings === 'object' ? req.body.settings : {};
  for (const [key, value] of Object.entries(settings)) {
    await db.query(
      `INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)`,
      [cleanText(key, 120), JSON.stringify(value)]
    );
  }
  res.json({ ok: true, message: 'Settings saved.' });
});

app.use('/api', (req, res) => sendError(res, 404, 'API route not found.'));

app.use('/backend', (req, res) => sendError(res, 404, 'Not found.'));
app.get('/', (req, res) => res.redirect(308, '/pages/campushub_homepage.html'));
app.get(/^\/(campushub[^/]*\.html)$/i, (req, res) =>
  res.redirect(308, '/pages/' + req.params[0])
);
// Serve uploaded profile pictures
const profilePicturesDir = path.join(frontendRoot, 'uploads', 'profile-pictures');

app.use('/uploads/profile-pictures', express.static(profilePicturesDir));
app.use('/uploads/opportunity-logos', express.static(opportunityLogoDir));
app.use(express.static(frontendRoot, {
  index: 'campushub_homepage.html',
  extensions: ['html'],
  dotfiles: 'deny',
}));
app.get('*', (req, res) =>
  res.sendFile(path.join(frontendRoot, 'pages', 'campushub_homepage.html'))
);

app.use((error, req, res, next) => {
  console.error(error);
  if (error.type === 'entity.parse.failed') return sendError(res, 400, 'Request body must be valid JSON.');
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return sendError(res, 413, 'The image must be 5 MB or smaller.');
  sendError(res, 500, 'The server could not complete the request.');
});

async function start() {
  try {
    await db.initialize();
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`CampusHub running at http://localhost:${PORT}`);
      console.log(`Frontend: http://localhost:${PORT}/pages/campushub_homepage.html`);
    });
  } catch (error) {
    console.error('CampusHub failed to start:', error.message);
    process.exit(1);
  }
}

start();
