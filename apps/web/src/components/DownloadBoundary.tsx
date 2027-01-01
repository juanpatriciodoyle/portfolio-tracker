import { Component, type ReactNode } from 'react';

interface DownloadBoundaryProps {
  /** Shown in place of the children when their download fails. */
  fallback: ReactNode;
  children: ReactNode;
}

/** Goes round something loaded with `lazy`: without it, a download that fails takes the whole screen down. */
export default class DownloadBoundary extends Component<DownloadBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
