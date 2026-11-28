CREATE DATABASE IF NOT EXISTS miu CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE miu;

CREATE TABLE IF NOT EXISTS threads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  bumped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  is_locked TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS posts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  thread_id INT NOT NULL,
  is_op TINYINT(1) NOT NULL DEFAULT 0,
  author_name VARCHAR(40) NOT NULL DEFAULT 'Anonim',
  content TEXT NOT NULL,
  content_original TEXT NOT NULL,
  image_url VARCHAR(500) DEFAULT NULL,
  ip_hash CHAR(64) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (thread_id) REFERENCES threads(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS filters (
  id INT AUTO_INCREMENT PRIMARY KEY,
  word VARCHAR(190) NOT NULL,
  language VARCHAR(8) NOT NULL DEFAULT 'xx',
  severity TINYINT NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_word_lang (word, language)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  input_text TEXT NOT NULL,
  output_text TEXT NOT NULL,
  matches_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO filters (word, language, severity) VALUES
('amk','tr',3),('aq','tr',2),('orospu','tr',3),('siktir','tr',3),('piç','tr',2),
('fuck','en',3),('shit','en',2),('bitch','en',3),('asshole','en',3),('damn','en',1),
('scheiße','de',3),('arschloch','de',3),('merde','fr',2),('connard','fr',3),
('mierda','es',3),('puta','es',3),('блядь','ru',3),('хуй','ru',3),
('كس','ar',3),('شرموط','ar',3),('クソ','ja',2),('死ね','ja',3);