# API de Livros - Node.js

API REST completa para gerenciamento de livros com autenticação JWT, relacionamentos e queries avançadas.

## Tecnologias

- **Node.js** + **Express** — servidor HTTP
- **SQLite** (better-sqlite3) — banco de dados persistente
- **JWT** (jsonwebtoken) — autenticação segura
- **Bcrypt** (bcryptjs) — hash de senhas
- **dotenv** — variáveis de ambiente
- **CORS** — liberação de acesso cross-origin
- **Nodemon** — reinício automático em desenvolvimento

## Pré-requisitos

- Node.js >= 14
- npm

## Instalação

```bash
# 1. Clonar o repositório
git clone <url-do-repositorio>
cd api-livros

# 2. Instalar dependências
npm install

# 3. Configurar variáveis de ambiente
cp .env.example .env
# Edite o .env com suas configurações (especialmente JWT_SECRET)

# 4. Iniciar servidor
npm start        # produção
npm run dev      # desenvolvimento (com nodemon)
```

Servidor disponível em: `http://localhost:3000`

## Estrutura do Banco de Dados

### Tabela: `generos`
| Campo      | Tipo         | Descrição         |
|------------|--------------|-------------------|
| id         | INTEGER PK   | Identificador     |
| nome       | VARCHAR(50)  | Nome do gênero    |
| descricao  | TEXT         | Descrição         |
| created_at | TIMESTAMP    | Data de criação   |

### Tabela: `livros`
| Campo      | Tipo         | Descrição                     |
|------------|--------------|-------------------------------|
| id         | INTEGER PK   | Identificador                 |
| titulo     | VARCHAR(200) | Título do livro               |
| autor      | VARCHAR(100) | Autor                         |
| ano        | INTEGER      | Ano de publicação             |
| genero_id  | INTEGER FK   | Referência para `generos(id)` |
| quantidade | INTEGER      | Quantidade em estoque         |
| created_at | TIMESTAMP    | Data de criação               |

### Tabela: `usuarios`
| Campo      | Tipo         | Descrição               |
|------------|--------------|-------------------------|
| id         | INTEGER PK   | Identificador           |
| nome       | VARCHAR(100) | Nome completo           |
| email      | VARCHAR(100) | Email único (login)     |
| senha      | VARCHAR(255) | Hash bcrypt             |
| role       | VARCHAR(20)  | Papel: user / admin     |
| created_at | TIMESTAMP    | Data de criação         |

## Endpoints

### Geral

#### `GET /`
Retorna status da API e lista de endpoints.

---

### Autenticação

#### `POST /auth/register` — Cadastrar usuário
```json
// Body
{
  "nome": "João Silva",
  "email": "joao@email.com",
  "senha": "senha123"
}

// Resposta 201 Created
{
  "mensagem": "Usuário criado com sucesso",
  "token": "eyJhbGci...",
  "usuario": { "id": 1, "nome": "João Silva", "email": "joao@email.com" }
}
```

#### `POST /auth/login` — Autenticar usuário
```json
// Body
{ "email": "joao@email.com", "senha": "senha123" }

// Resposta 200 OK
{
  "mensagem": "Login realizado com sucesso",
  "token": "eyJhbGci...",
  "usuario": { "id": 1, "nome": "João Silva", "email": "joao@email.com", "role": "user" }
}
```

> Guarde o **token** retornado e use no header `Authorization: Bearer <token>` nas rotas protegidas.

---

### Gêneros

#### `GET /generos` — Listar todos (público)
```
GET http://localhost:3000/generos
200 OK → [ { "id": 1, "nome": "Romance", ... }, ... ]
```

#### `GET /generos/:id` — Buscar por ID com livros (público)
```
GET http://localhost:3000/generos/1
200 OK → { "id": 1, "nome": "Romance", ..., "livros": [...] }
404 Not Found → { "erro": "Gênero não encontrado" }
```

#### `POST /generos` — Criar (🔒 autenticado)
```json
// Header: Authorization: Bearer <token>
// Body
{ "nome": "Policial", "descricao": "Investigações e detetives" }
// Resposta 201 Created
```

