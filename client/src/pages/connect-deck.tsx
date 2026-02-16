import { useState } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Link2, Presentation, ArrowRight, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import type { Deck } from "@shared/schema";

export default function ConnectDeck() {
  const [, navigate] = useLocation();
  const { toast } = useToast();

  const [googleSlidesUrl, setGoogleSlidesUrl] = useState("");
  const [storyContext, setStoryContext] = useState("");
  const [objective, setObjective] = useState("");
  const [audience, setAudience] = useState("");
  const [tone, setTone] = useState("professional");

  const authQuery = useQuery<{ connected: boolean; googleConfigured: boolean }>({
    queryKey: ["/api/auth/status"],
  });

  const decksQuery = useQuery<Deck[]>({
    queryKey: ["/api/decks"],
  });

  const createDeckMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/decks", {
        googleSlidesUrl,
        story_context: storyContext,
        objective,
        audience,
        tone,
      });
      return res.json();
    },
    onSuccess: (data: { deck: Deck }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/decks"] });
      toast({ title: "Deck created and indexed successfully" });
      navigate(`/decks/${data.deck.id}`);
    },
    onError: (err: Error) => {
      toast({ title: "Error creating deck", description: err.message, variant: "destructive" });
    },
  });

  const connected = authQuery.data?.connected ?? false;
  const googleConfigured = authQuery.data?.googleConfigured ?? false;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-2">
            <Presentation className="w-5 h-5 text-muted-foreground" />
            <h1 className="text-lg font-semibold" data-testid="text-app-title">Deck Assistant</h1>
          </div>
          <nav className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => navigate("/agents")} data-testid="link-agents">
              Agents
            </Button>
          </nav>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-8">
        <div className="mb-8">
          <h2 className="text-2xl font-semibold mb-1" data-testid="text-page-title">Connect a Deck</h2>
          <p className="text-muted-foreground">Paste your Google Slides link and set up metadata for AI-assisted editing.</p>
        </div>

        <Card className="p-6 mb-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">Google Account</span>
              {connected ? (
                <span className="flex items-center gap-1 text-sm text-green-600 dark:text-green-400">
                  <CheckCircle2 className="w-4 h-4" /> Connected
                </span>
              ) : (
                <span className="flex items-center gap-1 text-sm text-muted-foreground">
                  <AlertCircle className="w-4 h-4" /> Not connected
                </span>
              )}
            </div>
            {!connected && googleConfigured && (
              <a href="/auth/google">
                <Button size="sm" data-testid="button-connect-google">Connect Google</Button>
              </a>
            )}
            {!googleConfigured && (
              <span className="text-xs text-muted-foreground">Google API keys not configured</span>
            )}
          </div>
        </Card>

        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium mb-1 block">Google Slides URL</label>
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              <Input
                placeholder="https://docs.google.com/presentation/d/..."
                value={googleSlidesUrl}
                onChange={(e) => setGoogleSlidesUrl(e.target.value)}
                data-testid="input-slides-url"
              />
            </div>
          </div>

          <div>
            <label className="text-sm font-medium mb-1 block">Story / Context</label>
            <Textarea
              placeholder="What's the background story or context for this presentation?"
              value={storyContext}
              onChange={(e) => setStoryContext(e.target.value)}
              rows={3}
              data-testid="input-story-context"
            />
          </div>

          <div>
            <label className="text-sm font-medium mb-1 block">Objective</label>
            <Input
              placeholder="What should this deck achieve?"
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              data-testid="input-objective"
            />
          </div>

          <div>
            <label className="text-sm font-medium mb-1 block">Audience</label>
            <Input
              placeholder="Who will see this deck? (e.g., C-level, investors, team)"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              data-testid="input-audience"
            />
          </div>

          <div>
            <label className="text-sm font-medium mb-1 block">Tone</label>
            <Select value={tone} onValueChange={setTone}>
              <SelectTrigger data-testid="select-tone">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="professional">Professional</SelectItem>
                <SelectItem value="aggressive">Aggressive</SelectItem>
                <SelectItem value="consultive">Consultive</SelectItem>
                <SelectItem value="casual">Casual</SelectItem>
                <SelectItem value="inspirational">Inspirational</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            className="w-full"
            onClick={() => createDeckMutation.mutate()}
            disabled={createDeckMutation.isPending || !googleSlidesUrl || !storyContext || !objective || !audience}
            data-testid="button-create-deck"
          >
            {createDeckMutation.isPending ? (
              <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Indexing...</>
            ) : (
              <><ArrowRight className="w-4 h-4 mr-2" /> Connect &amp; Index Deck</>
            )}
          </Button>
        </div>

        {decksQuery.data && decksQuery.data.length > 0 && (
          <div className="mt-10">
            <h3 className="text-lg font-medium mb-3" data-testid="text-existing-decks">Existing Decks</h3>
            <div className="space-y-2">
              {decksQuery.data.map((deck) => (
                <Card
                  key={deck.id}
                  className="p-4 hover-elevate cursor-pointer"
                  onClick={() => navigate(`/decks/${deck.id}`)}
                  data-testid={`card-deck-${deck.id}`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{deck.title || "Untitled Deck"}</p>
                      <p className="text-sm text-muted-foreground truncate">{deck.objective}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
