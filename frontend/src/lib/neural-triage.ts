'use client';

import { GuideItem } from './offline-guide';

type ExtractorPipeline = (
  text: string | string[],
  options?: { pooling?: 'mean'; normalize?: boolean }
) => Promise<{ data: Float32Array; dims: number[] }>;

let extractorPromise: Promise<ExtractorPipeline> | null = null;
const docEmbeddingCache = new Map<string, number[]>();

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
  }
  return dot; // Vectors are already L2-normalized
}

export async function loadOfflineNeuralModel(
  onProgress?: (msg: string) => void
): Promise<ExtractorPipeline> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      onProgress?.('Loading offline ONNX neural model (MiniLM-L6-v2)...');
      const { pipeline, env } = await import('@huggingface/transformers');
      env.allowLocalModels = false;
      env.useBrowserCache = true;

      const pipe = (await pipeline(
        'feature-extraction',
        'Xenova/all-MiniLM-L6-v2',
        { dtype: 'q8' }
      )) as unknown as ExtractorPipeline;

      onProgress?.('Offline Neural AI ready (cached in browser).');
      return pipe;
    })();
  }
  return extractorPromise;
}

export async function embedText(text: string): Promise<number[]> {
  const extractor = await loadOfflineNeuralModel();
  const output = await extractor(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}

export async function neuralMatchManual(
  query: string,
  manualItems: GuideItem[]
): Promise<{ item: GuideItem; score: number } | null> {
  if (!query.trim() || manualItems.length === 0) return null;

  const queryVec = await embedText(query);
  let bestItem: GuideItem | null = null;
  let bestScore = -1;

  for (const item of manualItems) {
    const cacheKey = `${item.id}:${item.title}`;
    let docVec = docEmbeddingCache.get(cacheKey);

    if (!docVec) {
      const docText = `${item.title}. ${item.category}. ${item.signals
        .map((s) => s.phrase)
        .join(', ')}. ${item.self_fix_steps.join(' ')}`;
      docVec = await embedText(docText);
      docEmbeddingCache.set(cacheKey, docVec);
    }

    const sim = cosineSimilarity(queryVec, docVec);
    if (sim > bestScore) {
      bestScore = sim;
      bestItem = item;
    }
  }

  if (!bestItem || bestScore < 0.32) return null;
  return { item: bestItem, score: Number(bestScore.toFixed(3)) };
}