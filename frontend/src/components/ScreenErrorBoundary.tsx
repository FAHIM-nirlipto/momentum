import { Component, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Card, ErrorState } from "@/components/ui/misc";

interface BoundaryState {
  error: Error | null;
}

/** Catches a render crash in one screen so the shell (navigation, capture, account) keeps working. */
class Boundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    // Surface it in the console for e2e scripts and bug reports; nothing is sent anywhere.
    console.error("Screen crashed:", error);
  }

  render() {
    if (this.state.error) {
      return (
        <Card>
          <ErrorState
            message="This screen hit an unexpected error. Your data is safe - try again, or use the navigation to go somewhere else."
            onRetry={() => this.setState({ error: null })}
          />
        </Card>
      );
    }
    return this.props.children;
  }
}

/** Remounts the boundary on navigation, so a crash on one screen never follows you to the next. */
export function ScreenErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <Boundary key={pathname}>{children}</Boundary>;
}
