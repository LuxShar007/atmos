import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Atmos UI error boundary caught:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen w-screen items-center justify-center bg-[#09090B] p-6 text-[#F5F5F7]">
          <div className="max-w-md rounded-2xl border border-white/10 bg-[#121216] p-6">
            <h1 className="text-[16px] font-semibold">Something interrupted Atmos</h1>
            <p className="mt-2 text-[12px] leading-relaxed text-[#9A9AA6]">
              {this.state.error.message}
            </p>
            {this.state.error.stack && (
              <pre className="mt-3 max-h-36 overflow-auto rounded-lg bg-black/50 p-2 text-[10px] leading-snug text-[#9A9AA6]/80">
                {this.state.error.stack}
              </pre>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 cursor-pointer rounded-xl bg-[#7C5CFF] px-4 py-2 text-[12px] font-medium text-white"
            >
              Reload Interface
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
