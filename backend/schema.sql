CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student','admin') NOT NULL DEFAULT 'student',
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  bio TEXT NULL,
  skills TEXT NULL,
  university VARCHAR(190) NULL,
  major VARCHAR(190) NULL,
  profile_image_url VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categories (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS opportunities (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id INT UNSIGNED NULL,
  title VARCHAR(190) NOT NULL,
  organization VARCHAR(190) NOT NULL,
  location VARCHAR(190) NULL,
  work_mode VARCHAR(80) NULL,
  deadline DATE NULL,
  stipend VARCHAR(120) NULL,
  description TEXT NULL,
  eligibility TEXT NULL,
  skills TEXT NULL,
  apply_url VARCHAR(500) NULL,
  source_url VARCHAR(500) NULL,
  status ENUM('draft','published','closed','expired') NOT NULL DEFAULT 'draft',
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_opportunities_category (category_id),
  KEY idx_opportunities_status (status),
  CONSTRAINT fk_opportunities_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_opportunities_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS opportunity_questions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  opportunity_id INT UNSIGNED NOT NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  label VARCHAR(255) NOT NULL,
  type VARCHAR(40) NOT NULL DEFAULT 'text',
  required BOOLEAN NOT NULL DEFAULT FALSE,
  options_json JSON NULL,
  rule_note TEXT NULL,
  PRIMARY KEY (id),
  KEY idx_questions_opportunity (opportunity_id),
  CONSTRAINT fk_questions_opportunity FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS saved_opportunities (
  user_id INT UNSIGNED NOT NULL,
  opportunity_id INT UNSIGNED NOT NULL,
  saved_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, opportunity_id),
  CONSTRAINT fk_saved_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_opportunity FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS applications (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  opportunity_id INT UNSIGNED NOT NULL,
  answers_json JSON NULL,
  eligibility_result VARCHAR(255) NULL,
  notes TEXT NULL,
  status ENUM('draft','ready_to_apply','applied','not_applied','withdrawn') NOT NULL DEFAULT 'draft',
  submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_application_user_opp (user_id, opportunity_id),
  CONSTRAINT fk_applications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_applications_opportunity FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS opportunity_submissions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  submitted_by INT UNSIGNED NOT NULL,
  category_name VARCHAR(120) NOT NULL,
  title VARCHAR(190) NOT NULL,
  organization VARCHAR(190) NOT NULL,
  location VARCHAR(190) NULL,
  deadline DATE NULL,
  description TEXT NULL,
  eligibility TEXT NULL,
  skills TEXT NULL,
  apply_url VARCHAR(500) NULL,
  source_url VARCHAR(500) NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  reviewer_note TEXT NULL,
  reviewed_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_submissions_status (status),
  CONSTRAINT fk_submissions_user FOREIGN KEY (submitted_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  title VARCHAR(190) NULL,
  message TEXT NOT NULL,
  read_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notifications_user (user_id),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contact_messages (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  subject VARCHAR(190) NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS site_settings (
  setting_key VARCHAR(120) NOT NULL,
  setting_value JSON NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (setting_key)
) ENGINE=InnoDB;

-- =========================================================
-- CAMPUSHUB CLEAN SAMPLE DATA
-- 12 sample opportunities
-- Duplicate protection included
-- =========================================================

-- 1. INSERT CATEGORIES

INSERT IGNORE INTO categories (name, status) VALUES
('Internship', 'active'),
('Scholarship', 'active'),
('Training', 'active'),
('Job Opportunity', 'active'),
('Research', 'active'),
('Volunteer', 'active'),
('Fellowship', 'active');


-- 2. INSERT ALL 12 OPPORTUNITIES

INSERT INTO opportunities
(category_id, title, organization, location, work_mode, deadline,
 stipend, description, eligibility, skills, apply_url, source_url,
 status, created_by)

SELECT
    c.id,
    d.title,
    d.organization,
    d.location,
    d.work_mode,
    d.deadline,
    d.stipend,
    d.description,
    d.eligibility,
    d.skills,
    d.apply_url,
    d.source_url,
    'published',
    NULL
FROM (
    SELECT
    'Internship' AS category_name,
    'Software Development Intern' AS title,
    'Ethio Telecom' AS organization,
    'Addis Ababa, Ethiopia' AS location,
    'On-site' AS work_mode,
    '2027-06-30' AS deadline,
    '5000 ETB/month' AS stipend,
    'Gain practical experience developing software applications, building web interfaces, testing programs, fixing bugs, and working with a software development team.' AS description,
    'Computer Science, Software Engineering, or Information Technology students. Basic programming knowledge and a project portfolio are preferred.' AS eligibility,
    'JavaScript, HTML, CSS, Node.js, React, Git, MySQL, Programming, Web Development' AS skills,
    'https://www.linkedin.com/jobs/search/?keywords=software%20developer%20intern&location=Ethiopia' AS apply_url,
    'https://www.linkedin.com/jobs/search/?keywords=software%20developer%20intern&location=Ethiopia' AS source_url

    UNION ALL SELECT
    'Scholarship',
    'Full Scholarship for Technology Students',
    'Ethiopian Education Foundation',
    'Ethiopia',
    'Online',
    '2027-07-15',
    'Fully Funded',
    'Scholarship opportunity for talented university students pursuing technology-related degrees. Support may cover tuition and educational expenses.',
    'Undergraduate students enrolled in an accredited university with strong academic performance and a personal statement.',
    'Academic Writing, Research, Communication, Computer Science, Information Technology',
    'https://www.scholarshipportal.com/',
    'https://www.scholarshipportal.com/'

    UNION ALL SELECT
    'Training',
    'Web Development Training',
    'Tech Academy Ethiopia',
    'Hawassa, Ethiopia',
    'Hybrid',
    '2027-05-20',
    'Free',
    'Practical web development training for beginners. Learn to create responsive websites, build interactive pages, and complete a website project.',
    'University students, recent graduates, and beginners interested in website development.',
    'HTML, CSS, JavaScript, PHP, MySQL, Responsive Design, Git',
    'https://www.coursera.org/courses?query=web%20development',
    'https://www.coursera.org/courses?query=web%20development'

    UNION ALL SELECT
    'Job Opportunity',
    'Junior Database Assistant',
    'Digital Solutions Ethiopia',
    'Addis Ababa, Ethiopia',
    'On-site',
    '2027-08-10',
    '8000 ETB/month',
    'Assist with database management, data entry, SQL queries, database backups, data organization, and troubleshooting.',
    'Computer Science, Information Technology, or related field graduates with basic database knowledge.',
    'MySQL, SQL, Database Management, Data Entry, Database Design, Excel',
    'https://www.linkedin.com/jobs/search/?keywords=database%20assistant&location=Ethiopia',
    'https://www.linkedin.com/jobs/search/?keywords=database%20jobs&location=Ethiopia'

    UNION ALL SELECT
    'Research',
    'AI Research Assistant',
    'Hawassa Research Center',
    'Hawassa, Ethiopia',
    'Hybrid',
    '2027-09-01',
    '6000 ETB/month',
    'Support research activities involving artificial intelligence, machine learning, data collection, data analysis, and research documentation.',
    'Computer Science students with programming experience and an interest in artificial intelligence or academic research.',
    'Python, Machine Learning, Artificial Intelligence, Data Analysis, Statistics, Research',
    'https://www.linkedin.com/jobs/search/?keywords=AI%20research%20assistant&location=Ethiopia',
    'https://www.linkedin.com/jobs/search/?keywords=AI%20research&location=Ethiopia'

    UNION ALL SELECT
    'Volunteer',
    'Community Volunteer Program',
    'Youth Development Organization',
    'Hawassa, Ethiopia',
    'On-site',
    '2027-06-15',
    'Unpaid',
    'Participate in community development activities, support educational programs, organize local events, and work with community members.',
    'University students and young graduates interested in volunteering and community development.',
    'Leadership, Communication, Teamwork, Organization, Community Development',
    'https://www.unv.org/become-volunteer',
    'https://www.unv.org/'

    UNION ALL SELECT
    'Fellowship',
    'Graduate Technology Fellowship',
    'African Technology Institute',
    'Remote - Ethiopia',
    'Remote',
    '2027-10-15',
    '12000 ETB/month',
    'A technology fellowship for graduates interested in innovation, software development, digital transformation, and solving practical problems.',
    'Recent graduates in Computer Science, Software Engineering, Information Technology, or related fields.',
    'Programming, Innovation, Problem Solving, Communication, Project Management',
    'https://www.linkedin.com/jobs/search/?keywords=technology%20fellowship&location=Africa',
    'https://www.linkedin.com/jobs/search/?keywords=technology%20fellowship&location=Africa'

    UNION ALL SELECT
    'Internship',
    'Frontend Developer Intern',
    'Digital Solutions Ethiopia',
    'Hawassa, Ethiopia',
    'Hybrid',
    '2027-07-20',
    '7000 ETB/month',
    'Develop responsive websites and user interfaces. Work with designers and backend developers to improve website functionality and user experience.',
    'Computer Science or related field students with basic frontend development experience.',
    'HTML, CSS, JavaScript, React, Bootstrap, Git, UI Design',
    'https://www.linkedin.com/jobs/search/?keywords=frontend%20developer%20intern&location=Ethiopia',
    'https://www.linkedin.com/jobs/search/?keywords=frontend%20developer%20intern&location=Ethiopia'

    UNION ALL SELECT
    'Internship',
    'Backend Developer Intern',
    'Awash Software Lab',
    'Addis Ababa, Ethiopia',
    'On-site',
    '2027-07-25',
    '9000 ETB/month',
    'Develop backend services, REST APIs, database queries, authentication systems, and server-side application features.',
    'Computer Science or Software Engineering students with basic programming experience.',
    'Node.js, Express, MySQL, SQL, REST API, JavaScript, Git',
    'https://www.linkedin.com/jobs/search/?keywords=backend%20developer%20intern&location=Ethiopia',
    'https://www.linkedin.com/jobs/search/?keywords=backend%20developer%20intern&location=Ethiopia'

    UNION ALL SELECT
    'Internship',
    'Data Science Intern',
    'Blue Nile Analytics',
    'Remote - Ethiopia',
    'Remote',
    '2027-08-01',
    '9000 ETB/month',
    'Clean datasets, analyze information, create charts, and assist with introductory machine learning projects.',
    'Computer Science, Statistics, Mathematics, or related field students.',
    'Python, Pandas, SQL, Statistics, Data Cleaning, Data Visualization, Machine Learning',
    'https://www.linkedin.com/jobs/search/?keywords=data%20science%20intern&location=Ethiopia',
    'https://www.linkedin.com/jobs/search/?keywords=data%20science%20intern&location=Ethiopia'

    UNION ALL SELECT
    'Scholarship',
    'STEM Excellence Scholarship',
    'Future Innovators Foundation',
    'Ethiopia',
    'Online',
    '2027-08-15',
    'Full or partial tuition',
    'Merit-based financial support for students studying science, technology, engineering, and mathematics.',
    'Undergraduate STEM students with strong academic results and a recommendation letter.',
    'STEM, Mathematics, Science, Engineering, Academic Writing, Research',
    'https://www.scholarshipportal.com/',
    'https://www.scholarshipportal.com/'

    UNION ALL SELECT
    'Training',
    'Python and Data Analysis Bootcamp',
    'Data Skills Ethiopia',
    'Online',
    'Remote',
    '2027-08-20',
    'Free',
    'Learn Python programming, data preparation, data analysis, and visualization through practical exercises.',
    'Beginner-friendly. Participants need a computer and internet connection.',
    'Python, Pandas, Jupyter Notebook, SQL, Data Analysis, Visualization',
    'https://www.coursera.org/courses?query=python%20data%20analysis',
    'https://www.coursera.org/courses?query=python%20data%20analysis'

) AS d

INNER JOIN categories c
    ON c.name = d.category_name

WHERE NOT EXISTS (
    SELECT 1
    FROM opportunities existing
    WHERE existing.title = d.title
      AND existing.organization = d.organization
);


-- 3. INSERT APPLICATION QUESTIONS

INSERT INTO opportunity_questions
(opportunity_id, sort_order, label, type, required, rule_note)

SELECT
    o.id,
    1,
    'Why are you interested in this opportunity?',
    'textarea',
    1,
    'Explain your motivation and career goals.'
FROM opportunities o
WHERE o.title = 'Software Development Intern'
AND o.organization = 'Ethio Telecom'
AND NOT EXISTS (
    SELECT 1
    FROM opportunity_questions q
    WHERE q.opportunity_id = o.id
      AND q.label = 'Why are you interested in this opportunity?'
);

INSERT INTO opportunity_questions
(opportunity_id, sort_order, label, type, required, rule_note)

SELECT
    o.id,
    2,
    'What programming languages do you know?',
    'text',
    1,
    'List your programming languages and experience.'
FROM opportunities o
WHERE o.title = 'Software Development Intern'
AND o.organization = 'Ethio Telecom'
AND NOT EXISTS (
    SELECT 1
    FROM opportunity_questions q
    WHERE q.opportunity_id = o.id
      AND q.label = 'What programming languages do you know?'
);


-- 4. DISPLAY ALL PUBLISHED OPPORTUNITIES

SELECT
    o.id,
    o.title,
    c.name AS category,
    o.organization,
    o.location,
    o.work_mode,
    o.deadline,
    o.stipend,
    o.skills,
    o.apply_url,
    o.status
FROM opportunities o
LEFT JOIN categories c ON c.id = o.category_id
WHERE o.status = 'published'
ORDER BY o.deadline ASC;


-- 5. TEST SEARCH USING PYTHON

SELECT
    o.id,
    o.title,
    c.name AS category,
    o.organization,
    o.location,
    o.description,
    o.skills,
    o.apply_url
FROM opportunities o
LEFT JOIN categories c ON c.id = o.category_id
WHERE o.status = 'published'
AND (
    o.title LIKE '%Python%'
    OR o.organization LIKE '%Python%'
    OR o.location LIKE '%Python%'
    OR o.description LIKE '%Python%'
    OR o.eligibility LIKE '%Python%'
    OR o.skills LIKE '%Python%'
)
ORDER BY o.deadline ASC;

-- =========================================================
-- END OF CLEAN CAMPUSHUB SAMPLE DATA
-- =========================================================