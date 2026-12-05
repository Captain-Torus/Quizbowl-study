export interface BuzzwordItem {
  term: string;
  frequency: number; // How many sampled packets mention this term
  context: string;   // Brief explanation of how this buzzword connects to the topic
  isPower: boolean;  // True if predominantly found before the (*) power marker
}

export interface PyramidClue {
  clue: string;
  explanation: string;
  sourceSet?: string;
  difficulty?: number;
}

export interface ConfusableItem {
  term: string;
  howToDistinguish: string;
}

export interface RealTossupExample {
  id: string;
  setName: string;
  difficulty: number;
  category: string;
  subcategory: string;
  hasPowerMark: boolean;
  powerPart: string;
  bodyPart: string;
  giveawayPart: string;
  answer: string;
}

export interface RealBonusExample {
  id: string;
  setName: string;
  difficulty: number;
  category: string;
  subcategory: string;
  leadin: string;
  parts: {
    value: number;
    question: string;
    answer: string;
  }[];
}

export interface StudyGuide {
  id: string;
  rawQuery: string;
  canonicalTitle: string;
  correctedFromTypo: boolean;
  subtitle: string;
  category: string;
  subcategory: string;
  thumbnailUrl?: string;
  wikipediaUrl?: string;
  totalTossupsFound: number;
  totalBonusesFound: number;
  generationMode: "gemini-hybrid" | "openai-hybrid" | "packet-mining-hybrid";
  apiNotice?: string;
  simpleSummary: string[];
  whyQuizbowlLovesIt: string;
  quickFacts: { label: string; value: string }[];
  buzzwords: BuzzwordItem[];
  cluePyramid: {
    powerClues: PyramidClue[];
    middleClues: PyramidClue[];
    giveawayClues: PyramidClue[];
  };
  confusables: ConfusableItem[];
  relatedTopics: string[];
  realTossups: RealTossupExample[];
  realBonuses: RealBonusExample[];
  createdAt: string;
}
