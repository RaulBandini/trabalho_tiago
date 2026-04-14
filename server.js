require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'chave_secreta_padrao_troque_em_producao';

app.use(cors());
app.use(express.json());

// =============================================
// MIDDLEWARE DE AUTENTICAÇÃO JWT
// =============================================
function autenticar(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) {
    return res.status(401).json({ erro: 'Token não fornecido' });
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || !/^Bearer$/i.test(parts[0])) {
    return res.status(401).json({ erro: 'Token mal formatado. Use: Bearer <token>' });
  }

  const token = parts[1];
  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(401).json({ erro: 'Token inválido ou expirado' });
    }
    req.userId    = decoded.userId;
    req.userEmail = decoded.email;
    req.userRole  = decoded.role;
    next();
  });
}

// =============================================
// ROTA INICIAL
// =============================================
app.get('/', (req, res) => {
  res.json({
    mensagem: 'API de Livros funcionando!',
    versao: '2.0.0',
    endpoints: {
      auth:    ['POST /auth/register', 'POST /auth/login'],
      generos: ['GET /generos', 'GET /generos/:id', 'POST /generos', 'PUT /generos/:id', 'DELETE /generos/:id'],
      livros:  ['GET /livros', 'GET /livros/:id', 'POST /livros', 'PUT /livros/:id', 'DELETE /livros/:id'],
    },
  });
});

// =============================================
// AUTENTICAÇÃO
// =============================================

// POST /auth/register — cadastrar novo usuário
app.post('/auth/register', async (req, res) => {
  try {
    const { nome, email, senha } = req.body;

    if (!nome || !email || !senha) {
      return res.status(400).json({ erro: 'Campos obrigatórios: nome, email, senha' });
    }
    if (senha.length < 6) {
      return res.status(400).json({ erro: 'Senha deve ter no mínimo 6 caracteres' });
    }

    const usuarioExiste = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email);
    if (usuarioExiste) {
      return res.status(400).json({ erro: 'Email já cadastrado' });
    }

    const salt      = await bcrypt.genSalt(10);
    const senhaHash = await bcrypt.hash(senha, salt);

    const result = db.prepare(
      'INSERT INTO usuarios (nome, email, senha) VALUES (?, ?, ?)'
    ).run(nome, email, senhaHash);

    const userId = result.lastInsertRowid;
    const token  = jwt.sign({ userId, email }, JWT_SECRET, { expiresIn: '24h' });

    res.status(201).json({
      mensagem: 'Usuário criado com sucesso',
      token,
      usuario: { id: userId, nome, email },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: 'Erro ao criar usuário' });
  }
});

// POST /auth/login — autenticar usuário
app.post('/auth/login', async (req, res) => {
  try {
    const { email, senha } = req.body;

    if (!email || !senha) {
      return res.status(400).json({ erro: 'Email e senha são obrigatórios' });
    }

    const usuario = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
    if (!usuario) {
      return res.status(401).json({ erro: 'Email ou senha incorretos' });
    }

    const senhaCorreta = await bcrypt.compare(senha, usuario.senha);
    if (!senhaCorreta) {
      return res.status(401).json({ erro: 'Email ou senha incorretos' });
    }

    const token = jwt.sign(
      { userId: usuario.id, email: usuario.email, role: usuario.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      mensagem: 'Login realizado com sucesso',
      token,
      usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, role: usuario.role },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: 'Erro no login' });
  }
});

// =============================================
// GÊNEROS
// =============================================

// GET /generos — listar todos (público)
app.get('/generos', (req, res) => {
  try {
    const generos = db.prepare('SELECT * FROM generos ORDER BY nome').all();
    res.json(generos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: 'Erro ao buscar gêneros' });
  }
});

