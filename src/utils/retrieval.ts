import type { KnowledgeDoc } from '../schemas/brandPilot';

export interface RetrievedChunk {
  docId: string;
  filename: string;
  text: string;
  score: number;
}

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have',
  'in', 'is', 'it', 'its', 'of', 'on', 'or', 'that', 'the', 'to', 'was', 'were',
  'will', 'with', 'this', 'your', 'our', 'you', 'we', 'they', 'their', 'about',
  'into', 'over', 'more', 'than', 'can', 'how', 'why', 'what', 'when', 'where',
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

/**
 * Splits a document into overlapping paragraph/sentence chunks (~450 chars target)
 * suitable for lightweight lexical retrieval or future embedding indexing.
 */
export function chunkText(text: string, maxChars = 480): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buffer = '';

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      if (buffer) {
        chunks.push(buffer.trim());
        buffer = '';
      }
      const sentences = para.split(/(?<=[.!?])\s+/);
      let sentenceBuf = '';
      for (const sentence of sentences) {
        if ((sentenceBuf + ' ' + sentence).trim().length > maxChars && sentenceBuf) {
          chunks.push(sentenceBuf.trim());
          sentenceBuf = sentence;
        } else {
          sentenceBuf = sentenceBuf ? `${sentenceBuf} ${sentence}` : sentence;
        }
      }
      if (sentenceBuf.trim()) {
        chunks.push(sentenceBuf.trim());
      }
    } else if ((buffer + '\n\n' + para).trim().length > maxChars && buffer) {
      chunks.push(buffer.trim());
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }

  if (buffer.trim()) {
    chunks.push(buffer.trim());
  }

  return chunks;
}

/**
 * Lightweight TF-IDF + keyword-overlap retrieval over KnowledgeDocs.
 *
 * NOTE (Vector Upgrade Path): To swap in vector embeddings later, replace this
 * TF-IDF scoring loop with cosine similarity against precomputed chunk embeddings
 * (e.g., stored in a KnowledgeChunks sheet or pgvector/Pinecone) while keeping
 * the exact same `retrieveTopChunks(query, docs, topK)` return signature.
 */
export function retrieveTopChunks(
  query: string,
  docs: KnowledgeDoc[],
  topK = 4
): RetrievedChunk[] {
  if (!docs.length || topK <= 0) return [];

  const allChunks: { docId: string; filename: string; text: string; tokens: string[] }[] = [];
  for (const doc of docs) {
    const pieces = chunkText(doc.extractedText);
    for (const piece of pieces) {
      allChunks.push({
        docId: doc.id,
        filename: doc.filename,
        text: piece,
        tokens: tokenize(`${doc.filename} ${piece}`),
      });
    }
  }

  if (!allChunks.length) return [];

  const queryTokens = tokenize(query);
  if (!queryTokens.length) {
    return allChunks.slice(0, topK).map((c) => ({
      docId: c.docId,
      filename: c.filename,
      text: c.text,
      score: 0.1,
    }));
  }

  // Document frequency across chunks for IDF weighting
  const df = new Map<string, number>();
  for (const chunk of allChunks) {
    const unique = new Set(chunk.tokens);
    for (const token of unique) {
      df.set(token, (df.get(token) ?? 0) + 1);
    }
  }

  const totalChunks = allChunks.length;
  const uniqueQueryTokens = Array.from(new Set(queryTokens));

  const scored: RetrievedChunk[] = allChunks.map((chunk) => {
    const tfMap = new Map<string, number>();
    for (const token of chunk.tokens) {
      tfMap.set(token, (tfMap.get(token) ?? 0) + 1);
    }

    let tfidfSum = 0;
    let exactOverlap = 0;

    for (const qt of uniqueQueryTokens) {
      const freq = tfMap.get(qt) ?? 0;
      if (freq > 0) {
        exactOverlap += 1;
        const idf = Math.log((totalChunks + 1) / ((df.get(qt) ?? 0) + 1)) + 1;
        const tf = freq / Math.max(chunk.tokens.length, 1);
        tfidfSum += tf * idf;
      } else {
        // Mild prefix/stem match bonus for plurals/variants (e.g., "rig" vs "rigs")
        for (const [token, count] of tfMap.entries()) {
          if (token.length >= 4 && qt.length >= 4 && (token.startsWith(qt) || qt.startsWith(token))) {
            const idf = Math.log((totalChunks + 1) / ((df.get(token) ?? 0) + 1)) + 1;
            tfidfSum += (count / Math.max(chunk.tokens.length, 1)) * idf * 0.5;
            exactOverlap += 0.5;
            break;
          }
        }
      }
    }

    const overlapRatio = exactOverlap / uniqueQueryTokens.length;
    const score = Number((tfidfSum * 4 + overlapRatio).toFixed(4));

    return {
      docId: chunk.docId,
      filename: chunk.filename,
      text: chunk.text,
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  const positive = scored.filter((c) => c.score > 0);
  if (positive.length > 0) {
    return positive.slice(0, topK);
  }

  // Fallback to first chunks so the model always has baseline company context
  return scored.slice(0, Math.min(2, topK));
}
