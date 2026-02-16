import { storage } from "../storage";
import { llmProvider } from "./llmProvider";
import type { Deck, Slide, SlideVersion } from "@shared/schema";

interface ProposalResult {
  proposalId: string;
  preview: string;
  specAfter: any;
}

export async function generateProposal(
  deck: Deck,
  slide: Slide,
  instruction: string
): Promise<ProposalResult> {
  const agent = await storage.getAgentByKey("art_director");
  if (!agent || !agent.activeVersionId) {
    throw new Error("art_director agent not configured. Please run seed.");
  }

  const agentVersion = await storage.getAgentVersion(agent.activeVersionId);
  if (!agentVersion) {
    throw new Error("Active agent version not found.");
  }

  const userPrompt = agentVersion.userTemplate
    .replace("{{deck_title}}", deck.title || "Untitled")
    .replace("{{story_context}}", deck.storyContext)
    .replace("{{objective}}", deck.objective)
    .replace("{{audience}}", deck.audience)
    .replace("{{tone}}", deck.tone)
    .replace("{{slide_title}}", slide.currentTitle || "Untitled Slide")
    .replace("{{slide_text}}", slide.textDigest || "")
    .replace("{{slide_intent}}", slide.intent || "")
    .replace("{{slide_key_message}}", slide.keyMessage || "")
    .replace("{{instruction}}", instruction);

  const rawOutput = await llmProvider.generate(agentVersion.systemPrompt, userPrompt);

  let specAfter: any;
  try {
    specAfter = JSON.parse(rawOutput);
  } catch {
    specAfter = {
      proposedTitle: "Updated Slide",
      proposedBullets: ["Content based on your instruction"],
      speakerNotes: "",
      composition: "statement",
      density: "medium",
    };
  }

  const specBefore = {
    currentTitle: slide.currentTitle || "",
    currentText: slide.textDigest || "",
    status: slide.status,
  };

  const titleChanged = specAfter.proposedTitle !== (slide.currentTitle || "");
  const preview = titleChanged
    ? `Title: "${slide.currentTitle || "(empty)"}" → "${specAfter.proposedTitle}"\nBullets: ${specAfter.proposedBullets?.join(" | ") || "none"}`
    : `Bullets: ${specAfter.proposedBullets?.join(" | ") || "none"}`;

  const version = await storage.createSlideVersion({
    slideId: slide.id,
    command: instruction,
    specBefore,
    specAfter,
    rationaleShort: `Applied instruction: ${instruction.substring(0, 80)}`,
    preview,
    applied: false,
    appliedAt: null,
  });

  return {
    proposalId: version.id,
    preview,
    specAfter,
  };
}
