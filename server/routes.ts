import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import {
  getAuthUrl,
  handleCallback,
  extractPresentationId,
  fetchPresentation,
  indexSlides,
  getDeckThumbnail,
  applyTextToSlide,
} from "./services/google";
import { generateProposal } from "./services/proposalEngine";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  app.get("/auth/google", (_req, res) => {
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      return res.redirect("/?error=google_not_configured");
    }
    const url = getAuthUrl();
    res.redirect(url);
  });

  app.get("/auth/google/callback", async (req, res) => {
    try {
      const code = req.query.code as string;
      if (!code) return res.redirect("/?error=no_code");
      await handleCallback(code);
      res.redirect("/?success=google_connected");
    } catch (err: any) {
      console.error("Google OAuth callback error:", err);
      res.redirect(`/?error=${encodeURIComponent(err.message)}`);
    }
  });

  app.get("/api/auth/status", async (_req, res) => {
    try {
      const token = await storage.getGoogleToken();
      const googleConfigured = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
      res.json({
        connected: !!(token?.refreshToken),
        googleConfigured,
      });
    } catch {
      res.json({ connected: false, googleConfigured: false });
    }
  });

  app.post("/api/decks", async (req, res) => {
    try {
      const { googleSlidesUrl, title, story_context, objective, audience, tone } = req.body;
      if (!googleSlidesUrl || !story_context || !objective || !audience || !tone) {
        return res.status(400).json({ message: "Missing required fields" });
      }

      const presentationId = extractPresentationId(googleSlidesUrl);
      let thumbnailUrl: string | null = null;
      let slidesData: any[] = [];

      try {
        const presentation = await fetchPresentation(presentationId);
        slidesData = indexSlides(presentation);
        thumbnailUrl = await getDeckThumbnail(presentationId);
      } catch (err: any) {
        console.error("Failed to fetch presentation:", err.message);
      }

      const deck = await storage.createDeck({
        googlePresentationId: presentationId,
        googleSlidesUrl,
        title: title || `Deck ${presentationId.substring(0, 8)}`,
        storyContext: story_context,
        objective,
        audience,
        tone,
        thumbnailUrl,
      });

      const createdSlides = [];
      for (const s of slidesData) {
        const slide = await storage.createSlide({
          deckId: deck.id,
          googleSlideObjectId: s.googleSlideObjectId,
          orderIndex: s.orderIndex,
          currentTitle: s.currentTitle,
          textDigest: s.extractedText,
          thumbnailUrl: null,
          status: "needs_work",
          intent: null,
          keyMessage: null,
          density: null,
          composition: null,
          mustKeep: null,
          lastIndexedAt: new Date(),
        });
        createdSlides.push(slide);
      }

      res.json({ deck, slides: createdSlides });
    } catch (err: any) {
      console.error("Create deck error:", err);
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/decks", async (_req, res) => {
    try {
      const deckList = await storage.listDecks();
      res.json(deckList);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/decks/:deckId", async (req, res) => {
    try {
      const deck = await storage.getDeck(req.params.deckId);
      if (!deck) return res.status(404).json({ message: "Deck not found" });
      const deckSlides = await storage.getSlidesByDeck(deck.id);

      const slidesWithVersions = await Promise.all(
        deckSlides.map(async (slide) => {
          const latestVersion = await storage.getLatestVersionBySlide(slide.id);
          return { ...slide, latestVersion: latestVersion || null };
        })
      );

      res.json({ deck, slides: slidesWithVersions });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/decks/:deckId/index", async (req, res) => {
    try {
      const deck = await storage.getDeck(req.params.deckId);
      if (!deck) return res.status(404).json({ message: "Deck not found" });

      const presentation = await fetchPresentation(deck.googlePresentationId);
      const slidesData = indexSlides(presentation);
      const thumbnailUrl = await getDeckThumbnail(deck.googlePresentationId);

      await storage.updateDeck(deck.id, { thumbnailUrl });
      await storage.deleteSlidesByDeck(deck.id);

      const createdSlides = [];
      for (const s of slidesData) {
        const slide = await storage.createSlide({
          deckId: deck.id,
          googleSlideObjectId: s.googleSlideObjectId,
          orderIndex: s.orderIndex,
          currentTitle: s.currentTitle,
          textDigest: s.extractedText,
          thumbnailUrl: null,
          status: "needs_work",
          intent: null,
          keyMessage: null,
          density: null,
          composition: null,
          mustKeep: null,
          lastIndexedAt: new Date(),
        });
        createdSlides.push(slide);
      }

      res.json({ deck: { ...deck, thumbnailUrl }, slides: createdSlides });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/decks/:deckId/slides/:slideId/propose", async (req, res) => {
    try {
      const { instruction } = req.body;
      if (!instruction) return res.status(400).json({ message: "Instruction required" });

      const deck = await storage.getDeck(req.params.deckId);
      if (!deck) return res.status(404).json({ message: "Deck not found" });

      const slide = await storage.getSlide(req.params.slideId);
      if (!slide) return res.status(404).json({ message: "Slide not found" });

      if (slide.status === "locked") {
        return res.status(403).json({ message: "Slide is locked" });
      }

      const result = await generateProposal(deck, slide, instruction);
      res.json(result);
    } catch (err: any) {
      console.error("Propose error:", err);
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/decks/:deckId/slides/:slideId/apply", async (req, res) => {
    try {
      const { proposalId } = req.body;
      if (!proposalId) return res.status(400).json({ message: "proposalId required" });

      const deck = await storage.getDeck(req.params.deckId);
      if (!deck) return res.status(404).json({ message: "Deck not found" });

      const slide = await storage.getSlide(req.params.slideId);
      if (!slide) return res.status(404).json({ message: "Slide not found" });

      const version = await storage.getSlideVersion(proposalId);
      if (!version) return res.status(404).json({ message: "Version not found" });

      try {
        await applyTextToSlide(
          deck.googlePresentationId,
          slide.googleSlideObjectId,
          version.specAfter as any
        );
      } catch (err: any) {
        console.error("Google Slides API apply error:", err.message);
      }

      await storage.updateSlideVersion(version.id, {
        applied: true,
        appliedAt: new Date(),
      });

      const specAfter = version.specAfter as any;
      const updatedSlide = await storage.updateSlide(slide.id, {
        currentTitle: specAfter.proposedTitle || slide.currentTitle,
        textDigest: specAfter.proposedBullets?.join("\n") || slide.textDigest,
        status: "ok",
      });

      const versions = await storage.getSlideVersionsBySlide(slide.id);
      res.json({ slide: updatedSlide, versions });
    } catch (err: any) {
      console.error("Apply error:", err);
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/decks/:deckId/slides/:slideId/revert", async (req, res) => {
    try {
      const { toVersionId } = req.body;
      if (!toVersionId) return res.status(400).json({ message: "toVersionId required" });

      const deck = await storage.getDeck(req.params.deckId);
      if (!deck) return res.status(404).json({ message: "Deck not found" });

      const slide = await storage.getSlide(req.params.slideId);
      if (!slide) return res.status(404).json({ message: "Slide not found" });

      const targetVersion = await storage.getSlideVersion(toVersionId);
      if (!targetVersion) return res.status(404).json({ message: "Version not found" });

      const specBefore = targetVersion.specBefore as any;
      const revertSpec = {
        proposedTitle: specBefore.currentTitle || slide.currentTitle || "",
        proposedBullets: specBefore.currentText ? specBefore.currentText.split("\n") : [],
        speakerNotes: "",
        composition: "statement",
        density: "medium",
      };

      try {
        await applyTextToSlide(
          deck.googlePresentationId,
          slide.googleSlideObjectId,
          revertSpec
        );
      } catch (err: any) {
        console.error("Google Slides API revert error:", err.message);
      }

      const revertVersion = await storage.createSlideVersion({
        slideId: slide.id,
        command: `REVERT to version ${toVersionId.substring(0, 8)}`,
        specBefore: {
          currentTitle: slide.currentTitle || "",
          currentText: slide.textDigest || "",
          status: slide.status,
        },
        specAfter: revertSpec,
        rationaleShort: "Reverted to previous version",
        preview: `Reverted title to: "${revertSpec.proposedTitle}"`,
        applied: true,
        appliedAt: new Date(),
      });

      const updatedSlide = await storage.updateSlide(slide.id, {
        currentTitle: revertSpec.proposedTitle || slide.currentTitle,
        textDigest: revertSpec.proposedBullets?.join("\n") || slide.textDigest,
        status: "needs_work",
      });

      const versions = await storage.getSlideVersionsBySlide(slide.id);
      res.json({ slide: updatedSlide, versions });
    } catch (err: any) {
      console.error("Revert error:", err);
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/decks/:deckId/slides/:slideId/lock", async (req, res) => {
    try {
      const { locked } = req.body;
      const slide = await storage.getSlide(req.params.slideId);
      if (!slide) return res.status(404).json({ message: "Slide not found" });

      const newStatus = locked ? "locked" : (slide.status === "locked" ? "needs_work" : slide.status);
      const updatedSlide = await storage.updateSlide(slide.id, { status: newStatus });
      res.json(updatedSlide);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/agents", async (_req, res) => {
    try {
      const agentList = await storage.listAgents();
      const agentsWithVersions = await Promise.all(
        agentList.map(async (agent) => {
          let activeVersion = null;
          if (agent.activeVersionId) {
            activeVersion = await storage.getAgentVersion(agent.activeVersionId);
          }
          return { ...agent, activeVersion };
        })
      );
      res.json(agentsWithVersions);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/agents", async (req, res) => {
    try {
      const { key, name, description } = req.body;
      if (!key || !name) return res.status(400).json({ message: "key and name required" });
      const agent = await storage.createAgent({ key, name, description: description || null, activeVersionId: null });
      res.json(agent);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/agents/:agentKey", async (req, res) => {
    try {
      const agent = await storage.getAgentByKey(req.params.agentKey);
      if (!agent) return res.status(404).json({ message: "Agent not found" });
      const versions = await storage.getAgentVersionsByAgent(agent.id);
      res.json({ ...agent, versions });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/agents/:agentKey/versions", async (req, res) => {
    try {
      const agent = await storage.getAgentByKey(req.params.agentKey);
      if (!agent) return res.status(404).json({ message: "Agent not found" });

      const { system_prompt, user_template, output_schema, model, temperature, max_tokens } = req.body;
      if (!system_prompt || !user_template) {
        return res.status(400).json({ message: "system_prompt and user_template required" });
      }

      const nextVersion = await storage.getNextVersionNumber(agent.id);
      const version = await storage.createAgentVersion({
        agentId: agent.id,
        version: nextVersion,
        systemPrompt: system_prompt,
        userTemplate: user_template,
        outputSchema: output_schema || null,
        model: model || "mock",
        temperature: temperature ?? 0,
        maxTokens: max_tokens ?? 800,
      });

      await storage.updateAgent(agent.id, { activeVersionId: version.id });
      res.json(version);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/agents/:agentKey/activate", async (req, res) => {
    try {
      const agent = await storage.getAgentByKey(req.params.agentKey);
      if (!agent) return res.status(404).json({ message: "Agent not found" });

      const { versionId } = req.body;
      if (!versionId) return res.status(400).json({ message: "versionId required" });

      const version = await storage.getAgentVersion(versionId);
      if (!version) return res.status(404).json({ message: "Version not found" });

      await storage.updateAgent(agent.id, { activeVersionId: versionId });
      res.json({ ...agent, activeVersionId: versionId });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/decks/:deckId/slides/:slideId/versions", async (req, res) => {
    try {
      const versions = await storage.getSlideVersionsBySlide(req.params.slideId);
      res.json(versions);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  return httpServer;
}
