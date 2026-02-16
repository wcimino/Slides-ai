# Deck Assistant - Google Slides AI MVP

## Overview
A "Google Slides AI Deck Assistant" that allows users to iteratively edit presentations via AI-generated proposals. Single-user MVP with MockLLMProvider (no external AI APIs needed).

## Architecture
- **Frontend**: React (Vite) + TypeScript + TailwindCSS + Shadcn UI
- **Backend**: Node.js + TypeScript + Express
- **Database**: PostgreSQL (Neon) via Drizzle ORM
- **Routing**: wouter (frontend), Express (backend)
- **Google Integration**: googleapis npm package (OAuth2 + Slides API + Drive API)

## Project Structure
```
client/src/
  pages/
    connect-deck.tsx    - Main page: connect Google, create deck, list decks
    deck-editor.tsx     - 2-column editor: chat+commands (left), slides (right)
    agents.tsx          - Agent prompt management with versioning
  App.tsx               - Router setup

server/
  index.ts              - Express server entry point + seed
  routes.ts             - All API routes
  storage.ts            - DatabaseStorage with IStorage interface
  db.ts                 - Drizzle + pg pool
  seed.ts               - Seeds story_director and art_director agents
  services/
    google.ts           - Google OAuth, Slides API, Drive API integration
    llmProvider.ts      - LLMProvider interface + MockLLMProvider
    proposalEngine.ts   - Generates proposals using agent prompts + LLM

shared/
  schema.ts             - Drizzle schema: decks, slides, slide_versions, google_tokens, agents, agent_versions
```

## Key Features
- Google OAuth 3-legged flow for Slides API access
- Deck indexing: extracts slides, titles, text content
- Iterative proposal flow: command → preview → apply
- Per-slide actions: Propose, Apply, Revert, Lock/Unlock
- Version history with revert capability
- Agent prompt panel with versioning (story_director, art_director)
- MockLLMProvider returns deterministic proposals based on instruction keywords

## Database Tables
- decks, slides, slide_versions, google_tokens, agents, agent_versions

## Environment Variables Required
- DATABASE_URL (auto-provided by Replit)
- SESSION_SECRET (configured)
- GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI (for Google integration)

## Recent Changes
- 2026-02-16: Initial MVP build - full backend + frontend
