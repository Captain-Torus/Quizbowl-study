"use client";

import React, { useState, useEffect } from "react";
import {
  Search,
  Zap,
  BookOpen,
  Sparkles,
  Bookmark,
  BookmarkCheck,
  AlertTriangle,
  ExternalLink,
  Layers,
  Target,
  Gift,
  ArrowRight,
  Trash2,
  RotateCcw,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  History,
  Compass,
} from "lucide-react";
import { StudyGuide, BuzzwordItem } from "@/types/study";
import { buildHybridStudyGuide } from "@/lib/quizbowl-engine";

const STOCK_CATEGORIES = [
  {
    category: "Literature",
    accent: "text-rose-300 bg-rose-500/10 border-rose-500/20",
    topics: ["Frankenstein", "Hamlet"],
  },
  {
    category: "History",
    accent: "text-amber-300 bg-amber-500/10 border-amber-500/20",
    topics: ["Ottoman Empire", "Roman Empire"],
  },
  {
    category: "Science",
    accent: "text-emerald-300 bg-emerald-500/10 border-emerald-500/20",
    topics: ["Carbon", "DNA"],
  },
  {
    category: "Fine Arts",
    accent: "text-fuchsia-300 bg-fuchsia-500/10 border-fuchsia-500/20",
    topics: ["Ludwig van Beethoven", "The Rite of Spring"],
  },
  {
    category: "Mythology",
    accent: "text-orange-300 bg-orange-500/10 border-orange-500/20",
    topics: ["Apollo", "Thor"],
  },
  {
    category: "Religion",
    accent: "text-violet-300 bg-violet-500/10 border-violet-500/20",
    topics: ["Buddhism", "Islam"],
  },
  {
    category: "Geography",
    accent: "text-sky-300 bg-sky-500/10 border-sky-500/20",
    topics: ["Nile", "Danube"],
  },
  {
    category: "Philosophy",
    accent: "text-indigo-300 bg-indigo-500/10 border-indigo-500/20",
    topics: ["Immanuel Kant", "Aristotle"],
  },
  {
    category: "Social Science",
    accent: "text-teal-300 bg-teal-500/10 border-teal-500/20",
    topics: ["Sigmund Freud", "John Maynard Keynes"],
  },
];

