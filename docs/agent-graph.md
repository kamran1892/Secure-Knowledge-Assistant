# LangGraph agent

```mermaid
flowchart TD
  startNode[Start] --> route[Route: strip identity claims]
  route --> retrieve[Retrieve allowed chunks]
  retrieve --> grade[Grade relevance]
  grade -->|weak and no rewrite yet| rewrite[Rewrite query once]
  rewrite --> retrieve
  grade -->|relevant| generate[Generate with citations]
  grade -->|nothing useful| refuse["I don't know."]
  generate --> endNode[End]
  refuse --> endNode
```

Team is resolved from the API key before this graph runs. Retrieval never sees another team's documents.
