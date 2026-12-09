/**
 * StudyOS - Flashcard Generation Service
 *
 * Clean abstraction layer for generating structured flashcards from:
 *  - An existing StudyOS conversation (messages + attached notes/resources + folder)
 *  - A user-entered topic or pasted study material
 *
 * If a real AI API key is configured (`GEMINI_API_KEY` or `OPENAI_API_KEY`),
 * this service calls the configured LLM provider to generate structured JSON cards.
 * Otherwise, it transparently falls back to a deterministic context-aware
 * study card synthesizer (`isSimulated: true`) that parses discussed concepts,
 * definitions, Q&A patterns, and bullet points without pretending to be a live LLM.
 */

const { VALID_COLOR_THEMES } = require("../models/FlashcardDeck");

const TOPIC_CURATED_BANKS = [
  {
    keywords: ["binary tree", "binary trees", "bst", "tree traversal", "avl", "heap"],
    subject: "DSA",
    defaultTitle: "Binary Trees",
    cards: [
      {
        question: "What is a Binary Tree?",
        answer: "A hierarchical data structure in which each node has at most two children, commonly referred to as the left child and the right child."
      },
      {
        question: "What is the maximum number of nodes at level L of a binary tree (root at level 0)?",
        answer: "At most 2^L nodes can exist at level L."
      },
      {
        question: "What is the maximum number of nodes in a binary tree of height h (root at height 1)?",
        answer: "2^h - 1 nodes, achieved when every level is completely filled."
      },
      {
        question: "How does Inorder traversal visit nodes in a Binary Tree?",
        answer: "Left subtree → Root node → Right subtree. On a Binary Search Tree (BST), Inorder traversal produces keys in sorted ascending order."
      },
      {
        question: "How does Preorder traversal work and when is it useful?",
        answer: "Root → Left → Right. Useful for serializing/cloning a tree and generating prefix expressions."
      },
      {
        question: "How does Postorder traversal work and when is it useful?",
        answer: "Left → Right → Root. Commonly used for deleting/freeing trees bottom-up and evaluating postfix expression trees."
      },
      {
        question: "What data structure is typically used to implement Level-Order (BFS) traversal?",
        answer: "A Queue (FIFO), processing nodes level by level from top to bottom and left to right."
      },
      {
        question: "What defines a Binary Search Tree (BST)?",
        answer: "For every node, all keys in its left subtree are strictly less than the node's key, and all keys in its right subtree are strictly greater."
      },
      {
        question: "What is the average vs. worst-case search time complexity in a BST?",
        answer: "Average case: O(log n) when balanced. Worst case: O(n) when the tree degrades into a skewed chain."
      },
      {
        question: "What is the difference between a Full Binary Tree and a Complete Binary Tree?",
        answer: "A Full Binary Tree has 0 or 2 children per node. A Complete Binary Tree has all levels completely filled except possibly the last, which is filled from left to right."
      },
      {
        question: "What is a Perfect Binary Tree?",
        answer: "A binary tree in which all internal nodes have exactly two children and all leaf nodes are at the exact same depth."
      },
      {
        question: "How is the height of a Binary Tree defined?",
        answer: "The number of edges (or nodes, depending on convention) along the longest path from the root down to a leaf node. An empty tree has height -1 (edge convention) or 0 (node convention)."
      },
      {
        question: "What is the diameter of a Binary Tree?",
        answer: "The length of the longest path between any two nodes in the tree, which may or may not pass through the root."
      },
      {
        question: "How do you find the Lowest Common Ancestor (LCA) of two nodes in a BST?",
        answer: "Start at the root: if both keys are smaller, move left; if both are larger, move right; otherwise, the current node is the LCA."
      },
      {
        question: "What makes a Binary Tree height-balanced (AVL property)?",
        answer: "For every node in the tree, the absolute difference between the heights of its left and right subtrees (balance factor) is at most 1."
      },
      {
        question: "What are the four AVL tree rotations used to restore balance?",
        answer: "Left-Left (Right rotation), Right-Right (Left rotation), Left-Right (Left then Right rotation), and Right-Left (Right then Left rotation)."
      },
      {
        question: "How do you delete a node with two children from a BST?",
        answer: "Replace the node's value with either its Inorder Successor (minimum in right subtree) or Inorder Predecessor (maximum in left subtree), then delete that replacement node."
      },
      {
        question: "Why can a Binary Tree be reconstructed uniquely from Preorder + Inorder, but not Preorder + Postorder alone?",
        answer: "Preorder identifies the root, and Inorder splits left vs. right subtrees cleanly. Preorder + Postorder leaves ambiguity when a node has only one child."
      },
      {
        question: "What is the space complexity of recursive DFS traversals on a binary tree of height h?",
        answer: "O(h) due to the call stack, which is O(log n) for balanced trees and O(n) for skewed trees."
      },
      {
        question: "What is Morris Traversal?",
        answer: "An algorithm that performs Inorder or Preorder traversal in O(n) time using O(1) auxiliary space by temporarily creating threaded links to predecessors."
      }
    ]
  },
  {
    keywords: ["dynamic programming", "dp", "memoization", "tabulation", "knapsack", "lcs"],
    subject: "DSA",
    defaultTitle: "Dynamic Programming",
    cards: [
      {
        question: "What are the two essential properties a problem must have for Dynamic Programming?",
        answer: "Optimal Substructure (optimal solution can be built from optimal solutions of subproblems) and Overlapping Subproblems (same subproblems are solved repeatedly)."
      },
      {
        question: "What is the difference between Memoization and Tabulation?",
        answer: "Memoization is top-down recursion with caching of subproblem results. Tabulation is bottom-up iteration filling a DP table from base cases upward."
      },
      {
        question: "How does Dynamic Programming differ from Divide and Conquer?",
        answer: "Divide and Conquer solves independent (non-overlapping) subproblems, whereas DP caches/reuses results of overlapping subproblems."
      },
      {
        question: "What is the state transition in the 0/1 Knapsack problem?",
        answer: "dp[i][w] = max(dp[i-1][w], val[i] + dp[i-1][w - wt[i]]) when wt[i] <= w; otherwise dp[i-1][w]."
      },
      {
        question: "How can 0/1 Knapsack space complexity be optimized from O(N·W) to O(W)?",
        answer: "Use a single 1D array dp[w] and iterate capacity w backwards from W down to wt[i] so each item is considered at most once."
      },
      {
        question: "What is the Longest Common Subsequence (LCS) recurrence?",
        answer: "If s1[i] == s2[j]: 1 + dp[i-1][j-1]; else: max(dp[i-1][j], dp[i][j-1])."
      },
      {
        question: "What is Kadane's Algorithm and what DP state does it track?",
        answer: "An O(n) time, O(1) space DP algorithm for Maximum Subarray Sum tracking currentMax = max(num, currentMax + num)."
      },
      {
        question: "What is the difference between 0/1 Knapsack and Unbounded Knapsack?",
        answer: "In 0/1 Knapsack each item can be chosen at most once; in Unbounded Knapsack each item has unlimited supply and can be chosen multiple times."
      },
      {
        question: "What is Edit Distance (Levenshtein Distance) DP recurrence?",
        answer: "If chars match: dp[i-1][j-1]; else 1 + min(insert: dp[i][j-1], delete: dp[i-1][j], replace: dp[i-1][j-1])."
      },
      {
        question: "When can DP space be reduced using rolling variables or rolling arrays?",
        answer: "Whenever the current state dp[i] only depends on a fixed number of previous rows/states (e.g., dp[i-1] and dp[i-2])."
      }
    ]
  },
  {
    keywords: ["normalization", "dbms", "1nf", "2nf", "3nf", "bcnf", "functional dependency"],
    subject: "DBMS",
    defaultTitle: "DBMS Normalization",
    cards: [
      {
        question: "What is the primary goal of Database Normalization?",
        answer: "To minimize data redundancy and eliminate insertion, update, and deletion anomalies by organizing attributes into well-structured tables."
      },
      {
        question: "What does First Normal Form (1NF) require?",
        answer: "All attribute values must be atomic (indivisible), with no repeating groups or multi-valued attributes in a column."
      },
      {
        question: "What does Second Normal Form (2NF) eliminate?",
        answer: "Partial dependencies — every non-prime attribute must be fully functionally dependent on the entire candidate key (not just a proper subset)."
      },
      {
        question: "What does Third Normal Form (3NF) eliminate?",
        answer: "Transitive dependencies of non-prime attributes on a candidate key. For every X → Y, either X is a superkey or Y is a prime attribute."
      },
      {
        question: "How is Boyce-Codd Normal Form (BCNF) stricter than 3NF?",
        answer: "In BCNF, for every non-trivial functional dependency X → Y, X must be a superkey (the prime-attribute exception of 3NF is removed)."
      },
      {
        question: "What is a Functional Dependency X → Y?",
        answer: "A constraint stating that if two tuples agree on attribute set X, they must also agree on attribute set Y (X uniquely determines Y)."
      },
      {
        question: "What are the two properties required of a valid schema decomposition?",
        answer: "Lossless-Join property (no spurious tuples when joining back) and Dependency Preservation (all functional dependencies can be enforced within single tables)."
      },
      {
        question: "What is a Superkey vs. a Candidate Key?",
        answer: "A Superkey uniquely identifies rows; a Candidate Key is a minimal Superkey with no redundant attributes."
      },
      {
        question: "What is a Prime Attribute?",
        answer: "Any attribute that is part of at least one Candidate Key of a relation."
      },
      {
        question: "When might a database intentionally use Denormalization?",
        answer: "To improve read/query performance in analytical or read-heavy workloads by reducing expensive multi-table joins, trading off write simplicity."
      }
    ]
  },
  {
    keywords: ["java", "oops", "oop", "polymorphism", "inheritance", "encapsulation", "abstraction"],
    subject: "Java",
    defaultTitle: "Java OOPs",
    cards: [
      {
        question: "What are the four pillars of Object-Oriented Programming in Java?",
        answer: "Encapsulation, Inheritance, Polymorphism, and Abstraction."
      },
      {
        question: "What is Encapsulation in Java?",
        answer: "Bundling data (private fields) and behavior (public getters/setters/methods) within a class while hiding internal state from direct external access."
      },
      {
        question: "What is the difference between Method Overloading and Method Overriding?",
        answer: "Overloading (compile-time polymorphism) shares a method name with different parameter lists in the same class. Overriding (runtime polymorphism) redefines a superclass method in a subclass with the same signature."
      },
      {
        question: "How does an Abstract Class differ from an Interface in Java?",
        answer: "An abstract class can have constructors, instance state, and mixed concrete/abstract methods (single inheritance). An interface defines a contract (multiple implementation) with static/default/abstract methods and constants."
      },
      {
        question: "Why does Java not support multiple inheritance of classes?",
        answer: "To avoid the Diamond Problem (ambiguity over which superclass implementation to inherit). Java supports multiple inheritance of types via interfaces."
      },
      {
        question: "What is the `final` keyword used for on classes, methods, and variables?",
        answer: "A final variable cannot be reassigned, a final method cannot be overridden, and a final class cannot be subclassed."
      },
      {
        question: "What is Dynamic Method Dispatch in Java?",
        answer: "The JVM mechanism that resolves calls to overridden methods at runtime based on the actual object type rather than the reference variable type."
      },
      {
        question: "What is the difference between `super` and `this` keywords?",
        answer: "`this` refers to the current class instance/constructor; `super` refers to the immediate parent class instance, methods, or constructor."
      },
      {
        question: "Can a `static` method be overridden in Java?",
        answer: "No. Static methods belong to the class rather than instances, so defining the same signature in a subclass performs method hiding, not overriding."
      },
      {
        question: "What is Composition vs. Inheritance ('has-a' vs 'is-a')?",
        answer: "Inheritance models 'is-a' relationships; Composition models 'has-a' by holding object references, offering looser coupling and greater flexibility."
      }
    ]
  },
  {
    keywords: ["operating system", "operating systems", "deadlock", "paging", "semaphore", "scheduling", "process", "thread"],
    subject: "OS",
    defaultTitle: "Operating Systems",
    cards: [
      {
        question: "What is the difference between a Process and a Thread?",
        answer: "A Process is an independent program in execution with its own isolated address space. A Thread is a lightweight execution unit within a process that shares code, data, and heap with sibling threads."
      },
      {
        question: "What are the four Coffman conditions required for a Deadlock?",
        answer: "Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait. All four must hold simultaneously for deadlock to occur."
      },
      {
        question: "What is Virtual Memory and Paging?",
        answer: "Virtual Memory separates logical addresses from physical RAM. Paging divides logical memory into fixed-size pages and physical memory into frames, eliminating external fragmentation."
      },
      {
        question: "What is the role of the TLB (Translation Lookaside Buffer)?",
        answer: "A fast hardware cache storing recent virtual-to-physical page table translations to avoid extra memory accesses on every lookup."
      },
      {
        question: "What is Thrashing in an Operating System?",
        answer: "A state where the system spends more time swapping pages between disk and RAM than executing instructions, causing severe CPU utilization drops."
      },
      {
        question: "How does a Mutex differ from a Counting Semaphore?",
        answer: "A Mutex is a locking mechanism with ownership (only the acquiring thread can release it) for mutual exclusion. A Semaphore is a signaling counter allowing up to N concurrent accesses."
      },
      {
        question: "What happens during a Context Switch?",
        answer: "The OS saves the current process/thread's CPU state (registers, program counter, stack pointer) into its PCB/TCB and loads the next scheduled task's state."
      },
      {
        question: "Compare Preemptive vs. Non-Preemptive CPU Scheduling.",
        answer: "Preemptive scheduling can interrupt a running process (e.g., Round Robin, SRTF); Non-preemptive lets a process run until it blocks or finishes (e.g., FCFS)."
      },
      {
        question: "What is a Page Fault?",
        answer: "A trap triggered when a program accesses a virtual memory page not currently loaded in physical RAM, prompting the OS to fetch it from secondary storage."
      },
      {
        question: "What is Banker's Algorithm used for?",
        answer: "Deadlock avoidance — it checks whether granting a resource request leaves the system in a safe state where all processes can still complete."
      }
    ]
  }
];

