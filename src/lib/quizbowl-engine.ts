import {
  BuzzwordItem,
  ConfusableItem,
  PyramidClue,
  RealBonusExample,
  RealTossupExample,
  StudyGuide,
} from "@/types/study";

const USER_AGENT = "QuizbowlPowerStudy/1.0 (https://qbreader.org; educational study tool)";

interface WikiInfo {
  canonicalTitle: string;
  correctedFromTypo: boolean;
  subtitle: string;
  extractParagraphs: string[];
  thumbnailUrl?: string;
  wikipediaUrl?: string;
  relatedLinks: string[];
}

/**
 * Step 1: Resolve typos and fetch plain-English context from Wikipedia
 */
export async function resolveTopicWithWikipedia(rawQuery: string): Promise<WikiInfo> {
  const cleaned = rawQuery.trim();
  let targetTitle = cleaned;
  let correctedFromTypo = false;

  try {
    // 1. Run Wikipedia search with typo suggestion enabled
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      cleaned
    )}&format=json&srlimit=5`;
    const searchRes = await fetch(searchUrl, {
      headers: { "User-Agent": USER_AGENT },
      next: { revalidate: 3600 },
    });
    const searchData = await searchRes.json();

    const suggestion: string | undefined = searchData?.query?.searchinfo?.suggestion;
    const firstHitTitle: string | undefined = searchData?.query?.search?.[0]?.title;

    // If Wikipedia suggests a spelling correction (e.g., "Libiria" -> "liberia", "missiouri river" -> "missouri river", "weathering hieghts" -> "wuthering heights")
    if (suggestion) {
      const suggestionSearchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        suggestion
      )}&format=json&srlimit=3`;
      const sugRes = await fetch(suggestionSearchUrl, {
        headers: { "User-Agent": USER_AGENT },
        next: { revalidate: 3600 },
      });
      const sugData = await sugRes.json();
      const sugTopHit = sugData?.query?.search?.[0]?.title;

      // Prefer the suggestion's top article if the raw query had 0 hits or hit a "List of..." page due to a typo match
      if (
        sugTopHit &&
        (!firstHitTitle ||
          firstHitTitle.startsWith("List of") ||
          firstHitTitle.toLowerCase() !== cleaned.toLowerCase())
      ) {
        targetTitle = sugTopHit;
        correctedFromTypo = targetTitle.toLowerCase() !== cleaned.toLowerCase();
      } else if (firstHitTitle) {
        targetTitle = firstHitTitle;
        correctedFromTypo = targetTitle.toLowerCase() !== cleaned.toLowerCase();
      }
    } else if (firstHitTitle) {
      targetTitle = firstHitTitle;
      correctedFromTypo = targetTitle.toLowerCase() !== cleaned.toLowerCase();
    }

    // 2. Fetch summary + full intro paragraphs + links from Wikipedia
    const [summaryRes, detailRes] = await Promise.all([
      fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
          targetTitle.replace(/ /g, "_")
        )}`,
        { headers: { "User-Agent": USER_AGENT }, next: { revalidate: 3600 } }
      ),
      fetch(
        `https://en.wikipedia.org/w/api.php?action=query&prop=extracts|links&exintro=1&explaintext=1&pllimit=30&plnamespace=0&redirects=1&titles=${encodeURIComponent(
          targetTitle
        )}&format=json`,
        { headers: { "User-Agent": USER_AGENT }, next: { revalidate: 3600 } }
      ),
    ]);

    let subtitle = "Quizbowl Topic";
    let thumbnailUrl: string | undefined;
    let wikipediaUrl: string | undefined;
    let extractParagraphs: string[] = [];
    let relatedLinks: string[] = [];

    if (summaryRes.ok) {
      const summaryData = await summaryRes.json();
      if (summaryData.title) {
        targetTitle = summaryData.title;
        correctedFromTypo = targetTitle.toLowerCase() !== cleaned.toLowerCase();
      }
      if (summaryData.description) {
        subtitle =
          summaryData.description.charAt(0).toUpperCase() +
          summaryData.description.slice(1);
      }
      thumbnailUrl = summaryData.thumbnail?.source;
      wikipediaUrl = summaryData.content_urls?.desktop?.page;
      if (summaryData.extract) {
        extractParagraphs = [summaryData.extract];
      }
    }

    if (detailRes.ok) {
      const detailData = await detailRes.json();
      const pages = detailData?.query?.pages || {};
      const pageObj: any = Object.values(pages)[0];
      if (pageObj?.extract) {
        const paras = pageObj.extract
          .split(/\n+/)
          .map((p: string) => p.trim())
          .filter((p: string) => p.length > 40);
        if (paras.length > 0) {
          extractParagraphs = paras.slice(0, 3);
        }
      }
      if (Array.isArray(pageObj?.links)) {
        relatedLinks = pageObj.links
          .map((l: any) => l.title)
          .filter(
            (t: string) =>
              t &&
              !t.startsWith("ISBN") &&
              !t.startsWith("List of") &&
              !t.includes("(identifier)") &&
              t.length > 3
          )
          .slice(0, 12);
      }
    }

    return {
      canonicalTitle: targetTitle,
      correctedFromTypo,
      subtitle,
      extractParagraphs,
      thumbnailUrl,
      wikipediaUrl,
      relatedLinks,
    };
  } catch {
    return {
      canonicalTitle: cleaned,
      correctedFromTypo: false,
      subtitle: "Quizbowl Study Topic",
      extractParagraphs: [],
      relatedLinks: [],
    };
  }
}

/**
 * Clean answer string to primary answer before brackets/parentheses
 */
export function getPrimaryAnswer(answerSanitized: string): string {
  return (answerSanitized || "")
    .split(/[\[<\(]/)[0]
    .replace(/^(the|a|an)\s+/i, "")
    .trim();
}

/**
 * Split a sanitized tossup into Power (before (*)), Body, and Giveaway ("For 10 points...")
 */
export function splitTossupZones(questionSanitized: string): {
  hasPowerMark: boolean;
  powerPart: string;
  bodyPart: string;
  giveawayPart: string;
} {
  const text = (questionSanitized || "").replace(/\s+/g, " ").trim();
  const hasPowerMark = text.includes("(*)");

  let beforeGiveaway = text;
  let giveawayPart = "";

  // Match "For 10 points", "For ten points", "FTP,"
  const ftpRegex = /(?:For\s+(?:10|ten)\s+points|FTP)\b[^.]*\.?$/i;
  const ftpMatch = text.match(ftpRegex);
  if (ftpMatch && ftpMatch.index !== undefined) {
    beforeGiveaway = text.slice(0, ftpMatch.index).trim();
    giveawayPart = text.slice(ftpMatch.index).trim();
  } else {
    // Fallback: last sentence
    const sentences = text.split(/(?<=[.!?])\s+/);
    if (sentences.length > 1) {
      giveawayPart = sentences[sentences.length - 1];
      beforeGiveaway = sentences.slice(0, -1).join(" ");
    }
  }

  if (hasPowerMark) {
    const parts = beforeGiveaway.split("(*)");
    return {
      hasPowerMark: true,
      powerPart: parts[0].trim(),
      bodyPart: parts.slice(1).join(" ").trim(),
      giveawayPart,
    };
  }

  // If packet didn't use (*), treat the first sentence as early lead-in
  const sentences = beforeGiveaway.split(/(?<=[.!?])\s+/);
  return {
    hasPowerMark: false,
    powerPart: sentences[0] || "",
    bodyPart: sentences.slice(1).join(" "),
    giveawayPart,
  };
}

/**
 * Step 2: Query QBReader API for real past tossups and bonuses
 */
export async function fetchQBReaderPackets(canonicalTitle: string) {
  const cleanTitle = canonicalTitle.replace(/\s*\([^)]*\)\s*/g, "").trim();

  const fetchQuery = async (exactPhrase: boolean, searchType: "answer" | "all") => {
    const url = `https://www.qbreader.org/api/query?queryString=${encodeURIComponent(
      cleanTitle
    )}&searchType=${searchType}&exactPhrase=${exactPhrase}&maxReturnLength=45`;
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      next: { revalidate: 1800 },
    });
    if (!res.ok) return null;
    return res.json();
  };

  let data = await fetchQuery(true, "answer");
  if (!data || (data.tossups?.questionArray?.length || 0) < 5) {
    const fallbackData = await fetchQuery(false, "answer");
    if (
      fallbackData &&
      (fallbackData.tossups?.questionArray?.length || 0) >
        (data?.tossups?.questionArray?.length || 0)
    ) {
      data = fallbackData;
    }
  }

  // If still very few results (e.g. ultra-specific term), search all text
  if (!data || (data.tossups?.questionArray?.length || 0) < 2) {
    const allData = await fetchQuery(true, "all");
    if (allData && (allData.tossups?.questionArray?.length || 0) > 0) {
      data = allData;
    }
  }

  const rawTossups: any[] = data?.tossups?.questionArray || [];
  const rawBonuses: any[] = data?.bonuses?.questionArray || [];
  const totalTossupsFound: number = data?.tossups?.count || rawTossups.length;
  const totalBonusesFound: number = data?.bonuses?.count || rawBonuses.length;

  const targetLower = cleanTitle.toLowerCase().replace(/^(the|a|an)\s+/i, "");

  // Separate primary tossups (where the main answer IS the topic) from tangential mentions
  const primaryTossups: any[] = [];
  const tangentialTossups: any[] = [];

  for (const t of rawTossups) {
    const primaryAns = getPrimaryAnswer(t.answer_sanitized || t.answer || "").toLowerCase();
    if (
      primaryAns.includes(targetLower) ||
      targetLower.includes(primaryAns) && primaryAns.length >= 4
    ) {
      primaryTossups.push(t);
    } else {
      tangentialTossups.push(t);
    }
  }

  const orderedTossups =
    primaryTossups.length >= 3
      ? [...primaryTossups, ...tangentialTossups.slice(0, 4)]
      : rawTossups;

  return {
    orderedTossups,
    primaryTossups: primaryTossups.length > 0 ? primaryTossups : rawTossups,
    tangentialTossups,
    rawBonuses,
    totalTossupsFound,
    totalBonusesFound,
  };
}

const STOP_WORDS = new Set([
  "The", "This", "That", "These", "Those", "In", "On", "At", "To", "For", "Of", "With",
  "By", "From", "After", "Before", "During", "While", "When", "Where", "Which", "Who",
  "Whose", "Whom", "What", "How", "Why", "One", "Two", "Three", "Four", "Five", "First",
  "Second", "Third", "Last", "Later", "Early", "Another", "Other", "Some", "Many", "Most",
  "Several", "Both", "Each", "Every", "All", "Such", "His", "Her", "Its", "Their", "Our",
  "Your", "My", "He", "She", "It", "They", "We", "You", "Name", "Points", "Ten", "Point",
  "Novel", "Book", "Poem", "Play", "Story", "Author", "Writer", "Work", "Character",
  "Man", "Woman", "King", "Queen", "Emperor", "President", "Country", "City", "River",
  "State", "Island", "War", "Battle", "Treaty", "Law", "Theory", "Effect", "Equation",
  "Painting", "Artist", "Song", "Symphony", "Opera", "Film", "Movie", "Series", "Part",
  "New", "Old", "Great", "North", "South", "East", "West", "Central", "Upper", "Lower",
  "United", "States", "American", "British", "French", "German", "Russian", "Chinese",
  "World", "History", "Century", "Year", "Years", "Time", "Day", "Night", "Life", "Death",
  "Also", "Often", "Known", "Called", "Named", "Titled", "Wrote", "Created", "Built",
  "Founded", "Led", "Won", "Lost", "Died", "Born", "Used", "Made", "Gave", "Took",
  "Began", "Ended", "Includes", "Features", "Describes", "Depicts", "Shows", "Uses",
]);

/**
 * Mine real buzzwords, power clues, middle clues, giveaway clues, and confusables from QBReader packets
 */
export function minePacketIntelligence(
  canonicalTitle: string,
  primaryTossups: any[],
  tangentialTossups: any[],
  rawBonuses: any[],
  wiki: WikiInfo
) {
  const titleWords = new Set(
    canonicalTitle
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 2)
  );

  // Determine dominant Category & Subcategory
  const catCounts = new Map<string, number>();
  const subcatCounts = new Map<string, number>();
  for (const t of primaryTossups) {
    if (t.category) catCounts.set(t.category, (catCounts.get(t.category) || 0) + 1);
    if (t.subcategory)
      subcatCounts.set(t.subcategory, (subcatCounts.get(t.subcategory) || 0) + 1);
  }
  const category =
    [...catCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "General Academic";
  const subcategory =
    [...subcatCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || category;

  // Mine candidate buzzwords (italicized titles, quoted short phrases, capitalized proper noun phrases)
  const termStats = new Map<
    string,
    {
      display: string;
      tossupIds: Set<string>;
      powerCount: number;
      sampleSentence: string;
    }
  >();

  const registerTerm = (
    rawTerm: string,
    tossupId: string,
    inPower: boolean,
    sentence: string
  ) => {
    const cleaned = rawTerm
      .replace(/^[“"'‘(\[]+|[”"'’)\],.;:!?]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned.length < 3 || cleaned.length > 42) return;
    if (/^\d+$/.test(cleaned)) return;

    const words = cleaned.split(/\s+/);
    if (words.length > 4) return;
    if (words.length === 1 && STOP_WORDS.has(words[0])) return;
    if (words.every((w) => STOP_WORDS.has(w))) return;

    const lower = cleaned.toLowerCase();
    if (lower === canonicalTitle.toLowerCase()) return;
    if (words.length === 1 && titleWords.has(lower)) return;
    if (lower.startsWith("for 10 points") || lower.startsWith("this ")) return;

    const existing = termStats.get(lower);
    if (existing) {
      existing.tossupIds.add(tossupId);
      if (inPower) existing.powerCount += 1;
      if (
        sentence.length > 25 &&
        sentence.length < existing.sampleSentence.length
      ) {
        existing.sampleSentence = sentence;
      }
    } else {
      termStats.set(lower, {
        display: cleaned,
        tossupIds: new Set([tossupId]),
        powerCount: inPower ? 1 : 0,
        sampleSentence: sentence,
      });
    }
  };

  const powerClues: PyramidClue[] = [];
  const middleClues: PyramidClue[] = [];
  const giveawayClues: PyramidClue[] = [];

  for (const t of primaryTossups.slice(0, 30)) {
    const id = String(t._id || Math.random());
    const rawHtml: string = t.question || "";
    const sanitized: string = t.question_sanitized || "";
    const zones = splitTossupZones(sanitized);

    // 1. Extract italicized terms from raw HTML
    const italicMatches = rawHtml.matchAll(/<i>([^<]{3,40})<\/i>/gi);
    for (const m of italicMatches) {
      const term = m[1].trim();
      const inPower = zones.powerPart.toLowerCase().includes(term.toLowerCase());
      const matchingSentence =
        sanitized
          .split(/(?<=[.!?])\s+/)
          .find((s) => s.toLowerCase().includes(term.toLowerCase())) || "";
      registerTerm(term, id, inPower, matchingSentence);
    }

    // 2. Extract capitalized Proper Nouns and Quoted Phrases sentence by sentence
    const sentences = sanitized.split(/(?<=[.!?])\s+/);
    for (const sent of sentences) {
      const cleanSent = sent.replace("(*)", "").trim();
      const inPower = zones.powerPart.includes(cleanSent.slice(0, 25));

      // Quoted short phrases
      const quoteMatches = cleanSent.matchAll(/[“"]([^”"]{3,38})[”"]/g);
      for (const qm of quoteMatches) {
        registerTerm(`"${qm[1]}"`, id, inPower, cleanSent);
      }

      // Proper noun sequences (ignoring the very first word of a sentence unless part of a multi-word proper noun)
      const withoutFirstWord = cleanSent.replace(/^[A-Z][a-z]+\s+/, "");
      const properMatches = withoutFirstWord.matchAll(
        /\b([A-Z][a-zA-Zéèêëáàâäíìîïóòôöúùûüñç'-]{2,}(?:\s+(?:of|the|de|von|van|and|at|in)?\s*[A-Z][a-zA-Zéèêëáàâäíìîïóòôöúùûüñç'-]{2,}){0,2})\b/g
      );
      for (const pm of properMatches) {
        registerTerm(pm[1], id, inPower, cleanSent);
      }
    }

    // 3. Collect Pyramid Clues from well-formed sentences
    if (zones.powerPart && powerClues.length < 6) {
      const pSentences = zones.powerPart
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 35 && s.length < 240);
      if (pSentences.length > 0) {
        const chosen = pSentences[0];
        if (!powerClues.some((c) => c.clue.slice(0, 30) === chosen.slice(0, 30))) {
          powerClues.push({
            clue: chosen,
            explanation: `Early power (*) lead-in from ${t.set?.name || "past packet"} (Difficulty ${t.difficulty || "?"}/10).`,
            sourceSet: t.set?.name,
            difficulty: t.difficulty,
          });
        }
      }
    }

    if (zones.bodyPart && middleClues.length < 6) {
      const bSentences = zones.bodyPart
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 35 && s.length < 220);
      if (bSentences.length > 0) {
        const chosen = bSentences[0];
        if (!middleClues.some((c) => c.clue.slice(0, 30) === chosen.slice(0, 30))) {
          middleClues.push({
            clue: chosen,
            explanation: `Core middle-of-tossup clue from ${t.set?.name || "past packet"}.`,
            sourceSet: t.set?.name,
            difficulty: t.difficulty,
          });
        }
      }
    }

    if (zones.giveawayPart && giveawayClues.length < 4) {
      const cleanedGiveaway = zones.giveawayPart
        .replace(/^(?:For\s+(?:10|ten)\s+points,?\s*|FTP,?\s*)/i, "")
        .trim();
      if (
        cleanedGiveaway.length > 20 &&
        !giveawayClues.some((c) => c.clue.slice(0, 25) === cleanedGiveaway.slice(0, 25))
      ) {
        giveawayClues.push({
          clue:
            cleanedGiveaway.charAt(0).toUpperCase() + cleanedGiveaway.slice(1),
          explanation: `Standard giveaway identifier (${t.set?.name || "past packet"}).`,
        });
      }
    }
  }

  // Rank buzzwords by packet frequency
  const sortedBuzzwords: BuzzwordItem[] = [...termStats.values()]
    .filter((item) => item.tossupIds.size >= 2 || primaryTossups.length < 5)
    .sort((a, b) => {
      if (b.tossupIds.size !== a.tossupIds.size) {
        return b.tossupIds.size - a.tossupIds.size;
      }
      return b.powerCount - a.powerCount;
    })
    .slice(0, 14)
    .map((item) => ({
      term: item.display,
      frequency: item.tossupIds.size,
      isPower: item.powerCount >= Math.ceil(item.tossupIds.size / 2),
      context: item.sampleSentence
        ? item.sampleSentence.replace("(*)", "").trim()
        : `Appears across ${item.tossupIds.size} Quizbowl packets for ${canonicalTitle}.`,
    }));

  // Mine Confusables / "Don't Neg" warnings from [do not accept ...] and tangential packets
  const confusables: ConfusableItem[] = [];
  const seenConfusables = new Set<string>();

  for (const t of primaryTossups) {
    const ans = t.answer_sanitized || t.answer || "";
    const dnaMatches = ans.matchAll(
      /(?:do not accept|or do not accept|prompt on)\s+["“]?([^"”\]\);,]{3,45})["”]?/gi
    );
    for (const m of dnaMatches) {
      const term = m[1].trim();
      const lower = term.toLowerCase();
      if (!seenConfusables.has(lower) && lower !== canonicalTitle.toLowerCase()) {
        seenConfusables.add(lower);
        const isPrompt = m[0].toLowerCase().includes("prompt");
        confusables.push({
          term,
          howToDistinguish: isPrompt
            ? `Moderators will only prompt on "${term}"—make sure you give the specific answer "${canonicalTitle}".`
            : `Explicitly marked "Do NOT accept" in answerlines for ${canonicalTitle}—watch the exact framing before buzzing.`,
        });
      }
    }
  }

  for (const tang of tangentialTossups.slice(0, 4)) {
    const mainAns = getPrimaryAnswer(tang.answer_sanitized || tang.answer || "");
    const lower = mainAns.toLowerCase();
    if (
      mainAns &&
      !seenConfusables.has(lower) &&
      lower !== canonicalTitle.toLowerCase() &&
      confusables.length < 5
    ) {
      seenConfusables.add(lower);
      confusables.push({
        term: mainAns,
        howToDistinguish: `Frequently shares clues with ${canonicalTitle} (category: ${tang.subcategory || tang.category}). Listen for whether the question asks for "${canonicalTitle}" vs. "${mainAns}".`,
      });
    }
  }

  // Format top real tossups
  const realTossups: RealTossupExample[] = primaryTossups.slice(0, 6).map((t) => {
    const zones = splitTossupZones(t.question_sanitized || "");
    return {
      id: String(t._id),
      setName: t.set?.name || "Tournament Packet",
      difficulty: t.difficulty || 5,
      category: t.category || category,
      subcategory: t.subcategory || subcategory,
      hasPowerMark: zones.hasPowerMark,
      powerPart: zones.powerPart,
      bodyPart: zones.bodyPart,
      giveawayPart: zones.giveawayPart,
      answer: t.answer_sanitized || t.answer || canonicalTitle,
    };
  });

  // Format top real bonuses
  const realBonuses: RealBonusExample[] = rawBonuses.slice(0, 4).map((b) => ({
    id: String(b._id),
    setName: b.set?.name || "Tournament Packet",
    difficulty: b.difficulty || 5,
    category: b.category || category,
    subcategory: b.subcategory || subcategory,
    leadin: b.leadin_sanitized || b.leadin || "",
    parts: (b.parts_sanitized || b.parts || []).map((qText: string, idx: number) => ({
      value: b.values?.[idx] || 10,
      question: qText,
      answer: b.answers_sanitized?.[idx] || b.answers?.[idx] || "",
    })),
  }));

  // Quick Facts extraction from Wikipedia + QB stats
  const quickFacts: { label: string; value: string }[] = [
    { label: "Category", value: `${category} — ${subcategory}` },
    {
      label: "Packet Frequency",
      value: `${primaryTossups.length} Direct Tossups · ${rawBonuses.length} Sampled Bonuses`,
    },
  ];
  if (wiki.subtitle && wiki.subtitle !== "Quizbowl Topic") {
    quickFacts.unshift({ label: "Core Identity", value: wiki.subtitle });
  }
  if (sortedBuzzwords.length > 0) {
    quickFacts.push({
      label: "Top Trigger Clues",
      value: sortedBuzzwords
        .slice(0, 4)
        .map((b) => b.term)
        .join(", "),
    });
  }

  // Related topics (combining top buzzwords + Wikipedia links)
  const relatedSet = new Set<string>();
  for (const b of sortedBuzzwords.slice(0, 6)) {
    const cleaned = b.term.replace(/^["“]|["”]$/g, "");
    if (cleaned.length > 3) relatedSet.add(cleaned);
  }
  for (const l of wiki.relatedLinks) {
    if (relatedSet.size < 10) relatedSet.add(l);
  }

  return {
    category,
    subcategory,
    sortedBuzzwords,
    powerClues,
    middleClues,
    giveawayClues,
    confusables: confusables.slice(0, 4),
    realTossups,
    realBonuses,
    quickFacts,
    relatedTopics: [...relatedSet].slice(0, 10),
  };
}

/**
 * Optional LLM Enrichment (supports Gemini or OpenAI key if active)
 */
async function tryLLMEnrichment(
  canonicalTitle: string,
  wiki: WikiInfo,
  realTossups: RealTossupExample[],
  minedBuzzwords: BuzzwordItem[],
  apiKey?: string
): Promise<{
  mode: "gemini-hybrid" | "openai-hybrid" | null;
  notice?: string;
  data?: {
    simpleSummary: string[];
    whyQuizbowlLovesIt: string;
    quickFacts: { label: string; value: string }[];
    buzzwords: BuzzwordItem[];
    powerClues: PyramidClue[];
    middleClues: PyramidClue[];
    giveawayClues: PyramidClue[];
    confusables: ConfusableItem[];
  };
}> {
  const keyToUse = (apiKey || process.env.GEMINI_API_KEY || "").trim();
  if (!keyToUse) return { mode: null };

  const sampleTossupText = realTossups
    .slice(0, 5)
    .map(
      (t, idx) =>
        `Tossup ${idx + 1} (${t.setName}, Diff ${t.difficulty}): ${t.powerPart} (*) ${t.bodyPart} ${t.giveawayPart}`
    )
    .join("\n\n");

  const prompt = `You are an expert Quizbowl coach creating a high-yield study card for the topic "${canonicalTitle}" (${wiki.subtitle}).

