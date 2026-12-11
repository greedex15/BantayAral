import React from 'react';

interface FeatureErrorBoundaryProps {
  children: React.ReactNode;
  title: string;
  onRecover: () => void;
}

interface FeatureErrorBoundaryState {
  failed: boolean;
}

export class FeatureErrorBoundary extends React.Component<
  FeatureErrorBoundaryProps,
  FeatureErrorBoundaryState
> {
  state: FeatureErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): FeatureErrorBoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <section role="alert" className="mx-auto max-w-xl rounded-2xl border border-rose-300 bg-white p-6 text-center shadow-sm">
          <h2 className="text-lg font-extrabold text-slate-950">{this.props.title} couldn&apos;t load</h2>
          <p className="mt-2 text-sm text-slate-700">Your saved records were not intentionally changed. Return to a safe screen and try again.</p>
          <button
            type="button"
            onClick={this.props.onRecover}
            className="mt-5 min-h-11 rounded-xl bg-emerald-900 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-950"
          >
            Return to a safe screen
          </button>
        </section>
      );
    }
    return this.props.children;
  }
}
