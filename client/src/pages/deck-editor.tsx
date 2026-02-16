import { useState } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Presentation, ArrowLeft, Send, Lock, Unlock, RefreshCw,
  ChevronRight, Loader2, FileText, Layers, Sparkles,
  CheckCircle2, Clock, Image as ImageIcon
} from "lucide-react";
import type { Deck, Slide, SlideVersion } from "@shared/schema";

type SlideWithVersion = Slide & { latestVersion: SlideVersion | null };

interface DeckResponse {
  deck: Deck;
  slides: SlideWithVersion[];
}

interface ProposalResponse {
  proposalId: string;
  preview: string;
  specAfter: any;
}

const QUICK_ACTIONS = [
  { label: "Less text", instruction: "menos texto" },
  { label: "More aggressive", instruction: "mais agressivo" },
  { label: "Consulting style", instruction: "mais consultoria" },
  { label: "Simplify", instruction: "simplificar" },
];

export default function DeckEditor() {
  const params = useParams<{ deckId: string }>();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const deckId = params.deckId;

  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(null);
  const [instruction, setInstruction] = useState("");
  const [proposalModal, setProposalModal] = useState<{ open: boolean; proposal: ProposalResponse | null; slideId: string | null }>({
    open: false, proposal: null, slideId: null,
  });
  const [versionsModal, setVersionsModal] = useState<{ open: boolean; slideId: string | null }>({
    open: false, slideId: null,
  });

  const deckQuery = useQuery<DeckResponse>({
    queryKey: ["/api/decks", deckId],
  });

  const versionsQuery = useQuery<SlideVersion[]>({
    queryKey: ["/api/decks", deckId, "slides", versionsModal.slideId, "versions"],
    enabled: !!versionsModal.slideId && versionsModal.open,
  });

  const proposeMutation = useMutation({
    mutationFn: async ({ slideId, instr }: { slideId: string; instr: string }) => {
      const res = await apiRequest("POST", `/api/decks/${deckId}/slides/${slideId}/propose`, { instruction: instr });
      return res.json();
    },
    onSuccess: (data: ProposalResponse, variables) => {
      setProposalModal({ open: true, proposal: data, slideId: variables.slideId });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to generate proposal", description: err.message, variant: "destructive" });
    },
  });

  const applyMutation = useMutation({
    mutationFn: async ({ slideId, proposalId }: { slideId: string; proposalId: string }) => {
      const res = await apiRequest("POST", `/api/decks/${deckId}/slides/${slideId}/apply`, { proposalId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/decks", deckId] });
      setProposalModal({ open: false, proposal: null, slideId: null });
      toast({ title: "Changes applied to Google Slides" });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to apply", description: err.message, variant: "destructive" });
    },
  });

  const revertMutation = useMutation({
    mutationFn: async ({ slideId, toVersionId }: { slideId: string; toVersionId: string }) => {
      const res = await apiRequest("POST", `/api/decks/${deckId}/slides/${slideId}/revert`, { toVersionId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/decks", deckId] });
      setVersionsModal({ open: false, slideId: null });
      toast({ title: "Slide reverted" });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to revert", description: err.message, variant: "destructive" });
    },
  });

  const lockMutation = useMutation({
    mutationFn: async ({ slideId, locked }: { slideId: string; locked: boolean }) => {
      const res = await apiRequest("POST", `/api/decks/${deckId}/slides/${slideId}/lock`, { locked });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/decks", deckId] });
    },
  });

  const reindexMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/decks/${deckId}/index`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/decks", deckId] });
      toast({ title: "Deck re-indexed" });
    },
    onError: (err: Error) => {
      toast({ title: "Re-index failed", description: err.message, variant: "destructive" });
    },
  });

  const handlePropose = (slideId: string, instr: string) => {
    if (!instr.trim()) return;
    proposeMutation.mutate({ slideId, instr });
  };

  const handleSendInstruction = () => {
    if (!selectedSlideId || !instruction.trim()) return;
    handlePropose(selectedSlideId, instruction);
    setInstruction("");
  };

  const deck = deckQuery.data?.deck;
  const slidesList = deckQuery.data?.slides || [];
  const selectedSlide = slidesList.find((s) => s.id === selectedSlideId);

  if (deckQuery.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!deck) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <p className="text-muted-foreground">Deck not found</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b bg-card flex-shrink-0">
        <div className="flex items-center justify-between gap-4 px-4 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <Button variant="ghost" size="icon" onClick={() => navigate("/")} data-testid="button-back">
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <Presentation className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <span className="font-medium truncate" data-testid="text-deck-title">{deck.title || "Untitled"}</span>
            <Badge variant="secondary" className="flex-shrink-0">{slidesList.length} slides</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => reindexMutation.mutate()}
              disabled={reindexMutation.isPending}
              data-testid="button-reindex"
            >
              <RefreshCw className={`w-3 h-3 mr-1 ${reindexMutation.isPending ? "animate-spin" : ""}`} />
              Re-index
            </Button>
            <Button variant="ghost" size="sm" onClick={() => navigate("/agents")} data-testid="link-agents-editor">
              Agents
            </Button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <div className="w-80 flex-shrink-0 border-r flex flex-col bg-card">
          <div className="p-4 border-b">
            <h3 className="text-sm font-medium mb-2" data-testid="text-chat-title">Commands</h3>
            <div className="flex gap-2 flex-wrap">
              {QUICK_ACTIONS.map((action) => (
                <Badge
                  key={action.instruction}
                  variant="secondary"
                  className="cursor-pointer"
                  onClick={() => {
                    if (selectedSlideId) {
                      handlePropose(selectedSlideId, action.instruction);
                    } else {
                      setInstruction(action.instruction);
                    }
                  }}
                  data-testid={`chip-${action.instruction.replace(/\s/g, "-")}`}
                >
                  {action.label}
                </Badge>
              ))}
            </div>
          </div>

          <div className="p-4 border-b">
            <div className="flex gap-2">
              <Input
                placeholder={selectedSlideId ? "Type an instruction..." : "Select a slide first"}
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSendInstruction()}
                disabled={!selectedSlideId}
                data-testid="input-instruction"
              />
              <Button
                size="icon"
                onClick={handleSendInstruction}
                disabled={!selectedSlideId || !instruction.trim() || proposeMutation.isPending}
                data-testid="button-send-instruction"
              >
                {proposeMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </div>
          </div>

          <ScrollArea className="flex-1">
            <div className="p-4">
              {selectedSlide ? (
                <div>
                  <h4 className="text-sm font-medium mb-2">Selected Slide #{(selectedSlide.orderIndex || 0) + 1}</h4>
                  <p className="text-sm text-muted-foreground mb-2">{selectedSlide.currentTitle || "No title"}</p>
                  {selectedSlide.textDigest && (
                    <p className="text-xs text-muted-foreground whitespace-pre-wrap">{selectedSlide.textDigest.substring(0, 300)}</p>
                  )}
                  {selectedSlide.latestVersion && !selectedSlide.latestVersion.applied && (
                    <Card className="mt-3 p-3">
                      <p className="text-xs font-medium mb-1 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> Pending Proposal
                      </p>
                      <p className="text-xs text-muted-foreground whitespace-pre-wrap mb-2">{selectedSlide.latestVersion.preview}</p>
                      <Button
                        size="sm"
                        onClick={() =>
                          applyMutation.mutate({
                            slideId: selectedSlide.id,
                            proposalId: selectedSlide.latestVersion!.id,
                          })
                        }
                        disabled={applyMutation.isPending}
                        data-testid="button-apply-pending"
                      >
                        {applyMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <CheckCircle2 className="w-3 h-3 mr-1" />}
                        Apply
                      </Button>
                    </Card>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Click on a slide to select it and start editing.</p>
              )}
            </div>
          </ScrollArea>
        </div>

        <div className="flex-1 overflow-hidden">
          <ScrollArea className="h-full">
            <div className="p-4 grid gap-3 grid-cols-1 lg:grid-cols-2">
              {slidesList.map((slide) => {
                const isSelected = slide.id === selectedSlideId;
                const hasPending = slide.latestVersion && !slide.latestVersion.applied;

                return (
                  <Card
                    key={slide.id}
                    className={`overflow-visible cursor-pointer hover-elevate ${isSelected ? "ring-2 ring-primary" : ""}`}
                    onClick={() => setSelectedSlideId(slide.id)}
                    data-testid={`card-slide-${slide.id}`}
                  >
                    <div className="aspect-video bg-muted flex items-center justify-center rounded-t-md">
                      {slide.thumbnailUrl ? (
                        <img src={slide.thumbnailUrl} alt={`Slide ${slide.orderIndex + 1}`} className="w-full h-full object-cover rounded-t-md" />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-muted-foreground">
                          <ImageIcon className="w-8 h-8" />
                          <span className="text-xs">Slide {slide.orderIndex + 1}</span>
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate" data-testid={`text-slide-title-${slide.id}`}>
                            #{slide.orderIndex + 1} {slide.currentTitle || "Untitled"}
                          </p>
                        </div>
                        <StatusBadge status={slide.status} hasPending={!!hasPending} />
                      </div>
                      <div className="flex items-center gap-1 flex-wrap">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedSlideId(slide.id);
                            setInstruction("");
                          }}
                          disabled={slide.status === "locked"}
                          data-testid={`button-propose-${slide.id}`}
                        >
                          <Sparkles className="w-3 h-3 mr-1" /> Propose
                        </Button>
                        {hasPending && (
                          <Button
                            variant="default"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setProposalModal({
                                open: true,
                                proposal: {
                                  proposalId: slide.latestVersion!.id,
                                  preview: slide.latestVersion!.preview || "",
                                  specAfter: slide.latestVersion!.specAfter,
                                },
                                slideId: slide.id,
                              });
                            }}
                            disabled={applyMutation.isPending}
                            data-testid={`button-apply-${slide.id}`}
                          >
                            <CheckCircle2 className="w-3 h-3 mr-1" /> Apply
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setVersionsModal({ open: true, slideId: slide.id });
                          }}
                          data-testid={`button-versions-${slide.id}`}
                        >
                          <Clock className="w-3 h-3 mr-1" /> History
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            lockMutation.mutate({ slideId: slide.id, locked: slide.status !== "locked" });
                          }}
                          data-testid={`button-lock-${slide.id}`}
                        >
                          {slide.status === "locked" ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}

              {slidesList.length === 0 && (
                <div className="col-span-full text-center py-12 text-muted-foreground">
                  <Layers className="w-10 h-10 mx-auto mb-2" />
                  <p>No slides indexed yet. Try re-indexing the deck.</p>
                </div>
              )}
            </div>
          </ScrollArea>
        </div>
      </div>

      <Dialog open={proposalModal.open} onOpenChange={(open) => !open && setProposalModal({ open: false, proposal: null, slideId: null })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Proposal Preview</DialogTitle>
          </DialogHeader>
          {proposalModal.proposal && (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-medium mb-1">Preview</p>
                <pre className="text-xs bg-muted p-3 rounded-md whitespace-pre-wrap" data-testid="text-proposal-preview">
                  {proposalModal.proposal.preview}
                </pre>
              </div>
              {proposalModal.proposal.specAfter && (
                <div>
                  <p className="text-sm font-medium mb-1">Proposed Content</p>
                  <div className="bg-muted p-3 rounded-md text-xs space-y-1">
                    <p><span className="font-medium">Title:</span> {proposalModal.proposal.specAfter.proposedTitle}</p>
                    {proposalModal.proposal.specAfter.proposedBullets?.map((b: string, i: number) => (
                      <p key={i} className="pl-3">• {b}</p>
                    ))}
                    {proposalModal.proposal.specAfter.composition && (
                      <p className="mt-2"><span className="font-medium">Composition:</span> {proposalModal.proposal.specAfter.composition}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setProposalModal({ open: false, proposal: null, slideId: null })} data-testid="button-cancel-proposal">
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (proposalModal.slideId && proposalModal.proposal) {
                  applyMutation.mutate({
                    slideId: proposalModal.slideId,
                    proposalId: proposalModal.proposal.proposalId,
                  });
                }
              }}
              disabled={applyMutation.isPending}
              data-testid="button-apply-proposal"
            >
              {applyMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
              Apply to Google Slides
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={versionsModal.open} onOpenChange={(open) => !open && setVersionsModal({ open: false, slideId: null })}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Version History</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-80">
            {versionsQuery.isLoading ? (
              <div className="flex justify-center py-4">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            ) : versionsQuery.data && versionsQuery.data.length > 0 ? (
              <div className="space-y-2">
                {versionsQuery.data.map((version) => (
                  <Card key={version.id} className="p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium">{version.command}</p>
                        <p className="text-xs text-muted-foreground mt-1">{version.preview}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-muted-foreground">
                            {new Date(version.createdAt).toLocaleString()}
                          </span>
                          {version.applied && <Badge variant="secondary">Applied</Badge>}
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (versionsModal.slideId) {
                            revertMutation.mutate({
                              slideId: versionsModal.slideId,
                              toVersionId: version.id,
                            });
                          }
                        }}
                        disabled={revertMutation.isPending}
                        data-testid={`button-revert-${version.id}`}
                      >
                        Revert
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">No versions yet</p>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatusBadge({ status, hasPending }: { status: string; hasPending: boolean }) {
  if (status === "locked") {
    return <Badge variant="secondary"><Lock className="w-3 h-3 mr-1" />Locked</Badge>;
  }
  if (hasPending) {
    return <Badge variant="default"><Sparkles className="w-3 h-3 mr-1" />Proposal</Badge>;
  }
  if (status === "ok") {
    return <Badge variant="secondary"><CheckCircle2 className="w-3 h-3 mr-1" />OK</Badge>;
  }
  return <Badge variant="outline"><FileText className="w-3 h-3 mr-1" />Needs work</Badge>;
}