function stripHtml(html) {
  if (!html || typeof html !== "string") return "";
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parse requested card count from natural-language prompt (clamped between 3 and 30).
 */
function extractRequestedCount(prompt, fallback = 10) {
  if (!prompt || typeof prompt !== "string") return fallback;
  const match = prompt.match(/\b(\d{1,3})\s*(?:flash\s*cards?|cards?|questions?)\b/i);
  if (match) {
    const parsed = parseInt(match[1], 10);
    if (!Number.isNaN(parsed)) {
      return Math.min(30, Math.max(3, parsed));
    }
  }
  return fallback;
}

/**
 * Derive a clean deck title & subject from prompt + conversation + folder context.
 */
function deriveDeckMetadata({ prompt = "", topic = "", subject = "", folderName = "", conversationTitle = "" }) {
  let cleanTopic = (topic || "").trim();

  if (!cleanTopic && prompt) {
    const aboutMatch = prompt.match(/(?:about|on|for|covering|regarding|from)\s+(?:everything we discussed\s+(?:about|on)\s+)?([a-zA-Z0-9\s\-+&/]{2,60})/i);
    if (aboutMatch && aboutMatch[1]) {
      cleanTopic = aboutMatch[1]
        .replace(/^(this|the)\s+(topic|folder|chat|conversation|notes?)\b/i, "")
        .replace(/[.!?]+$/, "")
        .trim();
    }
  }

  const combinedText = `${cleanTopic} ${prompt} ${conversationTitle} ${folderName}`.toLowerCase();

  // Check curated subject hint
  let inferredSubject = (subject || "").trim();
  let matchedBank = null;
  for (const bank of TOPIC_CURATED_BANKS) {
    if (bank.keywords.some((kw) => combinedText.includes(kw))) {
      matchedBank = bank;
      if (!inferredSubject) inferredSubject = bank.subject;
      break;
    }
  }

  if (!inferredSubject) {
    inferredSubject = folderName ? folderName.slice(0, 40) : "General";
  }

  let title = cleanTopic;
  if (!title && matchedBank) {
    title = matchedBank.defaultTitle;
  } else if (!title && conversationTitle && conversationTitle !== "New Chat") {
    title = conversationTitle;
  } else if (!title && folderName) {
    title = `${folderName} Study Deck`;
  } else if (!title) {
    title = "Study Flashcards";
  }

  // Capitalize first letter nicely without mangling acronyms
  title = title.charAt(0).toUpperCase() + title.slice(1);
  if (title.length > 120) title = title.slice(0, 120).trim();

  return { title, subject: inferredSubject, matchedBank };
}

/**
 * Pick a deterministic vibrant theme based on subject/title.
 */
function pickColorTheme(seedText = "") {
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  return VALID_COLOR_THEMES[hash % VALID_COLOR_THEMES.length];
}

/**
 * Extract meaningful Q&A pairs from raw study text (conversation messages + notes + materials).
 */
function synthesizeCardsFromText(sourceText, topicLabel, targetCount) {
  const cards = [];
  const seenQuestions = new Set();

  function addCard(question, answer) {
    const q = (question || "").replace(/\s+/g, " ").trim();
    const a = (answer || "").replace(/\s+/g, " ").trim();
    if (q.length < 6 || a.length < 4) return;
    const key = q.toLowerCase();
    if (seenQuestions.has(key)) return;
    seenQuestions.add(key);
    cards.push({
      question: q.slice(0, 1950),
      answer: a.slice(0, 3950),
      status: "unreviewed",
      lastReviewedAt: null
    });
  }

  if (sourceText && sourceText.trim()) {
    const lines = sourceText
      .split(/\r?\n+/)
      .map((l) => l.trim())
      .filter(Boolean);

    // 1. Parse explicit Q: / A: pairs
    for (let i = 0; i < lines.length - 1; i++) {
      const qMatch = lines[i].match(/^(?:\*\*?)?(?:Q(?:uestion)?\s*\d*[:.)]\s*)(.+)$/i);
      const aMatch = lines[i + 1].match(/^(?:\*\*?)?(?:A(?:nswer)?[:.)]\s*)(.+)$/i);
      if (qMatch && aMatch) {
        addCard(qMatch[1].replace(/\*\*/g, ""), aMatch[1].replace(/\*\*/g, ""));
        i++;
      }
    }

    // 2. Parse Markdown bold term definitions: "1. **Term:** Definition" or "- **Term** - Definition"
    for (const line of lines) {
      const boldDef = line.match(/^(?:[-*•]|\d+[.)])?\s*\*\*([^*]{2,90}?)\*\*\s*[:\-–—]\s*(.{8,600})$/);
      if (boldDef) {
        const term = boldDef[1].replace(/:$/, "").trim();
        const def = boldDef[2].replace(/\*\*/g, "").trim();
        if (!/^(using selected context|simulated ai|recommended next step|study tip)/i.test(term)) {
          addCard(`What is ${term}?`, def);
        }
      }
    }

    // 3. Parse "Term: Definition" lines
    for (const line of lines) {
      const colonDef = line.match(/^(?:[-*•]|\d+[.)])?\s*([A-Z][A-Za-z0-9\s/()+-]{2,55}):\s+(.{12,500})$/);
      if (colonDef) {
        const term = colonDef[1].trim();
        const def = colonDef[2].replace(/\*\*/g, "").trim();
        if (!/^(http|https|note|attachment|user|assistant|question|answer|correct answer)/i.test(term)) {
          addCard(`Explain ${term} in ${topicLabel}.`, def);
        }
      }
    }

    // 4. Sentence-level synthesis from dense study paragraphs
    const sentences = sourceText
      .replace(/\*\*/g, "")
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 35 && s.length <= 420);

    for (const sentence of sentences) {
      if (cards.length >= targetCount) break;
      const isDef = sentence.match(/^([A-Z][A-Za-z0-9\s\-()]{2,50})\s+(?:is|are|refers to|means|represents|stores|uses)\s+(.+)$/);
      if (isDef) {
        addCard(`What is ${isDef[1].trim()}?`, sentence);
      }
    }
  }

  return cards;
}

