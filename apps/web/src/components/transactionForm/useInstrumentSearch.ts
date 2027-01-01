import { useEffect, useState } from 'react';
import { marketSearchResponse, type TickerMatchDto } from '../../contracts';
import { apiRequest } from '../../lib/apiClient';

/** The market suggestions for what is typed as a symbol. Once an instrument is chosen (`picked`), nothing is searched. */
export function useInstrumentSearch(symbol: string, picked: boolean) {
  const [results, setResults] = useState<TickerMatchDto[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);

  // Trigger market autocomplete search when user types 3+ characters
  useEffect(() => {
    if (picked || symbol.trim().length < 3) return;

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const data = await apiRequest(`/api/market/search?q=${encodeURIComponent(symbol)}`, marketSearchResponse);
        setResults(data);
        setShowDropdown(data.length > 0);
        setHighlighted(data.length > 0 ? 0 : -1);
      } catch {
        // No suggestions: the symbol can still be typed by hand.
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [symbol, picked]);

  return {
    results,
    isSearching,
    highlighted,
    setHighlighted,
    /** A list found for earlier text is not shown once there is too little typed to search, or an instrument is chosen. */
    isOpen: showDropdown && !picked && symbol.trim().length >= 3,
    close: () => setShowDropdown(false),
    clear: () => {
      setResults([]);
      setShowDropdown(false);
      setHighlighted(-1);
    },
  };
}
