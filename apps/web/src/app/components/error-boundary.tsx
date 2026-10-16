import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

import { Button } from '@/shared/ui';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error | undefined;
}

export class ErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error('Uncaught error in React Component:', error, errorInfo);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, error: undefined });
  };

  public override render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="bg-background flex min-h-screen flex-col items-center justify-center p-6 text-center">
          <div className="border-border bg-card rounded-overlay shadow-raised max-w-md space-y-4 border p-8">
            <div className="bg-destructive/10 text-destructive rounded-pill mx-auto flex size-12 items-center justify-center">
              <AlertTriangle className="size-6" />
            </div>
            <h2 className="text-foreground text-heading font-bold">
              Đã xảy ra lỗi không mong muốn
            </h2>
            <p className="text-muted-foreground text-label sm:text-body">
              Ứng dụng vừa gặp sự cố gián đoạn. Vui lòng thử tải lại trang hoặc bấm nút thử lại bên
              dưới.
            </p>
            {this.state.error && (
              <pre className="text-caption bg-muted text-muted-foreground rounded-surface max-h-32 overflow-auto p-2 text-left">
                {this.state.error.message}
              </pre>
            )}
            <Button type="button" onClick={this.handleReset} size="xs" className="w-full">
              <RefreshCw className="size-4" />
              Thử lại
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
