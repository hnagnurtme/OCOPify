import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { StrictMode } from 'react';
import { MemoryRouter, type MemoryRouterProps } from 'react-router-dom';

interface RenderAppOptions extends Omit<RenderOptions, 'wrapper'> {
  routerProps?: Partial<MemoryRouterProps>;
  strictMode?: boolean;
  queryClient?: QueryClient;
}

export function renderApp(
  ui: ReactElement,
  {
    routerProps,
    strictMode = false,
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    }),
    ...renderOptions
  }: RenderAppOptions = {},
): ReturnType<typeof render> {
  const Wrapper = ({ children }: { children: ReactNode }) => {
    const wrapped = (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter {...routerProps}>{children}</MemoryRouter>
      </QueryClientProvider>
    );

    return strictMode ? <StrictMode>{wrapped}</StrictMode> : wrapped;
  };

  return render(ui, { wrapper: Wrapper, ...renderOptions });
}
