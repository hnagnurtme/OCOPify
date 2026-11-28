import { create } from 'zustand';

interface SearchDiscoveryState {
  recentSearches: string[];
  remember: (query: string) => void;
  remove: (query: string) => void;
  clear: () => void;
}

export const useSearchDiscoveryStore = create<SearchDiscoveryState>((set) => ({
  recentSearches: [],
  remember: (query) => {
    const term = query.trim();
    if (!term) return;
    set((state) => ({
      recentSearches: [
        term,
        ...state.recentSearches.filter(
          (value) => value.toLocaleLowerCase('vi') !== term.toLocaleLowerCase('vi'),
        ),
      ].slice(0, 5),
    }));
  },
  remove: (query) => {
    set((state) => ({ recentSearches: state.recentSearches.filter((value) => value !== query) }));
  },
  clear: () => {
    set({ recentSearches: [] });
  },
}));
