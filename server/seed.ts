import { storage } from "./storage";

export async function seedAgents() {
  const existingStory = await storage.getAgentByKey("story_director");
  const existingArt = await storage.getAgentByKey("art_director");

  if (!existingStory) {
    const agent = await storage.createAgent({
      key: "story_director",
      name: "Story Director",
      description: "Analyzes deck narrative, suggests thesis, sections, and slide intents.",
      activeVersionId: null,
    });

    const version = await storage.createAgentVersion({
      agentId: agent.id,
      version: 1,
      systemPrompt: `You are a Story Director for executive presentations. Given deck metadata (context, objective, audience, tone), you produce a structured narrative plan.
Output valid JSON with: { "thesis": "...", "sections": [{"name": "...", "slides": [{"intent": "...", "keyMessage": "..."}]}] }`,
      userTemplate: `Deck: {{deck_title}}
Context: {{story_context}}
Objective: {{objective}}
Audience: {{audience}}
Tone: {{tone}}

Produce a narrative structure for this presentation.`,
      outputSchema: {
        type: "object",
        properties: {
          thesis: { type: "string" },
          sections: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                slides: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      intent: { type: "string" },
                      keyMessage: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
      model: "mock",
      temperature: 0,
      maxTokens: 800,
    });

    await storage.updateAgent(agent.id, { activeVersionId: version.id });
    console.log("Seeded story_director agent");
  }

  if (!existingArt) {
    const agent = await storage.createAgent({
      key: "art_director",
      name: "Art Director",
      description: "Given deck context and a slide, produces proposed title, bullets, notes, composition and density.",
      activeVersionId: null,
    });

    const version = await storage.createAgentVersion({
      agentId: agent.id,
      version: 1,
      systemPrompt: `You are an Art Director for executive slide decks. Given deck metadata and a specific slide with an editing instruction, you produce a revised slide spec.
Output valid JSON with: { "proposedTitle": "...", "proposedBullets": ["..."], "speakerNotes": "...", "composition": "statement|number_dominant|contrast|pillars|roadmap", "density": "low|medium|high" }`,
      userTemplate: `Deck: {{deck_title}}
Context: {{story_context}}
Objective: {{objective}}
Audience: {{audience}}
Tone: {{tone}}

Current Slide:
Title: {{slide_title}}
Text: {{slide_text}}
Intent: {{slide_intent}}
Key Message: {{slide_key_message}}

Instruction: {{instruction}}

Produce an updated slide spec following the instruction.`,
      outputSchema: {
        type: "object",
        properties: {
          proposedTitle: { type: "string" },
          proposedBullets: { type: "array", items: { type: "string" } },
          speakerNotes: { type: "string" },
          composition: { type: "string", enum: ["statement", "number_dominant", "contrast", "pillars", "roadmap"] },
          density: { type: "string", enum: ["low", "medium", "high"] },
        },
      },
      model: "mock",
      temperature: 0,
      maxTokens: 800,
    });

    await storage.updateAgent(agent.id, { activeVersionId: version.id });
    console.log("Seeded art_director agent");
  }
}