Here is plain-English reference context:
${wiki.extractParagraphs.join("\n")}

Here are real past Quizbowl tossups from QBReader (note that (*) marks the power buzz point):
${sampleTossupText}

Here are top buzzwords mined from the packets (with frequency counts):
${minedBuzzwords.map((b) => `${b.term} (${b.frequency}x)`).join(", ")}

Return ONLY valid JSON with this exact structure:
{
  "simpleSummary": ["Paragraph 1 explaining simply what it is in plain English so anyone can understand it immediately.", "Paragraph 2 explaining key details, plot/mechanics/history that connect the clues together."],
  "whyQuizbowlLovesIt": "1-2 sentences explaining why Quizbowl question writers ask about this topic and what angle they usually take.",
  "quickFacts": [{"label": "Author/Creator/Location/Date", "value": "..."}],
  "buzzwords": [{"term": "Specific stock buzzword", "frequency": 5, "isPower": true, "context": "1 concise sentence explaining what this buzzword refers to so the player remembers it"}],
  "powerClues": [{"clue": "Specific early clue before (*)", "explanation": "Why this clue points to ${canonicalTitle}"}],
  "middleClues": [{"clue": "Mid-tossup stock clue", "explanation": "Context connecting this clue"}],
  "giveawayClues": [{"clue": "Final giveaway identifier clue", "explanation": "Core takeaway"}],
  "confusables": [{"term": "Common neg-bait or easily confused topic", "howToDistinguish": "How to tell them apart before buzzing"}]
}`;

  try {
    // Check if OpenAI key (sk-...)
    if (keyToUse.startsWith("sk-")) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${keyToUse}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: prompt }],
          temperature: 0.3,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        return {
          mode: null,
          notice: err?.error?.message || `OpenAI API returned ${res.status}`,
        };
      }
      const json = await res.json();
      const parsed = JSON.parse(json.choices[0].message.content);
      return { mode: "openai-hybrid", data: parsed };
    }

    // Otherwise call Gemini API
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      keyToUse
    )}`;
    const res = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.3,
        },
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const msg: string =
        err?.error?.message || `Gemini API returned status ${res.status}`;
      return { mode: null, notice: msg };
    }

    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return { mode: null };
    const parsed = JSON.parse(rawText);
    return { mode: "gemini-hybrid", data: parsed };
  } catch (e: any) {
    return { mode: null, notice: e?.message };
  }
}