// GET /generos/:id — buscar por ID com seus livros (público)
app.get('/generos/:id', (req, res) => {
  try {
    const id     = parseInt(req.params.id);
    const genero = db.prepare('SELECT * FROM generos WHERE id = ?').get(id);

    if (!genero) {
      return res.status(404).json({ erro: 'Gênero não encontrado' });
    }

    const livros = db.prepare(
      'SELECT id, titulo, autor, ano, quantidade FROM livros WHERE genero_id = ? ORDER BY titulo'
    ).all(id);

    res.json({ ...genero, livros });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: 'Erro ao buscar gênero' });
  }
});

// POST /generos — criar (protegido)
app.post('/generos', autenticar, (req, res) => {
  try {
    const { nome, descricao } = req.body;

    if (!nome) {
      return res.status(400).json({ erro: 'Nome é obrigatório' });
    }

    const result = db.prepare(
      'INSERT INTO generos (nome, descricao) VALUES (?, ?)'
    ).run(nome, descricao || null);

    const genero = db.prepare('SELECT * FROM generos WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(genero);
  } catch (error) {
    console.error(error);
    if (error.message.includes('UNIQUE')) {
      return res.status(400).json({ erro: 'Gênero com esse nome já existe' });
    }
    res.status(500).json({ erro: 'Erro ao criar gênero' });
  }
});

// PUT /generos/:id — atualizar (protegido)
app.put('/generos/:id', autenticar, (req, res) => {
  try {
    const id            = parseInt(req.params.id);
    const { nome, descricao } = req.body;

    if (!nome) {
      return res.status(400).json({ erro: 'Nome é obrigatório' });
    }

    const generoExiste = db.prepare('SELECT id FROM generos WHERE id = ?').get(id);
    if (!generoExiste) {
      return res.status(404).json({ erro: 'Gênero não encontrado' });
    }

    db.prepare(
      'UPDATE generos SET nome = ?, descricao = ? WHERE id = ?'
    ).run(nome, descricao || null, id);

    res.json(db.prepare('SELECT * FROM generos WHERE id = ?').get(id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: 'Erro ao atualizar gênero' });
  }
});

// DELETE /generos/:id — deletar (protegido, valida livros vinculados)
app.delete('/generos/:id', autenticar, (req, res) => {
  try {
    const id = parseInt(req.params.id);

    const generoExiste = db.prepare('SELECT id FROM generos WHERE id = ?').get(id);
    if (!generoExiste) {
      return res.status(404).json({ erro: 'Gênero não encontrado' });
    }

    const { total } = db.prepare(
      'SELECT COUNT(*) as total FROM livros WHERE genero_id = ?'
    ).get(id);

    if (total > 0) {
      return res.status(400).json({
        erro: `Não é possível deletar. Gênero possui ${total} livro(s) vinculado(s)`,
      });
    }

    db.prepare('DELETE FROM generos WHERE id = ?').run(id);
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: 'Erro ao deletar gênero' });
  }
});

// =============================================
// LIVROS
// =============================================

