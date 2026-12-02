"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { Input } from "@/ui/Input";

const SearchContext = createContext<
  { query: string; setQuery: (query: string) => void } | undefined
>(undefined);

export function LeaderboardSearchProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [query, setQuery] = useState("");
  return (
    <SearchContext.Provider value={{ query, setQuery }}>
      {children}
    </SearchContext.Provider>
  );
}

export function LeaderboardSearchBox() {
  const { query, setQuery } = useLeaderboardSearch();
  return (
    <Input
      icon={Search}
      type="search"
      value={query}
      onChange={(event) => setQuery(event.target.value)}
      placeholder="Search players on this page"
      aria-label="Search players on this page"
      size="sm"
      className="w-full sm:w-40 xl:w-48"
    />
  );
}

export function useLeaderboardSearch() {
  const value = useContext(SearchContext);
  if (!value) throw new Error("Leaderboard search needs its provider");
  return value;
}