/**
 * Full Hybrid Study Guide Builder
 */
export async function buildHybridStudyGuide(
  rawQuery: string,
  customApiKey?: string
): Promise<StudyGuide> {
  // 1. Resolve canonical topic + Wikipedia summary
  const wiki = await resolveTopicWithWikipedia(rawQuery);

  // 2. Fetch real QBReader packets
  const qb = await fetchQBReaderPackets(wiki.canonicalTitle);

  // 3. Mine real packet intelligence (buzzwords, pyramid zones, confusables)
  const mined = minePacketIntelligence(
    wiki.canonicalTitle,
    qb.primaryTossups,
    qb.tangentialTossups,
    qb.rawBonuses,
    wiki
  );

  // 4. Attempt LLM enrichment (and seamlessly fall back to Deep Packet Mining if key has 0 credits)
  const llm = await tryLLMEnrichment(
    wiki.canonicalTitle,
    wiki,
    mined.realTossups,
    mined.sortedBuzzwords,
    customApiKey
  );

  const defaultSummary =
    wiki.extractParagraphs.length > 0
      ? wiki.extractParagraphs
      : [
          `${wiki.canonicalTitle} is a recurring ${mined.subcategory} topic in Quizbowl packets (${qb.totalTossupsFound} tossups and ${qb.totalBonusesFound} bonuses found in QBReader).`,
        ];

  const defaultWhyLoved =
    mined.sortedBuzzwords.length > 0
      ? `In ${mined.subcategory}, question writers frequently test "${
          wiki.canonicalTitle
        }" because it has distinct, memorable stock clues like ${mined.sortedBuzzwords
          .slice(0, 4)
          .map((b) => `"${b.term}"`)
          .join(", ")} before narrowing down to the giveaway.`
      : `A classic ${mined.subcategory} answerline appearing in ${qb.totalTossupsFound} tossups and ${qb.totalBonusesFound} bonuses across middle school, high school, and collegiate packets.`;

  return {
    id: `${wiki.canonicalTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`,
    rawQuery,
    canonicalTitle: wiki.canonicalTitle,
    correctedFromTypo: wiki.correctedFromTypo,
    subtitle: wiki.subtitle,
    category: mined.category,
    subcategory: mined.subcategory,
    thumbnailUrl: wiki.thumbnailUrl,
    wikipediaUrl: wiki.wikipediaUrl,
    totalTossupsFound: qb.totalTossupsFound,
    totalBonusesFound: qb.totalBonusesFound,
    generationMode: llm.mode || "packet-mining-hybrid",
    apiNotice: llm.notice,
    simpleSummary:
      llm.data?.simpleSummary && llm.data.simpleSummary.length > 0
        ? llm.data.simpleSummary
        : defaultSummary,
    whyQuizbowlLovesIt: llm.data?.whyQuizbowlLovesIt || defaultWhyLoved,
    quickFacts:
      llm.data?.quickFacts && llm.data.quickFacts.length > 0
        ? llm.data.quickFacts
        : mined.quickFacts,
    buzzwords:
      llm.data?.buzzwords && llm.data.buzzwords.length > 0
        ? llm.data.buzzwords
        : mined.sortedBuzzwords,
    cluePyramid: {
      powerClues:
        llm.data?.powerClues && llm.data.powerClues.length > 0
          ? llm.data.powerClues
          : mined.powerClues,
      middleClues:
        llm.data?.middleClues && llm.data.middleClues.length > 0
          ? llm.data.middleClues
          : mined.middleClues,
      giveawayClues:
        llm.data?.giveawayClues && llm.data.giveawayClues.length > 0
          ? llm.data.giveawayClues
          : mined.giveawayClues,
    },
    confusables:
      llm.data?.confusables && llm.data.confusables.length > 0
        ? llm.data.confusables
        : mined.confusables,
    relatedTopics: mined.relatedTopics,
    realTossups: mined.realTossups,
    realBonuses: mined.realBonuses,
    createdAt: new Date().toISOString(),
  };
}
