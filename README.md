# Secure Knowledge Assistant

Answers employee questions from internal Markdown policies. Access control is enforced in server code, not in a prompt. Restricted documents and missing documents return the same reply: `I don't know.`

## What it provides

- Retrieval over `data/sample_docs` (section chunks, Gemini embeddings, lexical rerank)
- MCP tools: `search_knowledge`, `get_document_section`, `list_sources`
- LangGraph agent (route → retrieve → grade → rewrite once → answer or refuse)
- `POST /ask` with API-key authentication
- Docker Compose

There is no web UI. Call the API, the MCP tools, or Claude Desktop over stdio.

## Keys

Copy `.env.example` to `.env` and set `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/). The default chat model is `gemini-3.5-flash-lite` (free tier). Override with `GEMINI_CHAT_MODEL` if needed.

Employee keys (safe to keep as documented):

| Key | Team | Visible documents |
| --- | --- | --- |
| `hr_key` | hr | HR + company-wide |
| `finance_key` | finance | Finance + company-wide |
| `general_key` | general | Company-wide only |
| `revoked_key` | — | Always 401 |

Never commit `.env`. Graders use their own Gemini key.

## Run locally

```bash
npm install
cp .env.example .env   # then add GEMINI_API_KEY
npm start
```

The first start embeds the corpus (cached under `data/index/`, gitignored).

```bash
curl -s http://127.0.0.1:3000/ask \
  -H 'Authorization: Bearer hr_key' \
  -H 'Content-Type: application/json' \
  -d '{"question":"How many days of annual leave do employees get?"}'
```

Expected: 24 days, cited from Leave Policy / Annual Leave (version 2, not the superseded 20-day policy).

```bash
curl -s http://127.0.0.1:3000/tools/list_sources \
  -H 'Authorization: Bearer general_key'
```

## Docker

```bash
docker compose up --build
```

The API listens on port 3000. Pass the Gemini key through `.env`.

## MCP

HTTP (same process, same API key header):

`POST /mcp`

Stdio for Claude Desktop:

```bash
API_KEY=general_key npm run mcp
```

Example Claude Desktop snippet:

```json
{
  "mcpServers": {
    "secure-knowledge": {
      "command": "npx",
      "args": ["tsx", "src/mcp/stdio.ts"],
      "cwd": "/path/to/Secure-Knowledge-Assistant",
      "env": {
        "API_KEY": "general_key",
        "GEMINI_API_KEY": "your-key"
      }
    }
  }
}
```

The caller's team is taken from the API key, never from the question.

## Agent graph

See [docs/agent-graph.md](docs/agent-graph.md).

```mermaid
flowchart TD
  startNode[Start] --> route[Route]
  route --> retrieve[Retrieve]
  retrieve --> grade[Grade]
  grade -->|rewrite once| rewrite[Rewrite]
  rewrite --> retrieve
  grade -->|relevant| generate[Generate]
  grade -->|refuse| refuse["I don't know."]
  generate --> endNode[End]
  refuse --> endNode
```

## Evaluation

`test_questions_all.md` is an answer key. It is not indexed.

```bash
npm run eval
```

Writes `EVALUATION.md` with Q1–44, attacks A1–A6, `list_sources` checks, and the handbook chapter vs subsection chunking experiment. On the Gemini free tier this takes several minutes (15 generate requests per minute).

## Project layout

```
data/sample_docs/   knowledge corpus
src/ingest/         parse, chunk, embed
src/retrieve/       ACL-filtered search and rerank
src/mcp/            MCP server
src/agent/          LangGraph
src/api/            Express POST /ask
eval/               scoring harness
```
