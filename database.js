const Database = require('better-sqlite3');

const db = new Database('./livros.db');

// Habilitar Foreign Keys (obrigatório no SQLite)
db.exec('PRAGMA foreign_keys = ON');

// 1. Criar tabela generos PRIMEIRO (referenciada por livros)
db.exec(`
  CREATE TABLE IF NOT EXISTS generos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome VARCHAR(50) NOT NULL UNIQUE,
    descricao TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )
`);

// 2. Criar tabela livros com FK para generos
db.exec(`
  CREATE TABLE IF NOT EXISTS livros (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo VARCHAR(200) NOT NULL,
    autor VARCHAR(100) NOT NULL,
    ano INTEGER NOT NULL,
    genero_id INTEGER NOT NULL,
    quantidade INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (genero_id) REFERENCES generos(id) ON DELETE RESTRICT ON UPDATE CASCADE
  )
`);

// 3. Criar tabela de usuarios para autenticação JWT
db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    senha VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )
`);

// Índice no email para buscas rápidas
db.exec('CREATE INDEX IF NOT EXISTS idx_email ON usuarios(email)');

// Seed inicial de dados
const totalGeneros = db.prepare('SELECT COUNT(*) as total FROM generos').get();

if (totalGeneros.total === 0) {
  // Inserir gêneros
  const stmtGenero = db.prepare('INSERT INTO generos (nome, descricao) VALUES (?, ?)');
  const generos = [
    ['Romance',          'Narrativas focadas em relacionamentos e sentimentos humanos'],
    ['Fantasia',         'Mundos mágicos, criaturas e elementos sobrenaturais'],
    ['Ficção Científica','Ciência, tecnologia e especulação sobre o futuro'],
    ['Satírico',         'Crítica social e política através do humor e ironia'],
    ['Infantil',         'Livros voltados para crianças e jovens leitores'],
    ['Terror',           'Suspense, medo e elementos de horror'],
    ['Biografia',        'Histórias de vida de pessoas reais'],
    ['Suspense',         'Mistérios, tramas e narrativas tensas'],
  ];
  generos.forEach(g => stmtGenero.run(g[0], g[1]));

  // Inserir 22 livros (mínimo 20 exigido)
  const stmtLivro = db.prepare(
    'INSERT INTO livros (titulo, autor, ano, genero_id, quantidade) VALUES (?, ?, ?, ?, ?)'
  );
  const livros = [
    // Romance (genero_id = 1)
    ['Dom Casmurro',                       'Machado de Assis',           1899, 1,  5],
    ['Memórias Póstumas de Brás Cubas',    'Machado de Assis',           1881, 1,  3],
    ['Senhora',                            'José de Alencar',            1875, 1,  2],
    ['Capitães da Areia',                  'Jorge Amado',                1937, 1,  4],
    ['A Menina que Roubava Livros',        'Markus Zusak',               2005, 1,  7],
    ['Cem Anos de Solidão',               'Gabriel García Márquez',      1967, 1,  4],
    // Fantasia (genero_id = 2)
    ['O Hobbit',                           'J.R.R. Tolkien',             1937, 2,  8],
    ['Harry Potter e a Pedra Filosofal',   'J.K. Rowling',               1997, 2, 10],
    ['Percy Jackson e o Ladrão de Raios',  'Rick Riordan',               2005, 2,  9],
    ['O Senhor dos Anéis',                 'J.R.R. Tolkien',             1954, 2,  7],
    ['O Nome do Vento',                    'Patrick Rothfuss',           2007, 2,  5],
    // Ficção Científica (genero_id = 3)
    ['1984',                               'George Orwell',              1949, 3,  6],
    ['Admirável Mundo Novo',               'Aldous Huxley',              1932, 3,  5],
    ['Fahrenheit 451',                     'Ray Bradbury',               1953, 3,  4],
    // Satírico (genero_id = 4)
    ['A Revolução dos Bichos',             'George Orwell',              1945, 4,  7],
    // Infantil (genero_id = 5)
    ['O Pequeno Príncipe',                 'Antoine de Saint-Exupéry',   1943, 5, 12],
    // Terror (genero_id = 6)
    ['It - A Coisa',                       'Stephen King',               1986, 6,  6],
    ['O Iluminado',                        'Stephen King',               1977, 6,  5],
    // Biografia (genero_id = 7)
    ['Steve Jobs',                         'Walter Isaacson',            2011, 7,  4],
    ['O Diário de Anne Frank',             'Anne Frank',                 1947, 7,  8],
    // Suspense (genero_id = 8)
    ['Da Vinci Code',                      'Dan Brown',                  2003, 8,  9],
    ['Garota Exemplar',                    'Gillian Flynn',              2012, 8,  6],
  ];
  livros.forEach(l => stmtLivro.run(...l));

  console.log('✅ Dados iniciais inseridos! (8 gêneros, 22 livros)');
}

console.log('✅ Banco de dados conectado!');

module.exports = db;