// GET /livros — listar com filtros, ordenação e paginação (público)
// Query params: titulo, autor, genero_id, ano_min, ano_max, ordem, direcao, pagina, limite
app.get('/livros', (req, res) => {
  try {
    const {
      titulo, autor, genero_id, ano_min, ano_max,
      ordem    = 'titulo',
      direcao  = 'asc',
      pagina   = 1,
      limite   = 10,
    } = req.query;

    let whereClause = 'WHERE 1=1';
    const whereParams = [];

    if (titulo) {
      whereClause += ' AND l.titulo LIKE ?';
      whereParams.push(`%${titulo}%`);
    }
    if (autor) {
      whereClause += ' AND l.autor LIKE ?';
      whereParams.push(`%${autor}%`);
    }
    if (genero_id) {
      whereClause += ' AND l.genero_id = ?';
      whereParams.push(parseInt(genero_id));
    }
    if (ano_min) {
      whereClause += ' AND l.ano >= ?';
      whereParams.push(parseInt(ano_min));
    }
    if (ano_max) {
      whereClause += ' AND l.ano <= ?';
      whereParams.push(parseInt(ano_max));
    }

    // Contar total ANTES de paginar
    const countSql = `
      SELECT COUNT(*) as total
      FROM livros l
      INNER JOIN generos g ON l.genero_id = g.id
      ${whereClause}
    `;
    const { total } = db.prepare(countSql).get(...whereParams);

    // Ordenação com whitelist para evitar SQL Injection
    const camposValidos = ['titulo', 'autor', 'ano', 'quantidade', 'created_at'];
    const campoOrdem    = camposValidos.includes(ordem) ? ordem : 'titulo';
    const direcaoOrdem  = direcao === 'desc' ? 'DESC' : 'ASC';

    // Paginação
    const limiteNum = Math.min(Math.max(parseInt(limite) || 10, 1), 100);
    const paginaNum = Math.max(parseInt(pagina) || 1, 1);
    const offset    = (paginaNum - 1) * limiteNum;

    const mainSql = `
      SELECT l.id, l.titulo, l.autor, l.ano, l.quantidade, l.created_at,
             g.id AS genero_id, g.nome AS genero_nome, g.descricao AS genero_descricao
      FROM livros l
      INNER JOIN generos g ON l.genero_id = g.id
      ${whereClause}
      ORDER BY l.${campoOrdem} ${direcaoOrdem}
      LIMIT ? OFFSET ?
    `;

    const livros = db.prepare(mainSql).all(...whereParams, limiteNum, offset);

    const dados = livros.map(l => ({
      id:         l.id,
      titulo:     l.titulo,
      autor:      l.autor,
      ano:        l.ano,
      quantidade: l.quantidade,
      created_at: l.created_at,
      genero: {
        id:        l.genero_id,
        nome:      l.genero_nome,
        descricao: l.genero_descricao,
      },
    }));

    res.json({
      dados,
      paginacao: {
        pagina_atual:    paginaNum,
        itens_por_pagina: limiteNum,
        total_itens:     total,
        total_paginas:   Math.ceil(total / limiteNum),
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: 'Erro ao buscar livros' });
  }
});

// GET /livros/:id — buscar por ID com dados do gênero via JOIN (público)
app.get('/livros/:id', (req, res) => {
  try {
    const id   = parseInt(req.params.id);
    const livro = db.prepare(`
      SELECT l.id, l.titulo, l.autor, l.ano, l.quantidade, l.created_at,
             g.id AS genero_id, g.nome AS genero_nome, g.descricao AS genero_descricao
      FROM livros l
      INNER JOIN generos g ON l.genero_id = g.id
      WHERE l.id = ?
    `).get(id);

    if (!livro) {
      return res.status(404).json({ erro: 'Livro não encontrado' });
    }

    res.json({
      id:         livro.id,
      titulo:     livro.titulo,
      autor:      livro.autor,
      ano:        livro.ano,
      quantidade: livro.quantidade,
      created_at: livro.created_at,
      genero: {
        id:        livro.genero_id,
        nome:      livro.genero_nome,
        descricao: livro.genero_descricao,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: 'Erro ao buscar livro' });
  }
});

// POST /livros — criar (protegido)
app.post('/livros', autenticar, (req, res) => {
  try {
    const { titulo, autor, ano, genero_id, quantidade = 0 } = req.body;

    if (!titulo || !autor || !ano || !genero_id) {
      return res.status(400).json({ erro: 'Campos obrigatórios: titulo, autor, ano, genero_id' });
    }
    if (typeof ano !== 'number' || ano < 1000 || ano > new Date().getFullYear() + 5) {
      return res.status(400).json({ erro: `Ano inválido. Use entre 1000 e ${new Date().getFullYear() + 5}` });
    }
    if (typeof quantidade !== 'number' || quantidade < 0) {
      return res.status(400).json({ erro: 'Quantidade deve ser um número não negativo' });
    }

    const generoExiste = db.prepare('SELECT id FROM generos WHERE id = ?').get(genero_id);
    if (!generoExiste) {
      return res.status(400).json({ erro: 'Gênero não existe' });
    }

    const result = db.prepare(
      'INSERT INTO livros (titulo, autor, ano, genero_id, quantidade) VALUES (?, ?, ?, ?, ?)'
    ).run(titulo, autor, ano, genero_id, quantidade);

    const livroCriado = db.prepare(`
      SELECT l.id, l.titulo, l.autor, l.ano, l.quantidade, l.created_at,
             g.id AS genero_id, g.nome AS genero_nome, g.descricao AS genero_descricao
      FROM livros l
      INNER JOIN generos g ON l.genero_id = g.id
      WHERE l.id = ?
    `).get(result.lastInsertRowid);

    res.status(201).json({
      id:         livroCriado.id,
      titulo:     livroCriado.titulo,
      autor:      livroCriado.autor,
      ano:        livroCriado.ano,
      quantidade: livroCriado.quantidade,
      created_at: livroCriado.created_at,
      genero: {
        id:        livroCriado.genero_id,
        nome:      livroCriado.genero_nome,
        descricao: livroCriado.genero_descricao,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: 'Erro ao criar livro' });
  }
});

// PUT /livros/:id — atualizar completo (protegido)
app.put('/livros/:id', autenticar, (req, res) => {
  try {
    const id                                  = parseInt(req.params.id);
    const { titulo, autor, ano, genero_id, quantidade } = req.body;

    const livroExiste = db.prepare('SELECT id FROM livros WHERE id = ?').get(id);
    if (!livroExiste) {
      return res.status(404).json({ erro: 'Livro não encontrado' });
    }

    if (!titulo || !autor || !ano || !genero_id) {
      return res.status(400).json({ erro: 'Campos obrigatórios: titulo, autor, ano, genero_id' });
    }
    if (typeof ano !== 'number' || ano < 1000 || ano > new Date().getFullYear() + 5) {
      return res.status(400).json({ erro: `Ano inválido. Use entre 1000 e ${new Date().getFullYear() + 5}` });
    }
    if (quantidade !== undefined && (typeof quantidade !== 'number' || quantidade < 0)) {
      return res.status(400).json({ erro: 'Quantidade deve ser um número não negativo' });
    }

    const generoExiste = db.prepare('SELECT id FROM generos WHERE id = ?').get(genero_id);
    if (!generoExiste) {
      return res.status(400).json({ erro: 'Gênero não existe' });
    }

    db.prepare(
      'UPDATE livros SET titulo = ?, autor = ?, ano = ?, genero_id = ?, quantidade = ? WHERE id = ?'
    ).run(titulo, autor, ano, genero_id, quantidade ?? 0, id);

    const livroAtualizado = db.prepare(`
      SELECT l.id, l.titulo, l.autor, l.ano, l.quantidade, l.created_at,
             g.id AS genero_id, g.nome AS genero_nome, g.descricao AS genero_descricao
      FROM livros l
      INNER JOIN generos g ON l.genero_id = g.id
      WHERE l.id = ?
    `).get(id);

    res.json({
      id:         livroAtualizado.id,
      titulo:     livroAtualizado.titulo,
      autor:      livroAtualizado.autor,
      ano:        livroAtualizado.ano,
      quantidade: livroAtualizado.quantidade,
      created_at: livroAtualizado.created_at,
      genero: {
        id:        livroAtualizado.genero_id,
        nome:      livroAtualizado.genero_nome,
        descricao: livroAtualizado.genero_descricao,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: 'Erro ao atualizar livro' });
  }
});

// DELETE /livros/:id — deletar (protegido)
app.delete('/livros/:id', autenticar, (req, res) => {
  try {
    const id = parseInt(req.params.id);

    const livroExiste = db.prepare('SELECT id FROM livros WHERE id = ?').get(id);
    if (!livroExiste) {
      return res.status(404).json({ erro: 'Livro não encontrado' });
    }

    db.prepare('DELETE FROM livros WHERE id = ?').run(id);
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ erro: 'Erro ao deletar livro' });
  }
});

// =============================================
// INICIAR SERVIDOR
// =============================================
app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
