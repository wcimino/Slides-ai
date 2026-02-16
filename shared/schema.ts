import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, boolean, timestamp, json, real, uniqueIndex, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const decks = pgTable("decks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  googlePresentationId: text("google_presentation_id").notNull().unique(),
  googleSlidesUrl: text("google_slides_url").notNull(),
  title: text("title"),
  storyContext: text("story_context").notNull(),
  objective: text("objective").notNull(),
  audience: text("audience").notNull(),
  tone: text("tone").notNull(),
  thumbnailUrl: text("thumbnail_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const slides = pgTable("slides", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  deckId: varchar("deck_id").notNull().references(() => decks.id),
  googleSlideObjectId: text("google_slide_object_id").notNull(),
  orderIndex: integer("order_index").notNull(),
  currentTitle: text("current_title"),
  textDigest: text("text_digest"),
  thumbnailUrl: text("thumbnail_url"),
  status: text("status").notNull().default("needs_work"),
  intent: text("intent"),
  keyMessage: text("key_message"),
  density: text("density"),
  composition: text("composition"),
  mustKeep: json("must_keep"),
  lastIndexedAt: timestamp("last_indexed_at"),
}, (table) => [
  index("slides_deck_order_idx").on(table.deckId, table.orderIndex),
]);

export const slideVersions = pgTable("slide_versions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  slideId: varchar("slide_id").notNull().references(() => slides.id),
  command: text("command").notNull(),
  specBefore: json("spec_before").notNull(),
  specAfter: json("spec_after").notNull(),
  rationaleShort: text("rationale_short"),
  preview: text("preview"),
  applied: boolean("applied").notNull().default(false),
  appliedAt: timestamp("applied_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("slide_versions_slide_created_idx").on(table.slideId, table.createdAt),
]);

export const googleTokens = pgTable("google_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  expiryDate: timestamp("expiry_date"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const agents = pgTable("agents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  activeVersionId: varchar("active_version_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const agentVersions = pgTable("agent_versions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  agentId: varchar("agent_id").notNull().references(() => agents.id),
  version: integer("version").notNull(),
  systemPrompt: text("system_prompt").notNull(),
  userTemplate: text("user_template").notNull(),
  outputSchema: json("output_schema"),
  model: text("model").notNull(),
  temperature: real("temperature").notNull(),
  maxTokens: integer("max_tokens").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("agent_versions_agent_version_idx").on(table.agentId, table.version),
]);

export const insertDeckSchema = createInsertSchema(decks).omit({ id: true, createdAt: true, updatedAt: true });
export const insertSlideSchema = createInsertSchema(slides).omit({ id: true });
export const insertSlideVersionSchema = createInsertSchema(slideVersions).omit({ id: true, createdAt: true });
export const insertGoogleTokenSchema = createInsertSchema(googleTokens).omit({ id: true, createdAt: true, updatedAt: true });
export const insertAgentSchema = createInsertSchema(agents).omit({ id: true, createdAt: true, updatedAt: true });
export const insertAgentVersionSchema = createInsertSchema(agentVersions).omit({ id: true, createdAt: true });

export type Deck = typeof decks.$inferSelect;
export type InsertDeck = z.infer<typeof insertDeckSchema>;
export type Slide = typeof slides.$inferSelect;
export type InsertSlide = z.infer<typeof insertSlideSchema>;
export type SlideVersion = typeof slideVersions.$inferSelect;
export type InsertSlideVersion = z.infer<typeof insertSlideVersionSchema>;
export type GoogleToken = typeof googleTokens.$inferSelect;
export type InsertGoogleToken = z.infer<typeof insertGoogleTokenSchema>;
export type Agent = typeof agents.$inferSelect;
export type InsertAgent = z.infer<typeof insertAgentSchema>;
export type AgentVersion = typeof agentVersions.$inferSelect;
export type InsertAgentVersion = z.infer<typeof insertAgentVersionSchema>;
