import { useState } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Bot, Save, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import type { Agent, AgentVersion } from "@shared/schema";

type AgentWithVersion = Agent & { activeVersion: AgentVersion | null };
type AgentDetail = Agent & { versions: AgentVersion[] };

export default function AgentsPage() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [expandedAgent, setExpandedAgent] = useState<string | null>(null);

  const agentsQuery = useQuery<AgentWithVersion[]>({
    queryKey: ["/api/agents"],
  });

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-4xl mx-auto flex items-center gap-4 px-6 py-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/")} data-testid="button-back-agents">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <Bot className="w-5 h-5 text-muted-foreground" />
          <h1 className="text-lg font-semibold" data-testid="text-agents-title">Agent Prompts</h1>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        <p className="text-muted-foreground mb-6">Manage AI agent prompts with versioning. Edit system prompts and user templates for each agent.</p>

        {agentsQuery.isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : (
          <div className="space-y-4">
            {agentsQuery.data?.map((agent) => (
              <AgentCard
                key={agent.id}
                agent={agent}
                expanded={expandedAgent === agent.key}
                onToggle={() => setExpandedAgent(expandedAgent === agent.key ? null : agent.key)}
              />
            ))}
            {(!agentsQuery.data || agentsQuery.data.length === 0) && (
              <p className="text-center text-muted-foreground py-8">No agents configured. Restart the server to seed default agents.</p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function AgentCard({ agent, expanded, onToggle }: { agent: AgentWithVersion; expanded: boolean; onToggle: () => void }) {
  const { toast } = useToast();

  const detailQuery = useQuery<AgentDetail>({
    queryKey: ["/api/agents", agent.key],
    enabled: expanded,
  });

  const [systemPrompt, setSystemPrompt] = useState(agent.activeVersion?.systemPrompt || "");
  const [userTemplate, setUserTemplate] = useState(agent.activeVersion?.userTemplate || "");
  const [outputSchema, setOutputSchema] = useState(
    agent.activeVersion?.outputSchema ? JSON.stringify(agent.activeVersion.outputSchema, null, 2) : "{}"
  );
  const [model, setModel] = useState(agent.activeVersion?.model || "mock");
  const [temperature, setTemperature] = useState(String(agent.activeVersion?.temperature ?? 0));
  const [maxTokens, setMaxTokens] = useState(String(agent.activeVersion?.maxTokens ?? 800));

  const saveVersionMutation = useMutation({
    mutationFn: async () => {
      let parsedSchema: any = null;
      try {
        parsedSchema = JSON.parse(outputSchema);
      } catch {
        throw new Error("Invalid JSON in output schema");
      }
      const res = await apiRequest("POST", `/api/agents/${agent.key}/versions`, {
        system_prompt: systemPrompt,
        user_template: userTemplate,
        output_schema: parsedSchema,
        model,
        temperature: parseFloat(temperature),
        max_tokens: parseInt(maxTokens),
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/agents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/agents", agent.key] });
      toast({ title: "New version saved and activated" });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to save", description: err.message, variant: "destructive" });
    },
  });

  const activateMutation = useMutation({
    mutationFn: async (versionId: string) => {
      const res = await apiRequest("POST", `/api/agents/${agent.key}/activate`, { versionId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/agents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/agents", agent.key] });
      toast({ title: "Version activated" });
    },
  });

  return (
    <Card className="overflow-visible">
      <div
        className="p-4 flex items-center justify-between gap-4 cursor-pointer hover-elevate"
        onClick={onToggle}
        data-testid={`card-agent-${agent.key}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Bot className="w-5 h-5 text-muted-foreground flex-shrink-0" />
          <div className="min-w-0">
            <p className="font-medium">{agent.name}</p>
            <p className="text-sm text-muted-foreground truncate">{agent.description}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {agent.activeVersion && (
            <Badge variant="secondary">v{agent.activeVersion.version}</Badge>
          )}
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </div>

      {expanded && (
        <div className="border-t p-4 space-y-4">
          <div>
            <label className="text-sm font-medium mb-1 block">System Prompt</label>
            <Textarea
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={6}
              className="font-mono text-xs"
              data-testid={`textarea-system-prompt-${agent.key}`}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">User Template</label>
            <Textarea
              value={userTemplate}
              onChange={(e) => setUserTemplate(e.target.value)}
              rows={8}
              className="font-mono text-xs"
              data-testid={`textarea-user-template-${agent.key}`}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Output Schema (JSON)</label>
            <Textarea
              value={outputSchema}
              onChange={(e) => setOutputSchema(e.target.value)}
              rows={6}
              className="font-mono text-xs"
              data-testid={`textarea-output-schema-${agent.key}`}
            />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="text-sm font-medium mb-1 block">Model</label>
              <Input value={model} onChange={(e) => setModel(e.target.value)} data-testid={`input-model-${agent.key}`} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Temperature</label>
              <Input type="number" step="0.1" min="0" max="2" value={temperature} onChange={(e) => setTemperature(e.target.value)} data-testid={`input-temperature-${agent.key}`} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Max Tokens</label>
              <Input type="number" min="100" max="4000" value={maxTokens} onChange={(e) => setMaxTokens(e.target.value)} data-testid={`input-max-tokens-${agent.key}`} />
            </div>
          </div>
          <Button
            onClick={() => saveVersionMutation.mutate()}
            disabled={saveVersionMutation.isPending}
            data-testid={`button-save-version-${agent.key}`}
          >
            {saveVersionMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
            Save as New Version
          </Button>

          {detailQuery.data?.versions && detailQuery.data.versions.length > 0 && (
            <div className="mt-4">
              <h4 className="text-sm font-medium mb-2">Version History</h4>
              <ScrollArea className="max-h-40">
                <div className="space-y-1">
                  {detailQuery.data.versions.map((v) => (
                    <div key={v.id} className="flex items-center justify-between gap-2 text-sm p-2 rounded-md bg-muted/50">
                      <span>v{v.version} — {new Date(v.createdAt).toLocaleDateString()}</span>
                      <div className="flex items-center gap-2">
                        {agent.activeVersionId === v.id && <Badge variant="default">Active</Badge>}
                        {agent.activeVersionId !== v.id && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => activateMutation.mutate(v.id)}
                            data-testid={`button-activate-${v.id}`}
                          >
                            Activate
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