#### `PUT /generos/:id` — Atualizar (🔒 autenticado)
```json
// Header: Authorization: Bearer <token>
// Body
{ "nome": "Policial", "descricao": "Novo texto" }
// Resposta 200 OK
```

#### `DELETE /generos/:id` — Deletar (🔒 autenticado)
```
// Header: Authorization: Bearer <token>
// Resposta 204 No Content
// Erro: 400 se gênero tiver livros vinculados
```

---

### Livros

#### `GET /livros` — Listar com filtros, ordenação e paginação (público)

**Query parameters:**

| Parâmetro  | Tipo   | Descrição                                              |
|------------|--------|--------------------------------------------------------|
| `titulo`   | string | Filtro parcial no título                               |
| `autor`    | string | Filtro parcial no autor                                |
| `genero_id`| number | Filtrar por ID do gênero                               |
| `ano_min`  | number | Ano mínimo de publicação                               |
| `ano_max`  | number | Ano máximo de publicação                               |
| `ordem`    | string | Campo para ordenar: `titulo`, `autor`, `ano`, `quantidade` |
| `direcao`  | string | `asc` (padrão) ou `desc`                               |
| `pagina`   | number | Página atual (padrão: 1)                               |
| `limite`   | number | Itens por página, máx 100 (padrão: 10)                 |

**Exemplos:**
```
GET /livros
GET /livros?genero_id=2
GET /livros?autor=Orwell
GET /livros?titulo=harry&ordem=ano&direcao=desc
GET /livros?ano_min=1900&ano_max=1999&pagina=1&limite=5
```

**Resposta 200 OK:**
```json
{
  "dados": [
    {
      "id": 1,
      "titulo": "Dom Casmurro",
      "autor": "Machado de Assis",
      "ano": 1899,
      "quantidade": 5,
      "created_at": "...",
      "genero": { "id": 1, "nome": "Romance", "descricao": "..." }
    }
  ],
  "paginacao": {
    "pagina_atual": 1,
    "itens_por_pagina": 10,
    "total_itens": 22,
    "total_paginas": 3
  }
}
```

#### `GET /livros/:id` — Buscar por ID (público)
```
GET http://localhost:3000/livros/1
200 OK → { livro com dados do gênero }
404 Not Found → { "erro": "Livro não encontrado" }
```

#### `POST /livros` — Criar (🔒 autenticado)
```json
// Header: Authorization: Bearer <token>
// Body
{
  "titulo": "Novo Livro",
  "autor": "Autor Teste",
  "ano": 2024,
  "genero_id": 1,
  "quantidade": 5
}
// Resposta 201 Created → livro com dados do gênero
```

#### `PUT /livros/:id` — Atualizar (🔒 autenticado)
```json
// Header: Authorization: Bearer <token>
// Body (todos os campos obrigatórios)
{
  "titulo": "Título Atualizado",
  "autor": "Autor",
  "ano": 2024,
  "genero_id": 2,
  "quantidade": 10
}
// Resposta 200 OK
```

#### `DELETE /livros/:id` — Deletar (🔒 autenticado)
```
// Header: Authorization: Bearer <token>
// Resposta 204 No Content
```

---

## Status Codes

| Código | Significado          | Quando ocorre                        |
|--------|----------------------|--------------------------------------|
| 200    | OK                   | GET, PUT bem-sucedidos               |
| 201    | Created              | POST criou recurso                   |
| 204    | No Content           | DELETE bem-sucedido                  |
| 400    | Bad Request          | Dados inválidos / campos faltando    |
| 401    | Unauthorized         | Token ausente, inválido ou expirado  |
| 404    | Not Found            | Recurso não encontrado               |
| 500    | Internal Server Error| Erro no servidor                     |

## Autenticação JWT

Rotas protegidas (POST, PUT, DELETE) requerem token no header:
```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

No Postman:
1. Faça `POST /auth/login` e copie o token da resposta
2. Na requisição protegida → aba **Authorization**
3. Type: **Bearer Token**
4. Cole o token no campo

## Autor

**Raul** — Projeto Final - Disciplina de Node.js
