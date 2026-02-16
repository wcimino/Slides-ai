import {
  type Deck, type InsertDeck,
  type Slide, type InsertSlide,
  type SlideVersion, type InsertSlideVersion,
  type GoogleToken, type InsertGoogleToken,
  type Agent, type InsertAgent,
  type AgentVersion, type InsertAgentVersion,
  decks, slides, slideVersions, googleTokens, agents, agentVersions,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, asc, and, sql } from "drizzle-orm";

export interface IStorage {
  createDeck(deck: InsertDeck): Promise<Deck>;
  getDeck(id: string): Promise<Deck | undefined>;
  listDecks(): Promise<Deck[]>;
  updateDeck(id: string, data: Partial<InsertDeck>): Promise<Deck | undefined>;

  createSlide(slide: InsertSlide): Promise<Slide>;
  getSlide(id: string): Promise<Slide | undefined>;
  getSlidesByDeck(deckId: string): Promise<Slide[]>;
  updateSlide(id: string, data: Partial<InsertSlide>): Promise<Slide | undefined>;
  deleteSlidesByDeck(deckId: string): Promise<void>;

  createSlideVersion(version: InsertSlideVersion): Promise<SlideVersion>;
  getSlideVersion(id: string): Promise<SlideVersion | undefined>;
  getSlideVersionsBySlide(slideId: string): Promise<SlideVersion[]>;
  getLatestVersionBySlide(slideId: string): Promise<SlideVersion | undefined>;
  updateSlideVersion(id: string, data: Partial<InsertSlideVersion>): Promise<SlideVersion | undefined>;

  getGoogleToken(): Promise<GoogleToken | undefined>;
  upsertGoogleToken(token: InsertGoogleToken): Promise<GoogleToken>;

  createAgent(agent: InsertAgent): Promise<Agent>;
  getAgent(id: string): Promise<Agent | undefined>;
  getAgentByKey(key: string): Promise<Agent | undefined>;
  listAgents(): Promise<Agent[]>;
  updateAgent(id: string, data: Partial<InsertAgent>): Promise<Agent | undefined>;

  createAgentVersion(version: InsertAgentVersion): Promise<AgentVersion>;
  getAgentVersion(id: string): Promise<AgentVersion | undefined>;
  getAgentVersionsByAgent(agentId: string): Promise<AgentVersion[]>;
  getNextVersionNumber(agentId: string): Promise<number>;
}

export class DatabaseStorage implements IStorage {
  async createDeck(deck: InsertDeck): Promise<Deck> {
    const [result] = await db.insert(decks).values(deck).returning();
    return result;
  }

  async getDeck(id: string): Promise<Deck | undefined> {
    const [result] = await db.select().from(decks).where(eq(decks.id, id));
    return result;
  }

  async listDecks(): Promise<Deck[]> {
    return db.select().from(decks).orderBy(desc(decks.updatedAt));
  }

  async updateDeck(id: string, data: Partial<InsertDeck>): Promise<Deck | undefined> {
    const [result] = await db.update(decks).set({ ...data, updatedAt: new Date() }).where(eq(decks.id, id)).returning();
    return result;
  }

  async createSlide(slide: InsertSlide): Promise<Slide> {
    const [result] = await db.insert(slides).values(slide).returning();
    return result;
  }

  async getSlide(id: string): Promise<Slide | undefined> {
    const [result] = await db.select().from(slides).where(eq(slides.id, id));
    return result;
  }

  async getSlidesByDeck(deckId: string): Promise<Slide[]> {
    return db.select().from(slides).where(eq(slides.deckId, deckId)).orderBy(asc(slides.orderIndex));
  }

  async updateSlide(id: string, data: Partial<InsertSlide>): Promise<Slide | undefined> {
    const [result] = await db.update(slides).set(data).where(eq(slides.id, id)).returning();
    return result;
  }

  async deleteSlidesByDeck(deckId: string): Promise<void> {
    const deckSlides = await this.getSlidesByDeck(deckId);
    for (const slide of deckSlides) {
      await db.delete(slideVersions).where(eq(slideVersions.slideId, slide.id));
    }
    await db.delete(slides).where(eq(slides.deckId, deckId));
  }

  async createSlideVersion(version: InsertSlideVersion): Promise<SlideVersion> {
    const [result] = await db.insert(slideVersions).values(version).returning();
    return result;
  }

  async getSlideVersion(id: string): Promise<SlideVersion | undefined> {
    const [result] = await db.select().from(slideVersions).where(eq(slideVersions.id, id));
    return result;
  }

  async getSlideVersionsBySlide(slideId: string): Promise<SlideVersion[]> {
    return db.select().from(slideVersions).where(eq(slideVersions.slideId, slideId)).orderBy(desc(slideVersions.createdAt));
  }

  async getLatestVersionBySlide(slideId: string): Promise<SlideVersion | undefined> {
    const [result] = await db.select().from(slideVersions).where(eq(slideVersions.slideId, slideId)).orderBy(desc(slideVersions.createdAt)).limit(1);
    return result;
  }

  async updateSlideVersion(id: string, data: Partial<InsertSlideVersion>): Promise<SlideVersion | undefined> {
    const [result] = await db.update(slideVersions).set(data).where(eq(slideVersions.id, id)).returning();
    return result;
  }

  async getGoogleToken(): Promise<GoogleToken | undefined> {
    const [result] = await db.select().from(googleTokens).limit(1);
    return result;
  }

  async upsertGoogleToken(token: InsertGoogleToken): Promise<GoogleToken> {
    const existing = await this.getGoogleToken();
    if (existing) {
      const [result] = await db.update(googleTokens).set({ ...token, updatedAt: new Date() }).where(eq(googleTokens.id, existing.id)).returning();
      return result;
    }
    const [result] = await db.insert(googleTokens).values(token).returning();
    return result;
  }

  async createAgent(agent: InsertAgent): Promise<Agent> {
    const [result] = await db.insert(agents).values(agent).returning();
    return result;
  }

  async getAgent(id: string): Promise<Agent | undefined> {
    const [result] = await db.select().from(agents).where(eq(agents.id, id));
    return result;
  }

  async getAgentByKey(key: string): Promise<Agent | undefined> {
    const [result] = await db.select().from(agents).where(eq(agents.key, key));
    return result;
  }

  async listAgents(): Promise<Agent[]> {
    return db.select().from(agents).orderBy(asc(agents.key));
  }

  async updateAgent(id: string, data: Partial<InsertAgent>): Promise<Agent | undefined> {
    const [result] = await db.update(agents).set({ ...data, updatedAt: new Date() }).where(eq(agents.id, id)).returning();
    return result;
  }

  async createAgentVersion(version: InsertAgentVersion): Promise<AgentVersion> {
    const [result] = await db.insert(agentVersions).values(version).returning();
    return result;
  }

  async getAgentVersion(id: string): Promise<AgentVersion | undefined> {
    const [result] = await db.select().from(agentVersions).where(eq(agentVersions.id, id));
    return result;
  }

  async getAgentVersionsByAgent(agentId: string): Promise<AgentVersion[]> {
    return db.select().from(agentVersions).where(eq(agentVersions.agentId, agentId)).orderBy(desc(agentVersions.version));
  }

  async getNextVersionNumber(agentId: string): Promise<number> {
    const [result] = await db.select({ maxVersion: sql<number>`COALESCE(MAX(${agentVersions.version}), 0)` }).from(agentVersions).where(eq(agentVersions.agentId, agentId));
    return (result?.maxVersion ?? 0) + 1;
  }
}

export const storage = new DatabaseStorage();