export default function QuizbowlStudyPage() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guide, setGuide] = useState<StudyGuide | null>(null);

  // Study deck / Bookmarks + Search History persisted in localStorage
  const [deck, setDeck] = useState<StudyGuide[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<"study" | "deck" | "flashcards">("study");

  // Packet viewer state
  const [packetView, setPacketView] = useState<"tossups" | "bonuses">("tossups");
  const [revealedBonuses, setRevealedBonuses] = useState<Record<string, boolean>>({});

  // Flashcard state
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [flashcardFlipped, setFlashcardFlipped] = useState(false);

  // Custom API key modal
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [customApiKey, setCustomApiKey] = useState("");

  useEffect(() => {
    try {
      const savedDeck = localStorage.getItem("qb_study_deck_v1");
      if (savedDeck) setDeck(JSON.parse(savedDeck));
      const savedRecent = localStorage.getItem("qb_recent_searches_v1");
      if (savedRecent) setRecentSearches(JSON.parse(savedRecent));
      const savedKey = localStorage.getItem("qb_custom_api_key");
      if (savedKey) setCustomApiKey(savedKey);
    } catch {
      // ignore storage errors
    }
    // Load initial high-frequency canon card so teammates immediately see it in action
    handleSearch("Frankenstein");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveDeckToStorage = (nextDeck: StudyGuide[]) => {
    setDeck(nextDeck);
    try {
      localStorage.setItem("qb_study_deck_v1", JSON.stringify(nextDeck));
    } catch {
      // ignore
    }
  };

  const addRecentSearch = (title: string) => {
    setRecentSearches((prev) => {
      const next = [title, ...prev.filter((t) => t.toLowerCase() !== title.toLowerCase())].slice(
        0,
        8
      );
      try {
        localStorage.setItem("qb_recent_searches_v1", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSearch = async (searchTopic?: string) => {
    const target = (searchTopic ?? query).trim();
    if (!target) return;

    setQuery(target);
    setLoading(true);
    setError(null);
    setActiveTab("study");

    try {
      const data = await buildHybridStudyGuide(
        target,
        customApiKey || undefined
      );
      setGuide(data);
      addRecentSearch(data.canonicalTitle);
    } catch (err: any) {
      setError(err?.message || "Something went wrong fetching the study guide.");
    } finally {
      setLoading(false);
    }
  };

  const isBookmarked = guide
    ? deck.some(
        (d) => d.canonicalTitle.toLowerCase() === guide.canonicalTitle.toLowerCase()
      )
    : false;

  const toggleBookmark = () => {
    if (!guide) return;
    if (isBookmarked) {
      saveDeckToStorage(
        deck.filter(
          (d) => d.canonicalTitle.toLowerCase() !== guide.canonicalTitle.toLowerCase()
        )
      );
    } else {
      saveDeckToStorage([guide, ...deck]);
    }
  };

  const removeFromDeck = (canonicalTitle: string) => {
    saveDeckToStorage(
      deck.filter((d) => d.canonicalTitle.toLowerCase() !== canonicalTitle.toLowerCase())
    );
  };

  // Highlight buzzwords inside tossup text so users can visually spot stock triggers
  const highlightBuzzwords = (text: string, buzzwords: BuzzwordItem[]) => {
    if (!text) return null;
    const terms = buzzwords
      .map((b) => b.term.replace(/^["“]|["”]$/g, "").trim())
      .filter((t) => t.length >= 4)
      .sort((a, b) => b.length - a.length);

    if (terms.length === 0) return text;

    const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const regex = new RegExp(`(${escaped.join("|")})`, "gi");
    const parts = text.split(regex);

    return parts.map((part, i) => {
      const isMatch = terms.some((t) => t.toLowerCase() === part.toLowerCase());
      if (isMatch) {
        return (
          <mark
            key={i}
            className="bg-amber-500/25 text-amber-200 font-semibold px-1 rounded border border-amber-400/30"
          >
            {part}
          </mark>
        );
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div
            onClick={() => setActiveTab("study")}
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center text-slate-950 font-black text-lg shadow-lg shadow-amber-500/20">
              (*)
            </div>
            <div>
              <h1 className="font-bold text-lg tracking-tight text-white flex items-center gap-2">
                PowerMark
                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  QB Study Engine
                </span>
              </h1>
              <p className="text-xs text-slate-400 hidden sm:block">
                Type anything → Plain-English Summary + Power Clues + Real Packets
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab("study")}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition flex items-center gap-1.5 ${
                activeTab === "study"
                  ? "bg-amber-500 text-slate-950 font-semibold shadow-sm"
                  : "bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800"
              }`}
            >
              <Compass className="w-4 h-4" />
              Study Search
            </button>

            <button
              onClick={() => setActiveTab("deck")}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition flex items-center gap-1.5 ${
                activeTab === "deck"
                  ? "bg-amber-500 text-slate-950 font-semibold shadow-sm"
                  : "bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800"
              }`}
            >
              <Bookmark className="w-4 h-4" />
              My Deck
              <span className="ml-1 px-1.5 py-0.2 text-xs rounded-full bg-slate-800 text-amber-300">
                {deck.length}
              </span>
            </button>

            <button
              onClick={() => {
                setFlashcardIndex(0);
                setFlashcardFlipped(false);
                setActiveTab("flashcards");
              }}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition flex items-center gap-1.5 ${
                activeTab === "flashcards"
                  ? "bg-amber-500 text-slate-950 font-semibold shadow-sm"
                  : "bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800"
              }`}
            >
              <Layers className="w-4 h-4" />
              Flashcards
            </button>

            <button
              onClick={() => setShowKeyModal(true)}
              title="Configure AI API Key"
              className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 transition"
            >
              <KeyRound className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-6">
        {/* Search Hero Bar (always accessible on Study tab) */}
        {activeTab === "study" && (
          <section className="bg-gradient-to-b from-slate-900/90 to-slate-900/40 border border-slate-800/90 rounded-2xl p-5 sm:p-6 shadow-xl">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSearch();
              }}
              className="relative flex flex-col sm:flex-row gap-3"
            >
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder='Search any person, work, battle, place, or concept — typos OK! (e.g. "Frankenstein", "Ottoman Empire", "DNA")'
                  className="w-full pl-12 pr-4 py-3.5 bg-slate-950 border border-slate-700/80 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/70 focus:border-amber-500 text-base"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold text-base shadow-lg shadow-amber-500/20 disabled:opacity-50 transition flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              >
                <Zap className="w-5 h-5 fill-slate-950" />
                {loading ? "Mining Packets..." : "Power Study"}
              </button>
            </form>

            {/* Top 2 Most Common Stock Answers by Category */}
            <div className="mt-4 space-y-2">
              <div className="text-xs font-medium text-slate-400">
                Top stock answers by category:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {STOCK_CATEGORIES.map((group) => (
                  <div
                    key={group.category}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800/80 flex-wrap"
                  >
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0 ${group.accent}`}
                    >
                      {group.category}
                    </span>
                    {group.topics.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => handleSearch(topic)}
                        className="text-xs px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 hover:border-amber-500/40 transition cursor-pointer"
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Searches */}
            {recentSearches.length > 1 && (
              <div className="mt-3 pt-3 border-t border-slate-800/60 flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <History className="w-3.5 h-3.5" /> Recent:
                </span>
                {recentSearches.map((title) => (
                  <button
                    key={title}
                    onClick={() => handleSearch(title)}
                    className="text-xs text-slate-400 hover:text-amber-300 underline-offset-2 hover:underline px-1.5 py-0.5 cursor-pointer"
                  >
                    {title}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Loading Skeleton */}
        {loading && activeTab === "study" && (
          <div className="space-y-4 animate-pulse">
            <div className="h-44 bg-slate-900/70 rounded-2xl border border-slate-800 p-6 flex flex-col justify-between">
              <div className="h-6 w-48 bg-slate-800 rounded" />
              <div className="space-y-2">
                <div className="h-4 w-full bg-slate-800 rounded" />
                <div className="h-4 w-5/6 bg-slate-800 rounded" />
                <div className="h-4 w-3/4 bg-slate-800 rounded" />
              </div>
              <div className="text-xs text-amber-400/80">
                Resolving spelling → Pulling real tossups & bonuses from QBReader → Extracting (*) power clues...
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="h-56 bg-slate-900/70 rounded-2xl border border-slate-800" />
              <div className="h-56 bg-slate-900/70 rounded-2xl border border-slate-800" />
              <div className="h-56 bg-slate-900/70 rounded-2xl border border-slate-800" />
            </div>
          </div>
        )}

        {/* Error Display */}
        {error && activeTab === "study" && (
          <div className="p-4 rounded-xl bg-rose-950/50 border border-rose-800 text-rose-200 flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
            <span className="text-sm">{error}</span>
          </div>
        )}

        {/* STUDY CARD VIEW */}
        {!loading && guide && activeTab === "study" && (
          <div className="space-y-6">
            {/* Typo Auto-Correction Banner */}
            {guide.correctedFromTypo && (
              <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-sm flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    Auto-corrected your search{" "}
                    <span className="line-through text-slate-400">
                      &ldquo;{guide.rawQuery}&rdquo;
                    </span>{" "}
                    →{" "}
                    <strong className="text-white font-semibold">
                      {guide.canonicalTitle}
                    </strong>
                  </span>
                </div>
                <span className="text-xs text-amber-300/80">
                  {guide.totalTossupsFound} tossups · {guide.totalBonusesFound} bonuses found
                </span>
              </div>
            )}

            {/* 1. TOPIC HEADER & PLAIN-ENGLISH EXPLANATION */}
            <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <div className="flex flex-col lg:flex-row gap-6 justify-between">
                <div className="flex-1 space-y-4">
                  {/* Category + Packet badges */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      {guide.category} · {guide.subcategory}
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-xs bg-slate-800 text-slate-300 border border-slate-700">
                      {guide.totalTossupsFound} Past Tossups
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-xs bg-slate-800 text-slate-300 border border-slate-700">
                      {guide.totalBonusesFound} Past Bonuses
                    </span>
                  </div>

                  {/* Title & Subtitle */}
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                        {guide.canonicalTitle}
                      </h2>
                      <p className="text-base text-amber-300/90 font-medium mt-1">
                        {guide.subtitle}
                      </p>
                    </div>

                    {/* Save to Study Deck Button */}
                    <button
                      onClick={toggleBookmark}
                      className={`px-4 py-2 rounded-xl text-sm font-semibold border transition flex items-center gap-2 shrink-0 cursor-pointer ${
                        isBookmarked
                          ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                          : "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200"
                      }`}
                    >
                      {isBookmarked ? (
                        <>
                          <BookmarkCheck className="w-4 h-4 text-emerald-400" />
                          Saved in Deck
                        </>
                      ) : (
                        <>
                          <Bookmark className="w-4 h-4" />
                          Save to Deck
                        </>
                      )}
                    </button>
                  </div>

                  {/* Plain-English "What is it?" Explanation */}
                  <div className="bg-slate-950/70 border border-slate-800/90 rounded-xl p-4 sm:p-5 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400">
                      <BookOpen className="w-4 h-4" />
                      Plain-English Breakdown — What Is It?
                    </div>
                    {guide.simpleSummary.map((para, idx) => (
                      <p
                        key={idx}
                        className="text-slate-200 leading-relaxed text-[15px]"
                      >
                        {para}
                      </p>
                    ))}

                    {/* Why Quizbowl Loves It */}
                    <div className="pt-3 mt-3 border-t border-slate-800/80 flex items-start gap-2.5">
                      <Zap className="w-4 h-4 text-amber-400 shrink-0 mt-1" />
                      <p className="text-xs sm:text-sm text-amber-200/90 leading-relaxed">
                        <strong className="text-amber-300">How Quizbowl Asks It: </strong>
                        {guide.whyQuizbowlLovesIt}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Right Column: Thumbnail + Quick Facts */}
                <div className="lg:w-80 shrink-0 flex flex-col gap-4">
                  {guide.thumbnailUrl && (
                    <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 flex items-center justify-center max-h-52">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={guide.thumbnailUrl}
                        alt={guide.canonicalTitle}
                        className="object-contain max-h-52 w-full"
                      />
                    </div>
                  )}

                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Quick Study Facts
                    </h3>
                    <div className="space-y-2 text-sm">
                      {guide.quickFacts.map((fact, idx) => (
                        <div
                          key={idx}
                          className="border-b border-slate-800/60 pb-2 last:border-none last:pb-0"
                        >
                          <div className="text-xs text-slate-400">{fact.label}</div>
                          <div className="text-slate-200 font-medium">{fact.value}</div>
                        </div>
                      ))}
                    </div>
                    {guide.wikipediaUrl && (
                      <a
                        href={guide.wikipediaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 pt-1"
                      >
                        Read full Wikipedia reference
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* 2. HIGH-FREQUENCY STOCK BUZZWORDS ("INSTANT TRIGGERS") */}
            <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Zap className="w-5 h-5 text-amber-400" />
                    High-Frequency Stock Buzzwords & Trigger Terms
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Mined directly from past tossups for{" "}
                    <strong className="text-slate-200">{guide.canonicalTitle}</strong>.
                    Click any buzzword to open a study sheet for it!
                  </p>
                </div>
                <span className="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-lg">
                  ⚡ = Often appears in (*) Power
                </span>
              </div>

              {guide.buzzwords.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No recurring proper-noun buzzwords extracted for this query.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {guide.buzzwords.map((bw, idx) => (
                    <div
                      key={idx}
                      className="group bg-slate-950/80 hover:bg-slate-950 border border-slate-800 hover:border-amber-500/50 rounded-xl p-3.5 flex flex-col justify-between gap-2 transition"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            onClick={() =>
                              handleSearch(bw.term.replace(/^["“]|["”]$/g, ""))
                            }
                            className="font-bold text-left text-amber-300 group-hover:text-amber-200 hover:underline flex items-center gap-1.5 cursor-pointer"
                          >
                            {bw.isPower && (
                              <span title="Frequently appears in (*) Power!">⚡</span>
                            )}
                            <span>{bw.term}</span>
                          </button>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 shrink-0">
                            {bw.frequency}x in packets
                          </span>
                        </div>
                        <p className="text-xs text-slate-300/90 leading-relaxed line-clamp-3">
                          {bw.context}
                        </p>
                      </div>

                      <button
                        onClick={() =>
                          handleSearch(bw.term.replace(/^["“]|["”]$/g, ""))
                        }
                        className="text-[11px] text-slate-400 hover:text-amber-300 flex items-center gap-1 self-end pt-1 cursor-pointer"
                      >
                        Study this term <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 3. THE CLUE PYRAMID (EARLY POWER -> MIDDLE STOCK -> GIVEAWAY) */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Layers className="w-5 h-5 text-sky-400" />
                    The Clue Pyramid: Early Power (*) → Middle → Giveaway
                  </h3>
                  <p className="text-xs text-slate-400">
                    Learn the clues from top (hardest 15-point power clues) to bottom (10-point giveaway).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Early Power (*) Clues */}
                <div className="bg-gradient-to-b from-amber-950/30 to-slate-900/80 border border-amber-500/30 rounded-2xl p-5 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
                      1. Early Power Clues (*)
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-semibold">
                      15 Pts
                    </span>
                  </div>
                  <p className="text-xs text-amber-200/70">
                    First-sentence lead-ins that appear <strong>before</strong> the (*) mark:
                  </p>
                  <div className="space-y-3">
                    {guide.cluePyramid.powerClues.map((c, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-slate-950/80 border border-amber-500/20 space-y-1.5"
                      >
                        <p className="text-sm text-slate-100 leading-relaxed">
                          {highlightBuzzwords(c.clue, guide.buzzwords)}
                        </p>
                        <p className="text-[11px] text-amber-300/80">
                          {c.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Middle Stock Clues */}
                <div className="bg-gradient-to-b from-sky-950/30 to-slate-900/80 border border-sky-500/30 rounded-2xl p-5 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                      <Target className="w-4 h-4 text-sky-400" />
                      2. Middle Stock Clues
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 font-semibold">
                      Confirm Buzz
                    </span>
                  </div>
                  <p className="text-xs text-sky-200/70">
                    Classic body clues right after (*) that lock in the answer:
                  </p>
                  <div className="space-y-3">
                    {guide.cluePyramid.middleClues.map((c, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-slate-950/80 border border-sky-500/20 space-y-1.5"
                      >
                        <p className="text-sm text-slate-100 leading-relaxed">
                          {highlightBuzzwords(c.clue, guide.buzzwords)}
                        </p>
                        <p className="text-[11px] text-sky-300/80">
                          {c.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Giveaway Clues + Confusables */}
                <div className="space-y-4 flex flex-col justify-between">
                  <div className="bg-gradient-to-b from-emerald-950/30 to-slate-900/80 border border-emerald-500/30 rounded-2xl p-5 space-y-3.5 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                        <Gift className="w-4 h-4 text-emerald-400" />
                        3. Giveaway Identifiers
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 font-semibold">
                        For 10 Pts
                      </span>
                    </div>
                    <p className="text-xs text-emerald-200/70">
                      How tossups wrap up in the final sentence:
                    </p>
                    <div className="space-y-3">
                      {guide.cluePyramid.giveawayClues.map((c, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-slate-950/80 border border-emerald-500/20 space-y-1.5"
                        >
                          <p className="text-sm text-slate-100 leading-relaxed">
                            {highlightBuzzwords(c.clue, guide.buzzwords)}
                          </p>
                          <p className="text-[11px] text-emerald-300/80">
                            {c.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Confusables / Neg-Bait Warnings */}
                  {guide.confusables.length > 0 && (
                    <div className="bg-gradient-to-b from-rose-950/35 to-slate-900/80 border border-rose-500/30 rounded-2xl p-5 space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-rose-300">
                        <AlertTriangle className="w-4 h-4 text-rose-400" />
                        Don&apos;t Neg! (Confusables & Traps)
                      </div>
                      <div className="space-y-2.5">
                        {guide.confusables.map((conf, idx) => (
                          <div
                            key={idx}
                            className="p-3 rounded-xl bg-slate-950/80 border border-rose-500/20 text-xs space-y-1"
                          >
                            <button
                              onClick={() => handleSearch(conf.term)}
                              className="font-bold text-rose-300 hover:underline cursor-pointer"
                            >
                              vs. {conf.term} →
                            </button>
                            <p className="text-slate-300 leading-relaxed">
                              {conf.howToDistinguish}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* 4. REAL PAST PACKET EXAMPLES (FROM QBREADER) */}
            <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    Real Past Tournament Packets (from QBReader)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Notice how the <strong className="text-amber-300">highlighted buzzwords</strong>{" "}
                    and <strong className="text-amber-300">(*) power marker</strong> appear in real competition questions.
                  </p>
                </div>

                {/* Toggle Tossups vs Bonuses */}
                <div className="flex items-center gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
                  <button
                    onClick={() => setPacketView("tossups")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      packetView === "tossups"
                        ? "bg-amber-500 text-slate-950"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Tossups ({guide.realTossups.length})
                  </button>
                  <button
                    onClick={() => setPacketView("bonuses")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      packetView === "bonuses"
                        ? "bg-amber-500 text-slate-950"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Bonuses ({guide.realBonuses.length})
                  </button>
                </div>
              </div>

              {packetView === "tossups" ? (
                <div className="space-y-4">
                  {guide.realTossups.map((tu, idx) => (
                    <div
                      key={tu.id || idx}
                      className="bg-slate-950/90 border border-slate-800 rounded-xl p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-200 bg-slate-800 px-2.5 py-1 rounded-md">
                          {tu.setName}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                            {tu.category} · {tu.subcategory}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                            Difficulty {tu.difficulty}/10
                          </span>
                        </div>
                      </div>

                      <div className="text-[15px] leading-relaxed text-slate-200 space-x-1">
                        {/* Power part */}
                        {tu.powerPart && (
                          <span className="text-slate-100">
                            {highlightBuzzwords(tu.powerPart, guide.buzzwords)}
                          </span>
                        )}
                        {tu.hasPowerMark && (
                          <span className="inline-block mx-1.5 px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-black text-xs align-middle shadow">
                            (*) POWER
                          </span>
                        )}
                        {/* Body part */}
                        {tu.bodyPart && (
                          <span className="text-slate-300">
                            {highlightBuzzwords(tu.bodyPart, guide.buzzwords)}
                          </span>
                        )}
                        {/* Giveaway part */}
                        {tu.giveawayPart && (
                          <span className="text-emerald-300/90 font-medium">
                            {" "}
                            {highlightBuzzwords(tu.giveawayPart, guide.buzzwords)}
                          </span>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                        <span className="text-slate-400">
                          ANSWER:{" "}
                          <strong className="text-emerald-400 font-bold text-sm">
                            {tu.answer}
                          </strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  {guide.realBonuses.map((bon, idx) => {
                    const isRevealed = !!revealedBonuses[bon.id];
                    return (
                      <div
                        key={bon.id || idx}
                        className="bg-slate-950/90 border border-slate-800 rounded-xl p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-200 bg-slate-800 px-2.5 py-1 rounded-md">
                            {bon.setName}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                              Difficulty {bon.difficulty}/10
                            </span>
                            <button
                              onClick={() =>
                                setRevealedBonuses((prev) => ({
                                  ...prev,
                                  [bon.id]: !prev[bon.id],
                                }))
                              }
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
                            >
                              {isRevealed ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" /> Hide Answers
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5" /> Show Answers
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        <p className="text-sm font-medium text-amber-200/90">
                          {bon.leadin}
                        </p>

                        <div className="space-y-2.5 pl-3 border-l-2 border-slate-800">
                          {bon.parts.map((p, pIdx) => (
                            <div key={pIdx} className="space-y-1 text-sm">
                              <p className="text-slate-200">
                                <span className="font-bold text-amber-400 mr-1.5">
                                  [{p.value}]
                                </span>
                                {highlightBuzzwords(p.question, guide.buzzwords)}
                              </p>
                              <p className="text-xs">
                                <span className="text-slate-500">ANSWER: </span>
                                {isRevealed ? (
                                  <strong className="text-emerald-400">
                                    {p.answer}
                                  </strong>
                                ) : (
                                  <button
                                    onClick={() =>
                                      setRevealedBonuses((prev) => ({
                                        ...prev,
                                        [bon.id]: true,
                                      }))
                                    }
                                    className="text-slate-400 hover:text-amber-300 italic underline cursor-pointer"
                                  >
                                    Click to reveal answer
                                  </button>
                                )}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 5. RABBIT-HOLE RELATED TOPICS */}
            {guide.relatedTopics.length > 0 && (
              <section className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Keep Studying — Connected Answerlines & Rabbit Holes
                </h4>
                <div className="flex flex-wrap gap-2">
                  {guide.relatedTopics.map((topic) => (
                    <button
                      key={topic}
                      onClick={() => handleSearch(topic)}
                      className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-amber-500/15 text-slate-200 hover:text-amber-300 border border-slate-800 hover:border-amber-500/40 text-xs font-medium transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{topic}</span>
                      <ArrowRight className="w-3 h-3 opacity-70" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* MY STUDY DECK TAB */}
        {activeTab === "deck" && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-white">
                  My Saved Study Deck ({deck.length})
                </h2>
                <p className="text-sm text-slate-400">
                  Topics you bookmarked for review. Click any card to open its full study guide.
                </p>
              </div>
              {deck.length > 0 && (
                <button
                  onClick={() => {
                    setFlashcardIndex(0);
                    setFlashcardFlipped(false);
                    setActiveTab("flashcards");
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer"
                >
                  <Layers className="w-4 h-4" />
                  Practice as Flashcards
                </button>
              )}
            </div>

            {deck.length === 0 ? (
              <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-12 text-center space-y-3">
                <Bookmark className="w-10 h-10 text-slate-600 mx-auto" />
                <h3 className="text-lg font-semibold text-slate-300">
                  Your Study Deck is empty
                </h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Search any topic and click &ldquo;Save to Deck&rdquo; to build your personal Quizbowl power-study collection.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {deck.map((item) => (
                  <div
                    key={item.id}
                    className="bg-slate-900/80 border border-slate-800 hover:border-amber-500/40 rounded-2xl p-5 flex flex-col justify-between gap-4 transition"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300">
                          {item.category} · {item.subcategory}
                        </span>
                        <button
                          onClick={() => removeFromDeck(item.canonicalTitle)}
                          className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                          title="Remove from deck"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <h3
                        onClick={() => {
                          setGuide(item);
                          setActiveTab("study");
                        }}
                        className="text-xl font-bold text-white hover:text-amber-300 cursor-pointer"
                      >
                        {item.canonicalTitle}
                      </h3>
                      <p className="text-xs text-amber-300/80">{item.subtitle}</p>
                      <p className="text-sm text-slate-300 line-clamp-2">
                        {item.simpleSummary[0]}
                      </p>

                      <div className="flex flex-wrap gap-1.5 pt-2">
                        {item.buzzwords.slice(0, 5).map((bw, idx) => (
                          <span
                            key={idx}
                            className="text-[11px] px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-amber-200"
                          >
                            {bw.isPower ? "⚡ " : ""}
                            {bw.term}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setGuide(item);
                        setActiveTab("study");
                      }}
                      className="w-full py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-amber-300 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      Open Full Study Sheet <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* FLASHCARDS TAB */}
        {activeTab === "flashcards" && (
          <section className="max-w-2xl mx-auto space-y-6 py-4">
            {deck.length === 0 && !guide ? (
              <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-12 text-center space-y-3">
                <p className="text-slate-400">
                  Save at least one topic to your deck (or search a topic first) to use Flashcard mode!
                </p>
              </div>
            ) : (
              (() => {
                const cards = deck.length > 0 ? deck : guide ? [guide] : [];
                const activeCard = cards[flashcardIndex % cards.length];
                return (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-sm text-slate-400">
                      <span>
                        Card {(flashcardIndex % cards.length) + 1} of {cards.length}
                      </span>
                      <span>Click card to flip between Clues & Answer</span>
                    </div>

                    <div
                      onClick={() => setFlashcardFlipped(!flashcardFlipped)}
                      className="min-h-80 bg-gradient-to-b from-slate-900 to-slate-950 border-2 border-amber-500/40 rounded-3xl p-8 flex flex-col justify-between cursor-pointer shadow-2xl select-none transition hover:border-amber-400"
                    >
                      <div className="flex items-center justify-between text-xs text-amber-300">
                        <span className="uppercase font-bold tracking-wider">
                          {flashcardFlipped
                            ? "ANSWER & SUMMARY"
                            : `FRONT: POWER CLUES & BUZZWORDS (${activeCard.subcategory})`}
                        </span>
                        <span className="flex items-center gap-1 text-slate-400">
                          <RotateCcw className="w-3.5 h-3.5" /> Flip
                        </span>
                      </div>

                      {!flashcardFlipped ? (
                        <div className="space-y-4 my-auto py-4">
                          <div className="space-y-2">
                            <div className="text-xs font-semibold text-slate-400">
                              Stock Trigger Buzzwords:
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {activeCard.buzzwords.slice(0, 6).map((b, i) => (
                                <span
                                  key={i}
                                  className="px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200 font-semibold text-sm"
                                >
                                  ⚡ {b.term}
                                </span>
                              ))}
                            </div>
                          </div>

                          {activeCard.cluePyramid.powerClues[0] && (
                            <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
                              <div className="text-xs text-amber-400 font-bold">
                                Early (*) Power Clue:
                              </div>
                              <p className="text-sm text-slate-200 leading-relaxed">
                                {activeCard.cluePyramid.powerClues[0].clue}
                              </p>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3 my-auto py-4">
                          <h3 className="text-3xl font-black text-emerald-400">
                            {activeCard.canonicalTitle}
                          </h3>
                          <p className="text-sm text-amber-300 font-medium">
                            {activeCard.subtitle}
                          </p>
                          <p className="text-sm text-slate-200 leading-relaxed">
                            {activeCard.simpleSummary[0]}
                          </p>
                        </div>
                      )}

                      <div className="text-center text-xs text-slate-500">
                        Tap anywhere on card to flip
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <button
                        onClick={() => {
                          setFlashcardFlipped(false);
                          setFlashcardIndex(
                            (prev) => (prev - 1 + cards.length) % cards.length
                          );
                        }}
                        className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-sm font-medium cursor-pointer"
                      >
                        ← Previous Card
                      </button>
                      <button
                        onClick={() => setFlashcardFlipped(!flashcardFlipped)}
                        className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm cursor-pointer"
                      >
                        {flashcardFlipped ? "Show Clues" : "Reveal Answer"}
                      </button>
                      <button
                        onClick={() => {
                          setFlashcardFlipped(false);
                          setFlashcardIndex((prev) => (prev + 1) % cards.length);
                        }}
                        className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-sm font-medium cursor-pointer"
                      >
                        Next Card →
                      </button>
                    </div>
                  </div>
                );
              })()
            )}
          </section>
        )}
      </main>

      {/* API Key Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-white flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-400" />
                AI Synthesis & Engine Settings
              </h3>
              <button
                onClick={() => setShowKeyModal(false)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              PowerMark combines <strong>QBReader&apos;s live packet database</strong> +{" "}
              <strong>Wikipedia typo-resolution</strong> with optional LLM synthesis. If an API key has depleted quota, PowerMark automatically uses its built-in{" "}
              <strong className="text-amber-300">Deep Packet Mining Engine</strong> so every search still works seamlessly.
            </p>

            {guide?.apiNotice && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-1">
                <div className="font-bold">Current API Key Status:</div>
                <div>{guide.apiNotice}</div>
                <div className="text-emerald-300 font-medium pt-1">
                  ✓ Deep Packet Mining Fallback is active and serving real QBReader clues.
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Optional Custom Gemini or OpenAI API Key:
              </label>
              <input
                type="password"
                value={customApiKey}
                onChange={(e) => setCustomApiKey(e.target.value)}
                placeholder="Paste AIza... (Gemini) or sk-... (OpenAI) key"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  try {
                    localStorage.setItem("qb_custom_api_key", customApiKey);
                  } catch {
                    // ignore
                  }
                  setShowKeyModal(false);
                  if (guide) handleSearch(guide.canonicalTitle);
                }}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Save & Refresh
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