/**
 * Call an external LLM if configured in environment variables.
 * Returns null if no external AI provider key is configured.
 */
async function tryRealAiGeneration({ prompt, topic, subject, contextText, count }) {
  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (!geminiKey && !openaiKey) {
    return null;
  }

  const systemInstruction =
    "You are StudyOS Flashcard Architect. Generate concise, accurate, non-repetitive educational flashcards. " +
    "Return strictly valid JSON with shape: {\"title\": string, \"subject\": string, \"cards\": [{\"question\": string, \"answer\": string}]}.";

  const userPrompt =
    `Create exactly ${count} educational flashcards.\n` +
    (topic ? `Topic: ${topic}\n` : "") +
    (subject ? `Subject: ${subject}\n` : "") +
    (prompt ? `User Request: ${prompt}\n` : "") +
    (contextText ? `\nStudy Context:\n${contextText.slice(0, 14000)}\n` : "");

  if (geminiKey) {
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.4 }
      })
    });
    if (!response.ok) {
      throw new Error(`Gemini API responded with HTTP ${response.status}`);
    }
    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error("Gemini API returned empty content.");
    return JSON.parse(rawText);
  }

  if (openaiKey) {
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`
      },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemInstruction },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.4
      })
    });
    if (!response.ok) {
      throw new Error(`OpenAI API responded with HTTP ${response.status}`);
    }
    const data = await response.json();
    const rawText = data?.choices?.[0]?.message?.content;
    if (!rawText) throw new Error("OpenAI API returned empty content.");
    return JSON.parse(rawText);
  }

  return null;
}

/**
 * Main generator entry point.
 * Produces structured flashcards from conversation context, notes, or direct topic/material input.
 */
async function generateFlashcardDeckPayload({
  prompt = "",
  topic = "",
  subject = "",
  materialText = "",
  count,
  folderName = "",
  conversationTitle = "",
  conversationMessages = [],
  attachedNotes = []
}) {
  const targetCount = Math.min(30, Math.max(3, Number(count) || extractRequestedCount(prompt, 10)));
  const meta = deriveDeckMetadata({ prompt, topic, subject, folderName, conversationTitle });

  // Assemble clean context string from conversation + attached notes + direct material
  const contextParts = [];
  if (materialText && materialText.trim()) {
    contextParts.push(materialText.trim());
  }
  for (const note of attachedNotes) {
    const plain = stripHtml(note.content || "");
    if (plain) {
      contextParts.push(`Note "${note.title}": ${plain}`);
    }
  }
  for (const msg of conversationMessages) {
    if (msg && msg.content && msg.role !== "system") {
      contextParts.push(`${msg.role === "user" ? "Student" : "Tutor"}: ${msg.content}`);
    }
  }

  const combinedContext = contextParts.join("\n\n");

  // 1. Try real AI provider if an API key is configured
  const realAiResult = await tryRealAiGeneration({
    prompt,
    topic: meta.title,
    subject: meta.subject,
    contextText: combinedContext,
    count: targetCount
  });

  if (realAiResult && Array.isArray(realAiResult.cards) && realAiResult.cards.length > 0) {
    const cleanCards = realAiResult.cards
      .filter((c) => c && typeof c.question === "string" && typeof c.answer === "string" && c.question.trim() && c.answer.trim())
      .slice(0, 30)
      .map((c) => ({
        question: c.question.trim().slice(0, 1950),
        answer: c.answer.trim().slice(0, 3950),
        status: "unreviewed",
        lastReviewedAt: null
      }));

    if (cleanCards.length > 0) {
      return {
        title: (realAiResult.title || meta.title).trim().slice(0, 160),
        subject: (realAiResult.subject || meta.subject).trim().slice(0, 80),
        colorTheme: pickColorTheme(`${meta.subject}:${meta.title}`),
        isSimulated: false,
        cards: cleanCards
      };
    }
  }

  // 2. Context-aware simulated/structured synthesizer (clearly marked isSimulated: true)
  const extractedCards = synthesizeCardsFromText(combinedContext, meta.title, targetCount);

  // Merge curated subject bank cards if matched and we need more cards
  if (meta.matchedBank) {
    const existingQ = new Set(extractedCards.map((c) => c.question.toLowerCase()));
    for (const bankCard of meta.matchedBank.cards) {
      if (extractedCards.length >= targetCount) break;
      if (!existingQ.has(bankCard.question.toLowerCase())) {
        existingQ.add(bankCard.question.toLowerCase());
        extractedCards.push({
          question: bankCard.question,
          answer: bankCard.answer,
          status: "unreviewed",
          lastReviewedAt: null
        });
      }
    }
  }

  // If still short of targetCount, generate structured study-prompt cards grounded in topic & snippets
  const topicLabel = meta.title;
  const fallbackTemplates = [
    {
      q: `What is the core definition and purpose of ${topicLabel}?`,
      a: `${topicLabel} (${meta.subject}) organizes key principles and problem-solving patterns used to model, analyze, and optimize solutions in this domain.`
    },
    {
      q: `What are the fundamental components or building blocks of ${topicLabel}?`,
      a: `Understanding ${topicLabel} starts with identifying its primary structure, invariants, state transitions, and edge cases.`
    },
    {
      q: `When should you apply ${topicLabel} in practice?`,
      a: `Apply ${topicLabel} when a problem aligns with its structural constraints and benefits from its time, space, or clarity trade-offs.`
    },
    {
      q: `What are common mistakes or edge cases to watch out for in ${topicLabel}?`,
      a: `Common pitfalls include overlooking empty/null inputs, boundary conditions, off-by-one errors, and unverified assumptions about input ordering.`
    },
    {
      q: `How do you verify correctness when working with ${topicLabel}?`,
      a: `Test base cases, trace small examples step-by-step, verify invariants hold at each step, and check worst-case complexity.`
    },
    {
      q: `How does ${topicLabel} compare with alternative approaches in ${meta.subject}?`,
      a: `Compare approaches along time complexity, memory overhead, implementation simplicity, and suitability for dynamic updates or queries.`
    },
    {
      q: `What key trade-offs govern design decisions in ${topicLabel}?`,
      a: `Key trade-offs typically balance lookup/update speed against memory usage, preprocessing cost, and structural complexity.`
    },
    {
      q: `How can concepts from ${topicLabel} be broken down for active recall?`,
      a: `Separate definitions, core mechanisms/algorithms, complexity or performance bounds, and real-world applications into distinct recall prompts.`
    }
  ];

  let tmplIdx = 0;
  const seenSet = new Set(extractedCards.map((c) => c.question.toLowerCase()));
  while (extractedCards.length < targetCount && tmplIdx < fallbackTemplates.length) {
    const t = fallbackTemplates[tmplIdx++];
    if (!seenSet.has(t.q.toLowerCase())) {
      seenSet.add(t.q.toLowerCase());
      extractedCards.push({
        question: t.q,
        answer: t.a,
        status: "unreviewed",
        lastReviewedAt: null
      });
    }
  }

  return {
    title: meta.title,
    subject: meta.subject,
    colorTheme: pickColorTheme(`${meta.subject}:${meta.title}`),
    isSimulated: true,
    cards: extractedCards.slice(0, targetCount)
  };
}

module.exports = {
  generateFlashcardDeckPayload,
  extractRequestedCount,
  stripHtml
};
