export interface LLMProvider {
  generate(systemPrompt: string, userPrompt: string): Promise<string>;
}

export class MockLLMProvider implements LLMProvider {
  async generate(systemPrompt: string, userPrompt: string): Promise<string> {
    const lowerInstruction = userPrompt.toLowerCase();

    let proposedTitle = "Strategic Overview";
    let proposedBullets = [
      "Key insight driving business value",
      "Data-backed recommendation",
      "Clear next steps for stakeholders",
    ];
    let composition = "statement";
    let density = "medium";

    if (lowerInstruction.includes("agressivo") || lowerInstruction.includes("aggressive")) {
      proposedTitle = "Act Now or Fall Behind";
      proposedBullets = [
        "Market window closing fast",
        "Competitors already moving",
        "Decision needed this quarter",
      ];
      composition = "statement";
      density = "low";
    } else if (lowerInstruction.includes("menos texto") || lowerInstruction.includes("less text")) {
      proposedTitle = "The Key Takeaway";
      proposedBullets = [
        "One essential point",
        "One supporting fact",
      ];
      composition = "number_dominant";
      density = "low";
    } else if (lowerInstruction.includes("consultoria") || lowerInstruction.includes("consulting")) {
      proposedTitle = "Strategic Assessment & Recommendations";
      proposedBullets = [
        "Current state analysis reveals three critical gaps",
        "Benchmark comparison vs. top quartile performers",
        "Phased transformation roadmap: Quick wins (0-3mo) | Core changes (3-9mo) | Scale (9-18mo)",
        "Expected ROI: 2.5x investment within 18 months",
      ];
      composition = "roadmap";
      density = "high";
    } else if (lowerInstruction.includes("simplificar") || lowerInstruction.includes("simplify")) {
      proposedTitle = "What Matters";
      proposedBullets = [
        "Simple truth #1",
        "Simple truth #2",
      ];
      composition = "pillars";
      density = "low";
    } else if (lowerInstruction.includes("contraste") || lowerInstruction.includes("contrast")) {
      proposedTitle = "Before vs. After";
      proposedBullets = [
        "Old approach: slow, manual, error-prone",
        "New approach: fast, automated, reliable",
        "Net impact: 40% cost reduction",
      ];
      composition = "contrast";
      density = "medium";
    }

    const result = {
      proposedTitle,
      proposedBullets,
      speakerNotes: `Key talking points for this slide based on instruction: ${userPrompt.substring(0, 100)}`,
      composition,
      density,
    };

    return JSON.stringify(result);
  }
}

export const llmProvider: LLMProvider = new MockLLMProvider();
