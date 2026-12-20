// Every page starts here: mount(<Page />) from its main.tsx.
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import '@/styles/globals.css';
import { queryClient } from '@/lib/api';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { ConfirmHost } from '@/components/shared/confirm';

export function mount(page: ReactNode) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          {page}
          <Toaster position="bottom-right" duration={4000} closeButton />
          <ConfirmHost />
        </TooltipProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
