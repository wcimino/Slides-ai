import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import ConnectDeck from "@/pages/connect-deck";
import DeckEditor from "@/pages/deck-editor";
import AgentsPage from "@/pages/agents";

function Router() {
  return (
    <Switch>
      <Route path="/" component={ConnectDeck} />
      <Route path="/connect" component={ConnectDeck} />
      <Route path="/decks/:deckId" component={DeckEditor} />
      <Route path="/agents" component={AgentsPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
